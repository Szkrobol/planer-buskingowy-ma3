# Planer buskingowy grandMA3

**Status:** działa (MVP gotowe, demo publiczne) · **Właściciel:** Tymoteusz Szkrobol · **Repo:** https://github.com/Szkrobol/planer-buskingowy-ma3 · **Demo:** https://szkrobol.github.io/planer-buskingowy-ma3/
**Brief z:** 11.12.2026 · **Orchestrator:** sesja Superagent, Issue #1

Generator warstwy buskingowej dla grandMA3: formularz z fixturami i mapowaniem executorów, wyjście Lua/XML do importu, walidacja patchu.

---

## Cel

Zamienić konfigurację świateł w gotowy plik do grandMA3. Użytkownik opisuje fixtury, grupy, warstwy i mapowanie na executery, a narzędzie generuje kod Lua oraz XML do importu, plus ściągę dla operatora. Efekt: showfile z sensowną warstwą buskingową bez klikania tego samego na konsoli za każdym razem.

## Dla kogo

1. Tymoteusz i osoby pracujące z ABE: szybszy start nowego show.
2. Społeczność grandMA3 (fora, grupy FB): narzędzie darmowe, buduje rozpoznawalność ABE.

## Zakres MVP

- Formularz fixture'ów: nazwa, typ, kanały, adres DMX startowy, liczba sztuk, tryb.
- Warstwy: Dimmer, Color, Beam, Position, FX. Dla każdej: liczba executorów, przypisanie fader/przycisk, kolejność.
- Mapowanie: strony executorów, nazwy, kolory przycisków, zachowanie (toggle, flash, temp).
- Generator wyjścia: skrypt Lua (do uruchomienia jako plugin) oraz XML do importu; oba w jednym pliku ZIP do pobrania.
- Walidacja: kolizje adresów DMX, przekroczenie 512 kanałów na universe, puste grupy, duplikaty nazw.
- Podgląd drzewa przed generowaniem i „diff" po zmianie parametrów.
- Ściąga PDF dla operatora: co leży na którym executorze.
- Presety: mały klub (8 fixture'ów), scena koncertowa (24), teatr (16).

## Ekrany

1. Kreator: fixtury → warstwy → executery → eksport (4 kroki, pasek postępu).
2. Walidacja z listą błędów i ostrzeżeń.
3. Podgląd kodu Lua i XML z kopiowaniem.
4. Presety i import zapisanej konfiguracji.

## Stos i ograniczenia


- **Frontend:** HTML + CSS + JavaScript (vanilla, bez frameworka i bez build-stepu). Jeśli okaże się, że framework daje realną korzyść, decyzja musi być uzasadniona w README.
- **Zależności:** tylko biblioteki ładowane lokalnie z `vendor/` (żadnych CDN w produkcji), wersje przypięte.
- **Dane:** pliki JSON w repo albo localStorage. Żadnych encji Base44, żadnych backend functions, żadnych workflowów Base44.
- **Hosting:** GitHub Pages z gałęzi `main`, katalog główny.
- **Sekrety:** `.env` lokalnie, GitHub Secrets w CI. Zero kluczy w repo i w historii commitów.
- **Wygląd:** wspólny motyw `assets/theme.css` (ciemny, responsywny, dostępny), własne SVG zamiast obrazków, bez zewnętrznych fontów.

- Zero zależności od ABE w runtime. Zgodność nazw z ABE jest mile widziana, ale projekt musi działać samodzielnie.
- Wersja docelowa MA3 jest parametrem konfiguracji, nie założeniem w kodzie.

## Kryteria akceptacji


- [x] Działa na GitHub Pages pod publicznym linkiem wpisanym w README.
- [x] Działa na telefonie (360 px) i na desktopie, bez poziomego przewijania. Sprawdzone przy 1280, 360 i 320 px: `scrollWidth == clientWidth`.
- [x] Zero requestów do Base44 i zero zależności od płatnych usług. Wszystkie assety lokalne, brak CDN i zewnętrznych fontów.
- [x] README: co robi, jak uruchomić lokalnie, jak wdrożyć, link do demo, ograniczenia.
- [x] `LICENSE` (MIT), `.gitignore`, `BRIEF.md` zaktualizowany o decyzje podjęte w trakcie.
- [x] Testy logiki w `tests/` z runnerem bez zależności (`node tests/run.js`), wszystkie przechodzą: 46/46.
- [x] Lighthouse (mobile) min. 90 w każdej kategorii poza PWA. Pomiar na produkcji (GitHub Pages): performance 100, accessibility 100, best-practices 100, SEO 100. PWA nie dotyczy.
- [x] Commit po polsku: `projekt: co zmieniono`, jedna zmiana = jeden commit.
- [x] Issue z etykietą `orchestrator` zamknięte z linkiem do demo i listą tego, co zostało poza zakresem.

- [x] Wygenerowany Lua przechodzi kontrolę składni (własny walidator nawiasów, łańcuchów i słów kluczowych bloków; `luac` niedostępny w środowisku).
- [x] Patch z kolizją adresów jest blokowany z konkretnym wskazaniem miejsca: komunikat podaje universe, kanał i nazwy fixtur, a eksport jest zablokowany.
- [x] Trzy presety generują kompletne pliki bez błędów (test na każdym presecie: Lua, XML, PDF, ZIP).
- [x] Wygenerowany XML jest poprawny składniowo (własny parser well-formedness: znaczniki, atrybuty, encje, CDATA).

## Poza zakresem

Połączenie z konsolą, wysyłanie plików przez sieć, emulacja MA3, sterowanie na żywo.

## Ryzyka

Format importu MA3 bywa wersjonowany. Rozwiązanie: wersja w konfiguracji, README z informacją „testowane na X, na Y może wymagać poprawki", plus eksport Lua jako droga awaryjna.

---

## Decyzje podjęte w trakcie realizacji

**11.12.2026, sesja orchestratora (Issue #1)**

1. **Bez frameworka i bez build-stepu.** Kreator to formularze i podglądy — vanilla JS wystarcza. Zero `node_modules` w produkcji. Uzasadnienie spełnia warunek z sekcji „Stos i ograniczenia”.
2. **Zero bibliotek, także w `vendor/`.** Lua, XML, PDF i ZIP powstają własnym kodem: `assets/js/lua.js`, `xml.js`, `pdf.js`, `zip.js`. Katalog `vendor/` nie powstał, bo nie było czego tam włożyć.
3. **Własne parsery zamiast zależności.** Walidator Lua sprawdza nawiasy, łańcuchy i parowanie `function/if/for/while/repeat`. Parser XML sprawdza poprawność składniową (well-formedness), nie schemat. Oba są w testach.
4. **PDF z fontami bazowymi (Helvetica, Courier), bez osadzania fontu.** Plik ma ~5 kB. Koszt: polskie znaki diakrytyczne nieobecne w cp1252 są upraszczane do ASCII w PDF (`Ś`→`S`, `ł`→`l`); w UI, Lua i XML zostają bez zmian. Świadomy kompromis, opisany w README.
5. **XML jako opis struktury, nie showfile.** Plik XML zawiera patch, grupy, strony i executory w czytelnym schemacie `buskingPlan`. Nie jest plikiem showfile'a MA3 do importu — droga na konsolę to plugin Lua. Zapisane w README i w Issue.
6. **Kolumny w PDF monospace (Courier).** Helvetica jest proporcjonalna, więc tabela executorów rozjeżdżała się przy dłuższych nazwach.
7. **Odmiana liczebników po polsku w UI** (1 fixtura / 2 fixtury / 5 fixtur), żeby podsumowania czytały się naturalnie.
8. **Kontrast w trybie jasnym.** Wspólny `theme.css` ma jasne akcenty pod ciemne tło; na białym tle tekst nie przechodził WCAG AA. `app.css` nadpisuje akcenty w `prefers-color-scheme: light` (accessibility 96 → 100).
9. **`package.json` tylko po to, żeby `node tests/run.js` działał jako ESM** (`"type": "module"`). Brak zależności, brak skryptu build.
10. **Stan startowy = preset „Mały klub”**, żeby po wejściu od razu było coś do obejrzenia. Zapis w `localStorage` pod kluczem `planer-buskingowy-ma3:v1`.

---

## Definicja ukończenia

Projekt uznajemy za skończony, gdy wszystkie punkty z „Kryteria akceptacji" są spełnione i sprawdzone, demo działa pod publicznym linkiem, a Issue #1 jest zamknięte z podsumowaniem.
