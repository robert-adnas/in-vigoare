# Încă în vigoare

Povești scurte, cu surse, despre reguli scrise demult care produc efecte și azi: un tratat, o formulă de împărțire a puterii, o lege, o procedură de vot. Fiecare poveste e legată de un loc de pe hartă.

Numele e provizoriu.

## Pornire

Ai nevoie doar de Node 18 sau mai nou. Proiectul nu are dependențe, deci nu există `npm install`.

```
npm run dev        build, apoi server local; rebuild la fiecare salvare din content/stories
npm run build      doar generează site/data/stories.json
npm test           testele (node --test)
npm run country -- leban     caută codul unei țări după numele ei în engleză
```

`npm run dev` afișează două adrese: una pentru calculator și una pentru rețeaua locală. De pe telefon, în același Wi-Fi, o deschizi pe a doua.

Site-ul nu merge deschis direct din fișier (`file://`): browserul blochează modulele și datele. Are nevoie de un server, oricare.

## Structură

```
content/stories/         poveștile, câte un fișier Markdown
scripts/
  build.mjs              citește și verifică poveștile, scrie site/data/stories.json
  dev.mjs                server local și rebuild
  countries.mjs          caută coduri de țară
  lib/                   parserul de front matter și cel de Markdown
site/                    site-ul static, complet; folderul acesta se publică
  index.html
  css/app.css            tot stilul; culorile sunt variabile la începutul fișierului
  js/main.js             ține lista, harta și panoul de citit în pas cu adresa
  js/views.js            markup pentru listă, poveste și Sublinieri
  js/geo/                TopoJSON reader, proiecții, modelul lumii
  js/map/                motorul de rânduri, harta lumii, harta mică a poveștii
  data/countries-50m.json    geometria
  data/stories.json          generat de build
test/                    teste pentru motor, proiecții și formatul poveștilor
```

## Cum adaugi o poveste

Creezi `content/stories/<an>-<id>.md`. Build-ul verifică fișierul și, dacă lipsește ceva, se oprește și spune ce și pe ce rând.

```
---
id: liban                 # adresa poveștii: #poveste-liban
status: published         # published sau planned
year: 1932                # anul regulii; lista e ordonată după el
place: Liban
title: Țara care nu se mai numără
country: "422"            # codul ISO 3166-1 numeric; îl afli cu npm run country
at: [35.5, 33.9]          # [longitudine, latitudine]: unde stă marcajul pe hartă
verified: 2026-12         # când au fost verificate ultima dată faptele
map_center: [35.0, 33.5]  # mijlocul hărții mici din poveste
map_width_km: 1580        # cât cuprinde harta mică, în kilometri
map_caption: Libanul, pe coasta de est a Mediteranei.
map_labels:               # nume pe harta mică: Nume | longitudine, latitudine | aliniere
  - Liban | 34.9, 33.9 | right
  - Turcia | 33.6, 37.9
---

Un singur paragraf de deschidere, înainte de primul titlu.

## Regula

Paragrafe.

## De ținut minte

O singură frază.

## Surse

- [Ce e sursa](https://exemplu.org/articol)
- [A doua sursă](https://exemplu.org/altul)
```

Reguli pe care le verifică build-ul:

- Numele fișierului este `<year>-<id>.md`.
- O poveste `planned` are nevoie doar de `id`, `status`, `year`, `place`, `title`, `country` și `at`. Apare în listă cu gri, ca „de scris”, și pe hartă ca o liniuță, fără evidențiere.
- O poveste `published` are un paragraf de deschidere, cel puțin trei secțiuni, secțiunea `De ținut minte` cu o singură frază, secțiunea `Surse` cu cel puțin două linkuri, `verified` și toate câmpurile `map_`.
- `at` trebuie să cadă în țara indicată sau lângă ea. Longitudinea e prima.
- Lungimea țintă e de circa 600 de cuvinte. Sub 350 sau peste 900, build-ul avertizează, dar nu se oprește.
- Din Markdown merg doar paragrafe, titluri `## `, liste `- ` (numai la surse), `*cursiv*`, `**aldin**` și `[linkuri](https://…)`. Orice altceva e eroare.

Două câmpuri opționale:

