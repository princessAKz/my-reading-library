MY READING LIBRARY - įdiegimo instrukcija

Kas yra ši versija
- Mobiliesiems pritaikyta knygų biblioteka.
- Knygų įrašai saugomi naršyklės localStorage.
- Google Books paieška pagal ISBN, įvestą pavadinimą arba atpažįstamą nuorodos tekstą.
- Žanrai, statusai, asmeninis įvertinimas, atsiliepimai, skaitymo datos.
- Viršelio nuotraukos URL arba įkėlimas iš telefono.
- Paieška, statistika, redagavimas, trynimas, JSON atsarginės kopijos eksportas ir importas.
- PWA manifestas ir service worker paruošti diegimui.

Svarbūs apribojimai
- Norint įsidiegti kaip PWA iPhone telefone, failus reikia patalpinti HTTPS svetainėje. Vien atidaryti HTML failą neužtenka.
- Google Books duomenų bazėje nėra visų leidimų. Nuorodos puslapio HTML automatiškai nenuskaitomas, nes daug parduotuvių blokuoja išorines užklausas; jei paieška pagal nuorodą neranda, įveskite knygos pavadinimą arba ISBN.
- Goodreads automatinio reitingo gavimo ši versija neturi. Knygos lange yra nuoroda į Goodreads paiešką; reitingą galima įrašyti rankiniu būdu.
- Duomenys saugomi tame pačiame įrenginyje ir naršyklėje. Tai nėra debesų sinchronizacija. Reguliariai eksportuokite JSON atsarginę kopiją.

Diegimas
1. Įkelkite visus šio aplanko failus į HTTPS statinį hostingą (pvz., GitHub Pages, Netlify ar Cloudflare Pages).
2. Atidarykite paskelbtą HTTPS adresą iPhone Safari.
3. Paspauskite Share -> Add to Home Screen -> Add.
4. Atsidarykite programėlę iš naujos ikonos.

Pastaba: skirtingi hostingai gali turėti skirtingus publikavimo žingsnius. Šis aplankas yra paruoštas statiniam hostingui; jame nėra serverio ar vartotojo paskyrų sistemos.
