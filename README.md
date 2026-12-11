# Planer buskingowy grandMA3

Wpisujesz fixtury i sposób pracy, dostajesz gotowy plugin Lua, opis XML i ściągę PDF z warstwą buskingową do grandMA3.

**Demo:** https://szkrobol.github.io/planer-buskingowy-ma3/ · **Licencja:** MIT · **Status:** działa

## Co to robi

Kreator w czterech krokach:

1. **Fixtury** — nazwa, typ, kanały, liczba sztuk, universe i adres DMX. Patch liczy się na bieżąco.
2. **Warstwy** — Dimmer, Color, Beam, Position, FX: liczba executorów, fader czy przycisk, zachowanie (temp / toggle / flash), kolejność, grupy docelowe.
3. **Executory** — plan rozłożony na strony i sloty. Nazwy i zachowanie można nadpisać.
4. **Eksport** — walidacja, drzewo showfile'a, diff od poprzedniego generowania, podgląd kodu i pobieranie.

Wynik to paczka ZIP:

| Plik | Co zawiera |
| --- | --- |
| `*.lua` | plugin do uruchomienia na konsoli: tworzy grupy, przypisuje je do executorów, ustawia nazwy stron i executorów |
| `*.xml` | przenośny opis struktury: patch, grupy, strony, executery, kolory |
| `*-sciaga.pdf` | ściąga operatora: co leży na którym executorze, jaką funkcję ma przycisk |
| `*.json` | konfiguracja do ponownego wczytania w planerze |
| `README.txt` | instrukcja wgrania na konsolę |

Dodatkowo: presety (mały klub 8 fixtur, scena koncertowa 24, teatr 16), zapis konfiguracji w przeglądarce, import i eksport JSON.

## Demo

https://szkrobol.github.io/planer-buskingowy-ma3/

## Uruchomienie lokalne

Projekt jest statyczny (bez build-stepu), więc wystarczy dowolny serwer plików:

```bash
git clone https://github.com/Szkrobol/planer-buskingowy-ma3.git
cd planer-buskingowy-ma3
python3 -m http.server 8000
# otwórz http://localhost:8000
```

Nie otwieraj `index.html` bezpośrednio z dysku: moduły ES (`type="module"`) wymagają protokołu HTTP.

## Testy

```bash
node tests/run.js
```

Testy nie mają żadnych zależności (czysty Node). Sprawdzają model i presety, walidację patchu (kolizje, 512 kanałów, duplikaty, puste warstwy), generator Lua i XML, własne parsery składni, PDF, ZIP, diff oraz deterministyczność eksportu. Aktualnie 46 testów, wszystkie przechodzą.

## Wdrożenie

GitHub Pages z gałęzi `main`, katalog główny. Push do `main` publikuje zmiany.

Alternatywy (też darmowe, bez zmian w kodzie): Netlify, Cloudflare Pages, Vercel — wskaż katalog główny jako publish directory, nie ma komendy build.

## Struktura

```
.
├── index.html              # punkt wejścia aplikacji
├── assets/
│   ├── theme.css           # wspólny motyw (ciemny, responsywny)
│   ├── app.css             # style kreatora
│   ├── favicon.svg         # ikona (własne SVG, bez obrazków rastrowych)
│   └── js/
│       ├── model.js        # dane, typy fixtur, presety, normalizacja
│       ├── plan.js         # grupy, executery, strony
│       ├── validate.js     # walidacja patchu i planu
│       ├── lua.js          # generator Lua + walidator składni
│       ├── xml.js          # generator XML + parser poprawności
│       ├── pdf.js          # ściąga PDF (własny writer, fonty bazowe)
│       ├── zip.js          # archiwum ZIP (metoda store, własny CRC32)
│       ├── diff.js         # snapshot i diff konfiguracji
│       ├── export.js       # składanie artefaktów
│       └── ui.js           # kreator: renderowanie i obsługa zdarzeń
├── tests/run.js            # testy bez zależności
├── BRIEF.md                # zakres i kryteria akceptacji
├── LICENSE
└── README.md
```

## Decyzje projektowe

- **Bez frameworka.** Kreator to formularze i podglądy, więc vanilla JS wystarcza. Zero build-stepu, zero `node_modules` w produkcji, strona działa też z pliku na pendrive'ie (poza modułami ES).
- **Zero zależności runtime.** Lua, XML, PDF i ZIP są generowane własnym kodem. Żadnego CDN, żadnych bibliotek z `vendor/`, bo żadna nie była potrzebna.
- **Dane w `localStorage` i plikach JSON.** Żadnego backendu, żadnych kont, żadnych encji Base44. Gdyby subskrypcja Base44 wygasła, projekt działa dalej.
- **Fonty systemowe.** Bez zewnętrznych fontów: szybciej i bez requestów do obcych domen.
- **PDF z fontami bazowymi.** Helvetica i Courier z kodowaniem WinAnsi, bez osadzania fontu (pliki są małe). Skutek: polskie znaki diakrytyczne, których nie ma w cp1252, są upraszczane do ASCII (`Ś` → `S`, `ł` → `l`); `ó` zostaje. W interfejsie i w Lua/XML polskie znaki są bez zmian.

## Ograniczenia

- **Format importu MA3 jest wersjonowany.** Plugin jest generowany pod wersję wybraną w kreatorze (parametr, nie założenie w kodzie). Testowane składniowo własnym walidatorem, nie na fizycznej konsoli. Jeśli konsola odrzuci polecenie, popraw je w pliku `.lua` — wszystkie dane siedzą w tabeli `CONFIG` na górze pliku.
- **XML to opis struktury, nie gotowy showfile.** Plik jest poprawny składniowo (własny parser sprawdza to przy każdym eksporcie), ale nie jest plikiem showfile'a MA3 do bezpośredniego importu. Drogą do konsoli jest plugin Lua; XML służy do archiwizacji i wymiany danych.
- **Kolory przycisków i funkcje temp/toggle/flash ustawiasz na konsoli.** Plugin wypisuje na końcu listę, których executorów to dotyczy. Składnia `Appearance` bywa różna między wersjami, więc nie zgadujemy jej w kodzie.
- **Poza zakresem:** połączenie z konsolą, wysyłanie plików przez sieć, emulacja MA3, sterowanie na żywo.
- **Brak zgodności nazw z ABE.** Projekt jest samodzielny; nazwy warstw (Dimmer/Color/Beam/Position/FX) pokrywają się intuicyjnie, ale nie ma zależności runtime.

## Zasady projektu

1. **Zero zależności od Base44.** Żadnych encji, backend functions, workflowów ani hostingu Base44.
2. **Zero sekretów w repo.** `.env` lokalnie, GitHub Secrets w CI.
3. **Bez frameworka, dopóki nie jest konieczny.** Statyczny HTML/CSS/JS, brak build-stepu.
4. **Test przed commitem.** `node tests/run.js` musi przechodzić.
5. **Commit po polsku:** `projekt: co zmieniono`.

## Brief i kryteria akceptacji

Pełny zakres i lista kryteriów: [BRIEF.md](BRIEF.md). Zadanie orchestratora: [Issue #1](https://github.com/Szkrobol/planer-buskingowy-ma3/issues/1).

## Licencja

MIT, szczegóły w [LICENSE](LICENSE).
