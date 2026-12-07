const veriteEdition = {
  title: 'Veritė', author: 'Colleen Hoover', isbn: '9786094796845',
  language: 'Lithuanian', publisher: 'Baltų lankų leidyba', year: '2022', pages: 304,
  genre: 'Psichologinis trileris', originalTitle: 'Verity',
  source: 'Pegasas, Knygos.lt, and the National Library of Lithuania',
  cover: 'https://picfit.pegasas.lt/media/catalog/product/0/0/000000000015001412-1-a-8-3-1a837349040e1467192e4e7dcc528aeaed70d245_9786094796845.jpg?op=resize&q=80&w=400'
};
const veritePrint = {
  ...veriteEdition, isbn: '9786094796760', publisher: 'Baltos lankos',
  source: 'Knygos.lt and VAGA',
  cover: 'https://vaga.lt/image/cache/catalog/data/coveriai/09479676-1000x1000.jpg'
};
const verifiedEditions = {
  'knygos.lt/lt/knygos/verite': veritePrint,
  'vaga.lt/verite': veritePrint,
  'pegasas.lt/verite-e-knyga-15001412': veriteEdition,
  'knygos.lt/lt/elektronines-knygos/verite-1atbf': veriteEdition
};
const verifiedGoodreads = {
  'verity|colleen hoover': {
    url: 'https://www.goodreads.com/book/show/59218704-verity',
    rating: '4.27', count: '4381304', checkedOn: '2026-12-07'
  }
};

const lookupServiceOrigin = 'https://my-reading-library-book-lookup.handy-mite-0187.chatgpt.site';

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

function cleanBookURL(value) {
  const url = bookURL(value);
  if (!url) return null;
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (/^(utm_.+|srsltid|gclid|fbclid|msclkid)$/i.test(key)) url.searchParams.delete(key);
  }
  return url;
}

function bookLanguage(value) {
  const code = normalizedTitle(value).split(' ')[0];
  return {lt:'Lithuanian', lit:'Lithuanian', lietuviu:'Lithuanian', en:'English', eng:'English',
    english:'English', anglu:'English', polish:'Polish', lenku:'Polish', french:'French', prancuzu:'French', russian:'Russian', rus:'Russian', rusu:'Russian', german:'German', vokieciu:'German', spanish:'Spanish', ispanu:'Spanish', pl:'Polish', pol:'Polish', polski:'Polish', de:'German', ger:'German', deu:'German', deutsch:'German',
    fr:'French', fre:'French', fra:'French', francais:'French', es:'Spanish', spa:'Spanish', espanol:'Spanish'}[code] || bookText(value);
}

