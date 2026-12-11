# Planer buskingowy grandMA3

**Status:** w budowie · **Właściciel:** Tymoteusz Szkrobol · **Repo:** https://github.com/Szkrobol/planer-buskingowy-ma3 · **Demo:** https://szkrobol.github.io/planer-buskingowy-ma3/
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


- [ ] Działa na GitHub Pages pod publicznym linkiem wpisanym w README.
- [ ] Działa na telefonie (360 px) i na desktopie, bez poziomego przewijania.
- [ ] Zero requestów do Base44 i zero zależności od płatnych usług.
- [ ] README: co robi, jak uruchomić lokalnie, jak wdrożyć, link do demo, ograniczenia.
- [ ] `LICENSE` (MIT), `.gitignore`, `BRIEF.md` zaktualizowany o decyzje podjęte w trakcie.
- [ ] Testy logiki w `tests/` z runnerem bez zależności (`node tests/run.js` albo `python tests/run.py`), wszystkie przechodzą.
- [ ] Lighthouse (mobile) min. 90 w każdej kategorii poza PWA, jeśli PWA nie dotyczy.
- [ ] Commit po polsku: `projekt: co zmieniono`, jedna zmiana = jeden commit.
- [ ] Issue z etykietą `orchestrator` zamknięte z linkiem do demo i listą tego, co zostało poza zakresem.

- [ ] Wygenerowany Lua przechodzi kontrolę składni (własny walidator nawiasów i słów kluczowych albo `luac` jeśli dostępny w CI lokalnie).
- [ ] Patch z kolizją adresów jest blokowany z konkretnym wskazaniem miejsca.
- [ ] Trzy presety generują kompletne pliki bez błędów.
- [ ] Wygenerowany XML jest poprawny składniowo (walidacja parserem).

## Poza zakresem

Połączenie z konsolą, wysyłanie plików przez sieć, emulacja MA3, sterowanie na żywo.

## Ryzyka

Format importu MA3 bywa wersjonowany. Rozwiązanie: wersja w konfiguracji, README z informacją „testowane na X, na Y może wymagać poprawki", plus eksport Lua jako droga awaryjna.

---

## Definicja ukończenia

Projekt uznajemy za skończony, gdy wszystkie punkty z „Kryteria akceptacji" są spełnione i sprawdzone, demo działa pod publicznym linkiem, a Issue #1 jest zamknięte z podsumowaniem.