- `box: [lonMin, latMin, lonMax, latMax]`, când locul e doar o parte dintr-o țară. Svalbard e partea din Norvegia aflată în `[8, 74, 36, 81]`.
- La `map_labels`, alinierea `right` pune capătul din dreapta al numelui în punctul dat, iar `left` pe cel din stânga. Fără aliniere, numele e centrat pe punct. Eticheta cu același text ca `place` e scrisă îngroșat.

## Cum e desenată harta

Uscatul e desenat din rânduri orizontale, ca un text, iar locurile cu poveste sunt urme de marker peste rânduri.

1. `js/geo/world.js` citește geometria și dă câte o intrare pe țară, cu cheia ei (codul ISO numeric).
2. Țările sunt proiectate o singură dată (Equal Earth, centrat pe 11°E).
3. La fiecare schimbare de lățime, `js/map/ruled.js` calculează din nou unde intră și unde iese fiecare rând din fiecare țară. Rândurile rămân la un pixel grosime și la distanță egală la orice mărime, ca un text care se rearanjează.
4. Rândurile țărilor vecine se unesc (`mergeRows`), deci pe hartă nu apar granițe.

Harta mică dintr-o poveste folosește același motor, cu o proiecție locală (Lambert azimutală), corectă și lângă poli.

## Ce urmează: lentile

O lentilă colorează harta după o întrebare: ce regim politic are fiecare țară, de cine a fost colonizată, pe cine a colonizat. Motorul e pregătit pentru asta: `mergeRows` primește rândurile unui grup de țări și întoarce un singur traseu, deci o lentilă înseamnă câte un traseu pe culoare.

Ce lipsește sunt datele și legenda. Fiecare lentilă are nevoie de o definiție scrisă, de sursă și de an afișate în legendă și de o categorie „disputat”, pentru că „a fost colonizată?” e o clasificare, nu un fapt simplu. Ordinea propusă: regimul politic (V-Dem, patru categorii), colonizarea cu ani (COLDAT și ICOW), forma de guvernământ, apoi lentile pe ani cu un cursor de timp.

## Ce desenează geometria

`site/data/countries-50m.json` e Natural Earth la scara 1:50m, în format TopoJSON. Natural Earth desenează controlul de fapt asupra unui teritoriu, nu recunoașterea lui. Harta urmează perspectiva ONU acolo unde fișierul o contrazice, în `site/js/geo/un-view.js`:

- Crimeea e la Ucraina (inelul ei e mutat întreg de la Rusia).
- Înălțimile Golan sunt la Siria. Tăietura e o linie dreaptă, cu eroare de câțiva kilometri.
- Sahara Occidentală e un singur teritoriu, la sud de paralela de 27°40′ N. Partea pe care Natural Earth o dădea Marocului e mutată. Eroarea e tot de câțiva kilometri.

Rămân cum le desenează Natural Earth: Abhazia la Georgia, Transnistria la Moldova, Karabahul la Azerbaidjan (toate trei coincid cu ONU). Taiwan, Palestina (Cisiordania și Gaza) și Kosovo sunt unități separate, deși cartografia ONU nu le tratează la fel (Taiwan apare acolo ca parte a Chinei); asta e alegerea proiectului. Somaliland, Ciprul de Nord, ghețarul Siachen și teritoriile australiene din Oceanul Indian nu sunt unități: harta le unește cu Somalia, Cipru, India și Australia. Granițele disputate pe care ONU nu le hotărăște (Cașmir, Hala'ib, Arunachal) rămân ca în fișier.

Pentru povești nu contează. Pentru o lentilă politică, legenda trebuie să spună asta.

O singură unitate nu are cod ISO numeric: Kosovo, sub codul `KOS`. Regula: o unitate e o țară cu cod ISO 3166-1 sau recunoscută de multe state (Kosovo). Restul se alipește statului de care ține, în `FOLDED_INTO` din `site/js/geo/world.js`.

## Publicare

`site/` e un site static complet. Merge pe orice găzduire de fișiere statice. Adresele sunt de forma `#poveste-liban`, deci nu e nevoie de reguli de rewrite.

`site/data/stories.json` e generat. Fie îl ții în repo, fie rulezi `npm run build` la publicare.

## Font

Archivo, încărcat de la Google Fonts. Fără rețea, textul cade pe Arial și layoutul rămâne întreg. Pentru o variantă fără Google, pui fișierul variabil în `site/` și înlocuiești linkul din `index.html` cu un `@font-face` care declară `font-weight: 100 900` și `font-stretch: 62% 125%`.