async function bookRequest(url, type = 'json', timeout = 9000, headers) {
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), timeout);
  try {
    const response = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer', signal: request.signal, headers});
    return response.ok ? await response[type]() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function structuredBooks(value) {
  if (Array.isArray(value)) return value.flatMap(structuredBooks);
  if (!value || typeof value !== 'object') return [];
  return [value, ...['@graph', 'mainEntity', 'itemReviewed', 'exampleOfWork']
    .flatMap(key => structuredBooks(value[key]))];
}

function goodreadsBookURL(value) {
  const url = bookURL(value);
  return url && ['goodreads.com', 'www.goodreads.com', 'm.goodreads.com'].includes(url.hostname) &&
    /^\/(?:[a-z]{2}\/)?book\/show\/\d+/i.test(url.pathname)
    ? 'https://www.goodreads.com' + url.pathname.replace(/^\/[a-z]{2}(?=\/book\/show)/i, '') : '';
}

function goodreadsRating(value, url) {
  const rating = Number(value?.ratingValue);
  const count = Number(value?.ratingCount);
  return url && rating > 0 && rating <= 5 && Number.isInteger(count) && count > 0
    ? {url, rating: String(rating), count: String(count), checkedOn: new Date().toISOString().slice(0, 10)}
    : null;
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
  const item = name => {
    const tag = page.querySelector(`[itemprop="${name}"]`);
    return tag?.getAttribute('content') || tag?.textContent?.trim() || '';
  };
  const names = value => bookList(value).map(entry => bookText(entry?.name || (typeof entry === 'string' ? entry : ''))).filter(Boolean).join(', ');
  const isType = (item, type) => bookList(item['@type']).some(value => bookText(value).split('/').pop() === type);
  const book = entities.find(item => isType(item, 'Book'));
  const product = entities.find(item => isType(item, 'Product'));
  const isbn = [book?.isbn, meta('books:isbn', 'book:isbn'), item('isbn'), product?.gtin13, product?.gtin]
    .flatMap(bookList).map(bookISBN).find(Boolean) || '';
  if (!book && !isbn && !/^book/i.test(meta('og:type'))) return null;
  const cover = bookList(book?.image || product?.image || meta('og:image'))[0];
  const goodreadsUrl = goodreadsBookURL(url.href) || bookList(book?.sameAs)
    .map(goodreadsBookURL).find(Boolean);
  const originalTitle = bookList(book?.workTranslation).length ? '' :
    bookText(book?.translationOfWork?.name || book?.exampleOfWork?.name || book?.alternativeHeadline);
  return {
    isbn, originalTitle, goodreadsUrl,
    goodreads: goodreadsRating(book?.aggregateRating, goodreadsBookURL(url.href)),
    title: bookText(book?.name || product?.name || meta('og:title') || page.querySelector('h1')?.textContent),
    author: names(book?.author || item('author') || meta('book:author', 'books:author')),
    pages: parseInt(book?.numberOfPages || item('numberOfPages'), 10) || '',
    language: bookLanguage(book?.inLanguage?.name || book?.inLanguage || item('inLanguage') || meta('books:language')),
    publisher: names(book?.publisher || item('publisher')),
    year: bookText(book?.datePublished || item('datePublished') || meta('book:release_date')).match(/^\d{4}/)?.[0] || '',
    genre: bookList(book?.genre || meta('book:tag')).join(' '),
    cover: cover ? bookURL(cover.url || cover.contentUrl || cover, url)?.href || '' : '',
    description: bookText(book?.description || product?.description || meta('og:description')),
    source: url.hostname
  };
}

function openLibraryEdition(book, work, options = {}) {
  const language = book.languages?.[0]?.key?.split('/').pop() || book.language?.[0];
  const cover = book.covers?.find(id => id > 0) || book.cover_i;
  return {
    title: book.title, author: work.author || '', isbn: [...bookList(book.isbn_13),
      ...bookList(book.isbn_10), ...bookList(book.isbn)].map(bookISBN).find(Boolean) || '',
    language: bookLanguage(language),
    year: bookText(book.publish_date?.[0] && Array.isArray(book.publish_date)
      ? book.publish_date[0] : book.publish_date).match(/\b\d{4}\b/)?.[0],
    pages: book.number_of_pages, publisher: book.publishers?.[0] || book.publisher?.[0],
    genre: bookList(book.subjects || work.subject).join(' '),
    cover: cover ? 'https://covers.openlibrary.org/b/id/' + cover + '-M.jpg' : '',
    source: 'Open Library', ...options
  };
}

async function libraryLinkedBook(url) {
  const goodreads = goodreadsBookURL(url.href);
  if (goodreads) {
    const id = new URL(goodreads).pathname.match(/^\/book\/show\/(\d+)/)?.[1];
    const search = new URL('https://openlibrary.org/search.json');
    search.search = new URLSearchParams({
      q: 'id_goodreads:' + id, limit: '3',
      fields: 'key,title,author_name,isbn,editions,editions.key,editions.title,editions.language,editions.isbn,editions.cover_i,editions.publisher,editions.publish_date'
    });
    const data = await bookRequest(search);
    const work = data?.docs?.length === 1 ? data.docs[0] : null;
    const editions = work?.editions?.docs;
    if (!work) return null;
    if (editions?.length !== 1) {
      return {title: work.title, author: bookList(work.author_name).join(', '),
        goodreadsUrl: goodreads, source: 'Open Library'};
    }
    const matched = editions[0];
    const edition = /^\/books\/OL\d+M$/.test(matched.key) ?
      await bookRequest('https://openlibrary.org' + matched.key + '.json') : null;
    return openLibraryEdition({...matched, ...edition}, {
      author: bookList(work.author_name).join(', '), subject: work.subject
    }, {goodreadsUrl: goodreads});
  }
  if (['openlibrary.org','www.openlibrary.org'].includes(url.hostname)) {
    const key = url.pathname.match(/^\/books\/OL\d+M(?=\/|\.json$|$)/)?.[0];
    if (!key) return null;
    const edition = await bookRequest('https://openlibrary.org' + key + '.json');
    if (!edition?.title) return null;
    const authors = await Promise.all(bookList(edition.authors).slice(0, 5).map(author =>
      /^\/authors\/OL\d+A$/.test(author.key) ?
        bookRequest('https://openlibrary.org' + author.key + '.json') : null));
    return openLibraryEdition(edition, {author: authors.map(author => author?.name).filter(Boolean).join(', ')});
  }
  if (url.hostname === 'books.apple.com') {
    const id = url.pathname.match(/\/id(\d+)\/?$/)?.[1];
    if (!id) return null;
    const country = url.pathname.match(/^\/([a-z]{2})\//i)?.[1] || 'us';
    const response = await bookRequest('https://itunes.apple.com/lookup?' +
      new URLSearchParams({id, country, entity: 'ebook'}));
    const book = response?.results?.find(item => String(item.trackId) === id && item.kind === 'ebook');
    return book && {
      title: book.trackName, author: book.artistName, format: 'E-book',
      year: bookText(book.releaseDate).match(/^\d{4}/)?.[0], cover: book.artworkUrl100,
      genre: bookList(book.genres).join(' '), description: book.description?.replace(/<[^>]*>/g, ' '),
      source: 'Apple Books'
    };
  }
  return null;
}

function titleFromBookURL(url) {
  if (!url) return '';
  try {
    const parts = decodeURIComponent(url.pathname).split('/').filter(Boolean);
    if (goodreadsBookURL(url.href)) {
      return (new URL(goodreadsBookURL(url.href)).pathname.split('/')[3] || '').replace(/^\d+[.-]?/, '').replace(/[._-]+/g, ' ').trim();
    }
    return (parts.reverse().find(part => /\p{L}/u.test(part) &&
      !/^(?:dp|books?|works|products?|item|show|id\d+|OL\d+[MW])$/i.test(part)) || '')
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
  const apple = new URL('https://itunes.apple.com/search');
  apple.search = new URLSearchParams({term: query, entity: 'ebook', limit: '8'});
  const [googleData, openData, edition, appleData] = await Promise.all([
    bookRequest(google), bookRequest(open), isbn ? bookRequest('https://openlibrary.org/isbn/' + isbn + '.json') : null,
    !isbn && query ? bookRequest(apple) : null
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
    workOnly: true, isbns: bookList(book.isbn).map(bookISBN), genre: bookList(book.subject).join(' '),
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
  const appleBooks = (appleData?.results || []).map(book => ({
    title: book.trackName, author: book.artistName, isbns: [],
    year: bookText(book.releaseDate).match(/^\d{4}/)?.[0],
    cover: book.artworkUrl100, format: 'E-book',
    genre: bookList(book.genres).join(' '), description: book.description?.replace(/<[^>]*>/g, ' '),
    source: 'Apple Books'
  }));
  return [...googleBooks, ...openBooks, ...appleBooks];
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

const lookupAccessKey = 'myReadingLibrary.lookupAccess';

function lookupAccess() {
  try { return localStorage.getItem(lookupAccessKey) || ''; } catch { return ''; }
}

function lookupServiceRequest(route, params, timeout) {
  const endpoint = new URL(route, lookupServiceOrigin);
  endpoint.search = new URLSearchParams(params);
  const access = lookupAccess();
  if (access) endpoint.searchParams.set('mode', 'extended');
  return bookRequest(endpoint, 'json', access ? timeout : 17000, access ? {Authorization:'Bearer ' + access} : undefined);
}

async function readThroughLookupService(url) {
  if (url.protocol !== 'https:' || ['openlibrary.org', 'www.openlibrary.org', 'books.apple.com'].includes(url.hostname)) return null;
  const data = await lookupServiceRequest('/book', {url:url.href}, 44000);
  const normalize = item => ({
    ...item, language: bookLanguage(item.language),
    sources: [item.source].filter(Boolean)
  });
  return data && {
    book: data.book?.title ? normalize(data.book) : null,
    alternatives: bookList(data.alternatives).filter(item => item?.title && item.author).map(normalize)
  };
}

async function importBook(rawURL, query, onStage = () => {}) {
  const url = rawURL ? cleanBookURL(rawURL) : null;
  if (rawURL && !url) throw Error('Paste a valid book link.');
  const key = url && url.hostname.replace(/^www\./, '') + url.pathname.replace(/\/$/, '');
  const inputISBN = bookISBN(query) ||
    (url && (bookISBN(url.searchParams.get('isbn')) || bookISBN(url.pathname)));
  const verified = verifiedEditions[key] || Object.values(verifiedEditions).find(book => book.isbn === inputISBN);
  let pageBook = lookupAccess() ? null : verified;
  let alternatives = [];
  if (!pageBook && url) {
    onStage('Reading the page and checking bookstores');
    const [page, linked, remote] = await Promise.all([
      bookRequest(url, 'text').then(html => readBookPage(html, url)),
      libraryLinkedBook(url),
      readThroughLookupService(url)
    ]);
    pageBook = remote?.book || page || linked || verified;
    alternatives = remote?.alternatives || [];
    if (pageBook) {
      const merged = {...pageBook, sources: pageBook.sources || [pageBook.source].filter(Boolean)};
      for (const extra of [page, linked]) {
        if (extra && (!merged.isbn || !extra.isbn || merged.isbn === extra.isbn) &&
            (!merged.author || !extra.author || normalizedTitle(merged.author) === normalizedTitle(extra.author))) {
          fillBookGaps(merged, extra, [...editionFields, 'isbn', 'goodreadsUrl', 'originalTitle', 'goodreads']);
        }
      }
      pageBook = merged;
    }
  }
  const confirmedAlternate = inputISBN && alternatives.find(option => option.isbn === inputISBN);
  if (!pageBook && confirmedAlternate) pageBook = confirmedAlternate;
  if (!pageBook && alternatives.length) return {options:alternatives, alternateSource:true};
  const isbn = pageBook?.isbn || inputISBN;
  const title = pageBook?.title || query || titleFromBookURL(url);
  if (!isbn && !title) throw Error('Could not identify the book from this link. Enter its title or ISBN.');
  const book = {...pageBook, isbn, sources: pageBook?.sources || (pageBook?.source ? [pageBook.source] : [])};
  onStage(isbn ? 'Checking the ISBN across book catalogs' : 'Searching book catalogs');
  const search = [title, pageBook?.author].filter(Boolean).join(' ');
  let candidates = await catalogBooks(isbn, search);
  if (isbn && !pageBook?.title && !candidates.length && title) candidates = await catalogBooks('', search);
  const exact = candidates.filter(candidate => isbn && candidate.isbns.includes(isbn));
  exact.filter(candidate => !candidate.workOnly).forEach(candidate => fillBookGaps(book, candidate, editionFields));
  exact.filter(candidate => candidate.workOnly).forEach(candidate => {
    if (normalizedTitle(book.title) === normalizedTitle(candidate.title)) {
      fillBookGaps(book, candidate, ['author', 'genre', 'description']);
    }
  });
  if (isbn && !book.title && candidates.length) return {options: bookOptions(exact.length ? exact : candidates)};

  if (!isbn) {
    const search = normalizedTitle(title);
    const matches = candidates.filter(candidate => {
      const name = normalizedTitle(candidate.title);
      const author = normalizedTitle(candidate.author);
      return name && author && (name === search || normalizedTitle(candidate.title + ' ' + candidate.author) === search) &&
        (!pageBook?.author || normalizedTitle(pageBook.author) === author);
    });

    if (pageBook?.title && pageBook.author) {
      // Work-level metadata can be shared across editions. Page count, cover and publication data cannot.
      matches.forEach(candidate => fillBookGaps(book, candidate, ['genre', 'description']));
    } else {
      const options = bookOptions(matches.length ? matches : candidates);
      if (options.length) return {options};
    }
  }
  if (!book.title || !book.author) {
    if (book.title && pageBook?.title) return book;
    throw Error('Could not verify the book from this link. Try its title and author, or ISBN.');
  }
  return attachGoodreads(book, rawURL, onStage);
}

const editionFields = ['title', 'author', 'pages', 'language', 'year', 'publisher', 'genre', 'cover', 'description'];

function bookOptions(candidates) {
  const works = new Map();
  for (const candidate of candidates) {
    if (!candidate.title || !candidate.author) continue;
    const key = normalizedTitle(candidate.title) + '|' + normalizedTitle(candidate.author);
    const options = works.get(key) || [];
    options.push(candidate);
    works.set(key, options);
  }
  const results = [...works.values()].flatMap(options => {
    const knownEditions = new Map();
    for (const candidate of options) {
      const isbn = !candidate.workOnly && candidate.isbns.find(Boolean);
      if (isbn && !knownEditions.has(isbn)) knownEditions.set(isbn, candidate);
    }
    const choices = knownEditions.size ? [...knownEditions.values()] :
      [options.find(candidate => !candidate.workOnly) || options[0]];
    return choices.map(first => {
      const book = {title: first.title, author: first.author, sources: [first.source]};
      const isbn = !first.workOnly && first.isbns.find(Boolean);
      if (isbn) book.isbn = isbn;
      fillBookGaps(book, first, [...editionFields, 'format']);
      for (const candidate of options) {
        const sameEdition = isbn && !candidate.workOnly && candidate.isbns.includes(isbn);
        fillBookGaps(book, candidate, sameEdition ? editionFields : ['genre', 'description']);
      }
      return book;
    });
  });
  return results.slice(0, 8);
}

async function attachGoodreads(book, rawURL, onStage = () => {}) {
  if (!book.goodreads && book.title && book.author && lookupAccess()) {
    onStage('Looking up the Goodreads rating');
    const result = await lookupServiceRequest('/rating',{
      title:book.title, author:book.author, isbn:book.isbn || '',
      originalTitle:book.originalTitle || '', goodreadsUrl:book.goodreadsUrl || ''
    }, 29000);
    if (result?.goodreads) {
      book.goodreads = result.goodreads;
      book.originalTitle ||= result.originalTitle;
    }
  }
  const workTitle = book.originalTitle || book.title;
  const workKey = normalizedTitle(workTitle) + '|' + normalizedTitle(book.author);
  const knownRating = verifiedGoodreads[workKey];
  book.goodreads ||= knownRating;
  if (!book.goodreads && book.goodreadsUrl && book.goodreadsUrl !== goodreadsBookURL(rawURL)) {
    onStage('Checking the Goodreads rating');
    const linkedURL = new URL(book.goodreadsUrl);
    const linked = readBookPage(await bookRequest(linkedURL, 'text'), linkedURL);
    if (linked && normalizedTitle(linked.author) === normalizedTitle(book.author) &&
        normalizedTitle(linked.title) === normalizedTitle(workTitle)) book.goodreads = linked.goodreads;
  }
  return book;
}
