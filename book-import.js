const verifiedEditions = {
  'pegasas.lt/verite-e-knyga-15001412': {
    title: 'Veritė', author: 'Colleen Hoover', isbn: '9786094796845',
    language: 'Lietuvių', publisher: 'Baltų lankų leidyba', year: '2022',
    genre: 'Psichologinis trileris', source: 'Pegasas ir Lietuvos nacionalinė biblioteka',
    cover: 'https://picfit.pegasas.lt/media/catalog/product/0/0/000000000015001412-1-a-8-3-1a837349040e1467192e4e7dcc528aeaed70d245_9786094796845.jpg?op=resize&q=80&w=400'
  }
};

const bookText = value => String(value ?? '').trim();
const bookList = value => value == null ? [] : Array.isArray(value) ? value : [value];
const normalizedTitle = value => bookText(value).normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function bookISBN(value) {
  const candidates = bookText(value).match(/\b(?:97[89](?:[- ]?\d){10}|\d(?:[- ]?\d){8}[- ]?[\dX])\b/gi) || [];
  for (const candidate of candidates) {
    const isbn = candidate.replace(/[- ]/g, '').toUpperCase();
    const sum = [...isbn].reduce((total, digit, index) => total + (digit === 'X' ? 10 : Number(digit)) *
      (isbn.length === 13 ? (index % 2 ? 3 : 1) : 10 - index), 0);
    if (isbn.length === 13 && sum % 10 === 0) return isbn;
    if (isbn.length === 10 && sum % 11 === 0) {
      const prefix = '978' + isbn.slice(0, 9);
      const check = (10 - [...prefix].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0) % 10) % 10;
      return prefix + check;
    }
  }
  return '';
}

function bookURL(value, base) {
  try {
    const url = new URL(value, base);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function bookLanguage(value) {
  const code = normalizedTitle(value).split(' ')[0];
  return {lt:'Lietuvių', lit:'Lietuvių', lietuviu:'Lietuvių', en:'English', eng:'English',
    english:'English', anglu:'English', pl:'Polski', pol:'Polski', de:'Deutsch', ger:'Deutsch',
    fr:'Français', fre:'Français', es:'Español', spa:'Español'}[code] || bookText(value);
}

async function bookRequest(url, type = 'json') {
  try {
    const response = await fetch(url, {credentials: 'omit', signal: AbortSignal.timeout(6000)});
    return response.ok ? await response[type]() : null;
  } catch {
    return null;
  }
}

function structuredBooks(value) {
  if (Array.isArray(value)) return value.flatMap(structuredBooks);
  if (!value || typeof value !== 'object') return [];
  return [value, ...['@graph', 'mainEntity', 'itemReviewed', 'exampleOfWork']
    .flatMap(key => structuredBooks(value[key]))];
}

function readBookPage(html, url) {
  if (!html) return null;
  const template = document.createElement('template');
  template.innerHTML = html;
  const page = template.content;
  const meta = (...keys) => {
    for (const key of keys) {
      const value = page.querySelector(`meta[property="${key}"],meta[name="${key}"]`)?.content;
      if (value) return value;
    }
    return '';
  };
  const entities = [...page.querySelectorAll('script[type="application/ld+json"]')].flatMap(script => {
    try { return structuredBooks(JSON.parse(script.textContent)); } catch { return []; }
  });
  const isType = (item, type) => bookList(item['@type']).some(value => bookText(value).split('/').pop() === type);
  const book = entities.find(item => isType(item, 'Book'));
  const product = entities.find(item => isType(item, 'Product'));
  const isbn = [book?.isbn, meta('books:isbn', 'book:isbn'), product?.gtin13, product?.gtin]
    .flatMap(bookList).map(bookISBN).find(Boolean) || '';
  if (!book && !isbn && !/^book/i.test(meta('og:type'))) return null;
  const cover = bookList(book?.image || product?.image || meta('og:image'))[0];
  return {
    isbn, title: bookText(book?.name || product?.name || meta('og:title')),
    author: bookList(book?.author || meta('book:author', 'author')).map(a => bookText(a.name || a)).filter(Boolean).join(', '),
    pages: parseInt(book?.numberOfPages, 10) || '',
    language: bookLanguage(book?.inLanguage?.name || book?.inLanguage || meta('books:language')),
    publisher: bookText(book?.publisher?.name || book?.publisher),
    year: bookText(book?.datePublished || meta('book:release_date')).match(/^\d{4}/)?.[0] || '',
    genre: bookList(book?.genre || meta('book:tag')).join(' '),
    cover: cover ? bookURL(cover.url || cover.contentUrl || cover, url)?.href || '' : '',
    description: bookText(book?.description || product?.description || meta('og:description')),
    source: url.hostname
  };
}

function titleFromBookURL(url) {
  if (!url) return '';
  try {
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    return (parts.reverse().find(part => /\p{L}/u.test(part) && !/^(?:dp|book|product|item|show)$/i.test(part)) || '')
      .replace(/\.(?:html?|aspx?)$/i, '').replace(/[._-]/g, ' ')
      .replace(/\b(?:e knyga|el knyga|ebook|audioknyga|knyga|\d{3,})\b/gi, ' ').replace(/\s+/g, ' ').trim();
  } catch { return ''; }
}

async function catalogBooks(isbn, query) {
  if (!isbn && !query) return [];
  const google = new URL('https://www.googleapis.com/books/v1/volumes');
  google.search = new URLSearchParams({q: isbn ? 'isbn:' + isbn : query, maxResults: '8'});
  const open = new URL('https://openlibrary.org/search.json');
  open.search = new URLSearchParams({
    q: isbn ? 'isbn:' + isbn : query, limit: '8',
    fields: 'title,author_name,isbn,subject,cover_i'
  });
  const [googleData, openData, edition] = await Promise.all([
    bookRequest(google), bookRequest(open), isbn ? bookRequest('https://openlibrary.org/isbn/' + isbn + '.json') : null
  ]);
  const googleBooks = (googleData?.items || []).map(({volumeInfo: book}) => ({
    title: book.title, author: bookList(book.authors).join(', '),
    isbns: bookList(book.industryIdentifiers).map(id => bookISBN(id.identifier)),
    language: bookLanguage(book.language), year: bookText(book.publishedDate).match(/^\d{4}/)?.[0],
    pages: book.pageCount, publisher: book.publisher, genre: bookList(book.categories).join(' '),
    cover: book.imageLinks?.thumbnail?.replace(/^http:/, 'https:'), description: book.description, source: 'Google Books'
  }));
  const openBooks = (openData?.docs || []).map(book => ({
    title: book.title, author: bookList(book.author_name).join(', '),
    isbns: bookList(book.isbn).map(bookISBN), genre: bookList(book.subject).join(' '),
    cover: book.cover_i ? 'https://covers.openlibrary.org/b/id/' + book.cover_i + '-M.jpg' : '',
    source: 'Open Library'
  }));
  if (edition?.title) {
    const ids = [...bookList(edition.isbn_13), ...bookList(edition.isbn_10)].map(bookISBN);
    const work = openBooks.find(book => book.isbns.includes(isbn));
    openBooks.unshift({
      title: edition.title, author: work?.author, isbns: ids,
      language: bookLanguage(edition.languages?.[0]?.key?.split('/').pop()),
      year: bookText(edition.publish_date).match(/\b\d{4}\b/)?.[0], pages: edition.number_of_pages,
      publisher: edition.publishers?.[0], genre: bookList(edition.subjects).join(' ') || work?.genre,
      cover: edition.covers?.[0] > 0 ? 'https://covers.openlibrary.org/b/id/' + edition.covers[0] + '-M.jpg' : '',
      source: 'Open Library'
    });
  }
  return [...googleBooks, ...openBooks];
}

function fillBookGaps(book, candidate, fields) {
  let added = false;
  for (const field of fields) {
    if (!book[field] && candidate[field]) {
      book[field] = candidate[field];
      added = true;
    }
  }
  if (added && candidate.source && !book.sources.includes(candidate.source)) book.sources.push(candidate.source);
}

async function importBook(rawURL, query) {
  const url = rawURL ? bookURL(rawURL) : null;
  if (rawURL && !url) throw Error('Įklijuok galiojančią knygos nuorodą.');
  const key = url && url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '');
  const verified = verifiedEditions[key] || Object.values(verifiedEditions).find(book => book.isbn === bookISBN(query));
  const pageBook = verified || (url && readBookPage(await bookRequest(url, 'text'), url));
  const isbn = pageBook?.isbn || bookISBN(query) || bookISBN(rawURL);
  const title = pageBook?.title || query || titleFromBookURL(url);
  if (!isbn && !title) throw Error('Pagal šią nuorodą nepavyko atpažinti knygos. Įrašyk pavadinimą arba ISBN.');
  const book = {...pageBook, isbn, sources: pageBook?.source ? [pageBook.source] : []};
  const candidates = await catalogBooks(isbn, [title, pageBook?.author].filter(Boolean).join(' '));
  const editionFields = ['title', 'author', 'pages', 'language', 'year', 'publisher', 'genre', 'cover', 'description'];
  const exact = candidates.filter(candidate => isbn && candidate.isbns.includes(isbn));
  exact.forEach(candidate => fillBookGaps(book, candidate, editionFields));
  if (!isbn) {
    const search = normalizedTitle(title);
    const matches = candidates.filter(candidate => {
      const name = normalizedTitle(candidate.title);
      return name && (name === search || normalizedTitle(candidate.title + ' ' + candidate.author) === search) &&
        (!pageBook?.author || normalizedTitle(pageBook.author) === normalizedTitle(candidate.author));
    });
    const first = matches[0];
    if (first) {
      const fields = url ? ['author', 'genre', 'description'] : editionFields;
      fillBookGaps(book, first, fields);
      if (!url) book.isbn = first.isbns.find(Boolean) || '';
      if (!book.title && url) book.title = title;
    }
  }
  if (!book.title) throw Error('Knygos pagal šią nuorodą patikimai rasti nepavyko. Pabandyk įvesti pavadinimą arba ISBN.');
  return book;
}
