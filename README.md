# 🕹️ Atari 8-bit Charset Studio

> Profesjonalny, webowy edytor zestawów znaków (fontów) oraz map ekranu dla komputerów **Atari 8-bit (seria 400/800, XL, XE)**.  
> Aplikacja działa w 100% po stronie przeglądarki (SPA, Offline-first) z bezpośrednim odwzorowaniem sprzętowej pamięci retro w `Typed Arrays` i akcelerowanym renderowaniem na HTML5 `<canvas>`.

[![Live Demo](https://img.shields.io/badge/demo-online-brightgreen.svg?style=for-the-badge&logo=github)](https://grzes71.github.io/atari-charset-studio/)
[![Release](https://img.shields.io/github/v/release/grzes71/atari-charset-studio?style=for-the-badge&logo=github)](https://github.com/grzes71/atari-charset-studio/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

👉 **Wersja online (GitHub Pages):** [https://grzes71.github.io/atari-charset-studio/](https://grzes71.github.io/atari-charset-studio/)

![Screenshot](/img/screenshot.png)

---

## 📑 Spis Treści
- [Główne Funkcjonalności](#-główne-funkcjonalności)
- [Wersja Online (GitHub Pages)](#-wersja-online-github-pages)
- [Wymagania i Uruchomienie Lokalne](#-wymagania-i-uruchomienie-lokalne)
- [Instrukcja Użytkowania](#-instrukcja-użytkowania)
  - [1. Pasek Główny i Zarządzanie Bankami](#1-pasek-główny-i-zarządzanie-bankami)
  - [2. Edytor Pojedynczego Glifu (Glyph Editor)](#2-edytor-pojedynczego-glifu-glyph-editor)
  - [3. Podgląd Banku (Charset Sheet)](#3-podgląd-banku-charset-sheet)
  - [4. Rejestry Kolorów Atari GTIA & Paleta](#4-rejestry-kolorów-atari-gtia--paleta)
  - [5. Edytor Mapy Ekranu (Display List View)](#5-edytor-mapy-ekranu-display-list-view)
  - [6. Zapis i Odczyt Projektów oraz Plików (.json, .atrview, .fnt)](#6-zapis-i-odczyt-projektów-oraz-plików-json-atrview-fnt)
- [Obsługiwane Formaty Plików (Import / Eksport)](#-obsługiwane-formaty-plików-import--eksport)
- [Architektura Techniczna i Zgodność ze Sprzętem](#-architektura-techniczna-i-zgodność-ze-sprzętem)
  - [Obsługiwane Tryby Układu ANTIC](#obsługiwane-tryby-układu-antic)
  - [Struktura Pamięci](#struktura-pamięci)
- [Struktura Projektu](#-struktura-projektu)
- [Testy i Budowanie](#-testy-i-budowanie)
- [Uruchamianie Wersji Produkcyjnej (Asset z Release)](#-uruchamianie-wersji-produkcyjnej-asset-z-release)
- [Automatyzacja Wydań i Wdrożenie (GitHub Actions & GitHub Pages)](#-automatyzacja-wydań-i-wdrożenie-github-actions--github-pages)
- [Licencja](#-licencja)

---

## ✨ Główne Funkcjonalności

* 🚀 **Wierność sprzętowa Atari 8-bit:** Operacje na surowych buforach `Uint8Array(1024)` (128 glifów x 8 bajtów) i `Uint8Array(40)` na wiersz ekranu.
* 🎨 **Wsparcie dla 3 trybów ANTIC:**
  * **Antic 2:** Hires Text 40x24 (1 bit/piksel, 8x8 px).
  * **Antic 4:** Multicolor Text 40x24 (2 bity/piksel, 4x8 px, do 5 kolorów).
  * **Antic 5:** Multicolor Double-Height Text 40x12 (2 bity/piksel, 4x16 px, podwójna wysokość linii).
* 🌈 **Autentyczna paleta kolorów Atari GTIA:**
  * 256-kolorowa tablica konwersji Atari NTSC/Altirra LUT na RGB.
  * Interaktywny selektor rejestrów: `COLBAK`, `COLPF0`, `COLPF1`, `COLPF2`, `COLPF3`.
  * Niezależne palety dla każdego wiersza ekranu oraz tryby nakładania (*bieżący wiersz*, *wszystkie wiersze*, *wiersze banku*).
  * Presety kolorystyczne (*Klasyczny Atari Blue*, *Retro Dark Studio*, *Green Phosphor*, *Amber CRT*).
* 🛠️ **Zaawansowane narzędzia edycji glifu:**
  * Przesuwanie w 4 kierunkach z opcjonalnym zawijaniem (Wrap).
  * Odbicia lustrzane (Flip Horizontal / Flip Vertical).
  * Odwracanie bitów (Invert), czyszczenie (Clear), kopiowanie i wklejanie (Copy/Paste).
  * Podgląd glifu w skali 1:1 oraz powiększeniu 2:1.
* 📺 **Symulator Display List (Mapa Ekranu):**
  * Konfiguracja trybu ANTIC (2, 4, 5) oraz banku znaków niezależnie dla każdego wiersza.
  * Indywidualna paleta kolorów rejestrów dla każdego wiersza Display List.
  * Tryb malowania pędzlem wybranego znaku oraz bezpośrednie wpisywanie tekstu z klawiatury.
  * Dynamiczne dodawanie, usuwanie, przestawianie i wypełnianie wierszy.
* 💾 **Wszechstronny Import i Eksport:**
  * **Natywny projekt JSON (`.json`):** Pełny zapis i odczyt projektu (wszystkie banki, cała Display List, kolory wierszy, stan edytora).
  * **Autozapis (opcja):** Po zaznaczeniu pola *Autozapis* projekt zapisuje się w pamięci przeglądarki i wraca po odświeżeniu strony. Wyłączenie opcji usuwa zapisaną kopię.
  * **Kompatybilność z Atari FontMaker (`.atrview`):** Bezproblemowa wymiana projektów z popularnym narzędziem fontmaker.
  * **Surowe pliki binarne (`.fnt` / `.rom` / `.bin`):** 1024-bajtowe zrzuty zestawów znaków dla assemblerów (MADS, Mac/65, CC65).
  * **Kod źródłowy MADS (`.asm`):** Fonty, mapa ekranu i kolory wierszy jako dane do dołączenia przez `icl`.
  * **Program na Atari (`.xex`):** Mapa ekranu jako gotowy program do uruchomienia w emulatorze lub na prawdziwym Atari.
  * **Drag & Drop:** Inteligentne wczytywanie upuszczonych plików `.json`, `.atrview` oraz `.fnt`.
  * Wbudowany standardowy zestaw znaków Atari XL/XE OS ROM.
  * Pełna historia operacji **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`).

---

## 🌐 Wersja Online (GitHub Pages)

Aplikacja jest dostępna bezpośrednio w przeglądarce bez konieczności instalowania czegokolwiek:

👉 **[https://grzes71.github.io/atari-charset-studio/](https://grzes71.github.io/atari-charset-studio/)**

Dzięki architekturze Client-Side SPA całe przetwarzanie odbywa się lokalnie w Twojej przeglądarce, a Twoje fonty i mapy nie opuszczają Twojego komputera.

---

## 📦 Wymagania i Uruchomienie Lokalne

### Wymagania wstępne
* **Node.js** w wersji 18+ (zalecana wersja 20 lub 24)
* Menedżer pakietów **npm** lub **pnpm**

### Instalacja zależności
```bash
npm install
```

### Uruchomienie serwera deweloperskiego
```bash
npm run dev
```
Aplikacja uruchomi się lokalnie pod adresem: **[http://localhost:3000](http://localhost:3000)**.

---

## 📖 Instrukcja Użytkowania

### 1. Pasek Główny i Zarządzanie Bankami
* **Wybór Banku:** Z rozwijanej listy wybierz aktywny zestaw znaków.
* **Nowy Bank (+):** Tworzy nowy, pusty bank znaków w projekcie.
* **Duplikuj Bank:** Tworzy kopię bieżącego banku do dalszych modyfikacji.
* **Załaduj ROM:** Przywraca standardowy font systemowy Atari XL/XE w aktywnym banku.
* **Cofnij / Ponów:** Przyciski historii operacji (dostępne również pod skrótami `Ctrl+Z` oraz `Ctrl+Y`).

### 2. Edytor Pojedynczego Glifu (Glyph Editor)
* **Siatka pikseli:** 
  * Kliknij lub przeciągnij **lewym przyciskiem myszy**, aby malować aktywnym kolorem / bitem.
  * Kliknij **prawym przyciskiem myszy**, aby użyć gumki (wstawić tło / 0).
* **Wybór par bitów (dla trybów Antic 4 i 5):**
  * `00` -> Kolor tła `COLBAK`
  * `01` -> Kolor pola `COLPF0`
  * `10` -> Kolor pola `COLPF1`
  * `11` -> Kolor pola `COLPF2` (lub `COLPF3` przy włączonej inwersji)
* **Narzędzia transformacji:**
  * Strzałki: przesunięcie pikseli w górę/dół/lewo/prawo (zaznacz opcję *Zawijaj*, aby piksele wychodzące za krawędź pojawiały się z drugiej strony).
  * *Odbij H / Odbij V*: lustrzane odbicie w poziomie lub pionie.
  * *Odwróć*: negacja wszystkich pikseli (NOT).
  * *Kopiuj / Wklej*: kopiowanie 8 bajtów glifu (lub 32 bajtów kafla) do schowka aplikacji.
* **Kafel 2x2:** Po zaznaczeniu tego pola rysujesz cztery znaki jako jeden obrazek (16x16 pikseli, a w Antic 4 i 5 8x16).
  * Kafel zawiera wybrany znak. Układ *Jak w zestawie* bierze znaki leżące obok siebie w zestawie (n, n+1, n+16, n+17), a *Kolejne znaki* bierze n, n+1, n+2, n+3.
  * Wszystkie narzędzia transformacji działają na całym kaflu.
  * Pędzel na mapie ekranu stawia cały kafel. Kafle malowane jednym ruchem układają się obok siebie.

### 3. Podgląd Banku (Charset Sheet)
* Wyświetla 128 znaków banku w siatce 16x8.
* Kliknięcie na dowolny znak wybiera go jako aktywny do edycji oraz do malowania na mapie ekranu.
* Pasek informacyjny wyświetla numer znaku, wartość szesnastkową (`$00`–`$7F`) oraz kod wewnętrzny.
* Przycisk **Inwersja (+128)** przełącza podgląd znaków z ustawionym 7. bitem (inwersja wideo w trybie 2 / 5. kolor w trybach 4 i 5).

### 4. Rejestry Kolorów Atari GTIA & Paleta
* Kliknij w jeden z 5 rejestrów (`COLBAK`, `COLPF0`, `COLPF1`, `COLPF2`, `COLPF3`), aby go aktywować.
* Wybierz kolor z 256-polowej matrycy (16 odcieni Hue w kolumnach x 8 poziomów jasności Luma w wierszach).
* Możesz skorzystać z gotowych presetów kolorystycznych umieszczonych w nagłówku panelu.

### 5. Edytor Mapy Ekranu (Display List View)
* Symuluje ekran Atari złożony z wierszy o szerokości 40 kolumn.
* **Kontrolki przy każdym wierszu:**
  * Wybór trybu graficznego: `Antic 2 (Hires)`, `Antic 4 (Multi)` lub `Antic 5 (Double)`.
  * Przypisanie banku znaków do danej linii tekstu.
  * Przenoszenie wiersza w górę / w dół oraz usuwanie wiersza.
* **Tryb Malowania (Lewy Przycisk Myszy):** Klikaj i przeciągaj po wierszach ekranu, aby stawiać wybrany z banku znak.
* **Próbnik / Pipeta Znaku (Prawy Przycisk Myszy):** Kliknięcie prawym przyciskiem myszy na dowolnym znaku na mapie ekranu natychmiast aktywuje ten znak w panelu *Zestaw Znaków i Paleta* (oraz w edytorze glifu), przełączając aktywny bank oraz stan inwersji / 5. koloru.
* **Tryb Wpisywania Tekstu:** Wpisz tekst w polu tekstowym i kliknij *Wstaw* — litery zostaną automatycznie przekonwertowane na kody ekranowe Atari i umieszczone w wybranym wierszu.
* **Wypełnij / Wyczyść:** Przyciski szybkiego wypełnienia wiersza aktywnym znakiem lub wyczyszczenia spacjami.

### 6. Zapis i Odczyt Projektów oraz Plików (.json, .atrview, .fnt)
* **Pełny Zapis Projektu (.json):** Kliknij główny przycisk **Zapisz projekt (.json)**. Aplikacja wyeksportuje kompletny stan edytora w ustrukturyzowanym formacie JSON (wszystkie banki, mapa ekranu, palety wierszy, stan edytora).
* **Wczytanie Projektu (.json):** Kliknij przycisk **.json** lub upuść plik `.json` w oknie aplikacji.
* **Format Atari FontMaker (.atrview):**
  * **Zapisz .atrview:** Eksportuje dane w formacie zgodnym z programem Atari FontMaker.
  * **Wczytaj .atrview:** Wczytuje projekty zapisane w Atari FontMaker.
* **Pojedyncze Pliki Binarne (.fnt / .rom):**
  * **Pobierz .fnt:** Zapisuje aktywny bank jako surowy zrzut binarny 1024B (128 znaków x 8 bajtów).
  * **Wczytaj .fnt:** Tworzy nowy bank ze wskazanego pliku binarnego. Font 2048 B wczytuje się jako dwa banki.
* **Kod źródłowy MADS (.asm):** Przycisk **.asm** otwiera okno z wyborem danych, podglądem, kopiowaniem i pobieraniem. Plik zawiera same dane, bez `org` i kodu:
  * `font_<nazwa>`: font (1024 B) wyrównany do 1 KB, więc jego adres można wpisać do `CHBASE`.
  * `screen_data`, `screen_width`, `screen_height`: kody ekranowe i wymiary.
  * `screen_mode`, `screen_font`: tryb ANTIC i starszy bajt adresu fontu dla każdego wiersza.
  * `color_bak`, `color_pf0`–`color_pf3`: kolory dla każdego wiersza.
* **Program na Atari (.xex):** Przycisk **.xex** zapisuje program, który wyświetla mapę ekranu z fontami i kolorami każdego wiersza.
  * Ekran może mieć najwyżej 240 linii (wiersz Antic 5 zajmuje 16 linii, pozostałe 8).
  * Atari ma mało czasu na zmianę ustawień między wierszami. Gdy w jednym miejscu zmienia się naraz font, tło i wszystkie cztery kolory, w górnej linii wiersza mogą być widoczne pojedyncze piksele w starym kolorze. Aplikacja wypisuje wtedy numery takich wierszy.

---

## 💾 Obsługiwane Formaty Plików (Import / Eksport)

Atari Charset Studio zapewnia kompleksową obsługę trzech kluczowych formatów plików:

| Format | Rozszerzenie | Import | Eksport | Zakres danych i Zastosowanie |
|---|---|:---:|:---:|---|
| **Natywny Projekt Studio** | `.json` / `.acs.json` | ✅ | ✅ | **Zalecany format roboczy.** Bezstratny zapis całego środowiska: nielimitowana liczba banków znaków, kompletna Display List (Antic 2/4/5), per-wierszowe rejestry kolorów GTIA, kody ekranowe i stan widoku edytora. Format tekstowy, czytelny i idealny do wersjonowania w Git. |
| **Atari FontMaker Project** | `.atrview` | ✅ | ✅ | Format wymiany danych z popularnym programem *Atari FontMaker*. Obejmuje do 4 banków znaków (4096 bajtów), matrycę ekranu 40 kolumn oraz 10-bajtową bazową paletę kolorów. |
| **Surowy Font Binarny** | `.fnt` / `.rom` / `.bin` | ✅ | ✅ | Czysty zrzut binarny pamięci fontu o rozmiarze **1024 bajtów** (128 znaków x 8 bajtów) bez dodatkowych nagłówków. Format gotowy do bezpośredniego włączenia do assemblera (`ins "font.fnt"` w MADS/Mac65) lub załadowania do emulatora Altirra. |

### Struktura Natywnego Formatu JSON (`.json`)

Natywny format projektu charakteryzuje się czytelną strukturą, w której dane binarne glifów i ekranu kodowane są w postaci ciągów szesnastkowych (HEX):

```json
{
  "format": "atari-charset-studio",
  "version": 1,
  "appVersion": "1.6.0",
  "createdAt": "2026-08-24T09:00:00.000Z",
  "name": "MojProjekt",
  "activeBankId": "bank-0",
  "banks": [
    {
      "id": "bank-0",
      "name": "Font Glowny",
      "data": "0000000000000000..." // 2048 znaków HEX = 1024 bajty
    }
  ],
  "colorRegisters": {
    "COLBAK": 0,
    "COLPF0": 40,
    "COLPF1": 202,
    "COLPF2": 148,
    "COLPF3": 70
  },
  "paletteApplyMode": "currentRow",
  "screenRows": [
    {
      "id": "row-0",
      "mode": 2,
      "bankId": "bank-0",
      "charData": "0001020304...", // 80 znaków HEX = 40 bajtów
      "colorRegisters": {
        "COLBAK": 0,
        "COLPF0": 40,
        "COLPF1": 202,
        "COLPF2": 148,
        "COLPF3": 70
      }
    }
  ],
  "editorState": {
    "selectedCharIndex": 33,
    "activeColorBitPair": 1,
    "paintTool": "draw",
    "screenPaintMode": "glyph",
    "selectedRowIndex": 0,
    "selectedColIndex": 0
  }
}
```

---

## 🏛️ Architektura Techniczna i Zgodność ze Sprzętem

### Obsługiwane Tryby Układu ANTIC

| Tryb ANTIC | Typ | Kolumny x Wiersze | Rozdzielczość Znaku | Liczba Kolorów | Odwzorowanie Bitów |
|---|---|---|---|---|---|
| **Antic 2** | Hires Text | 40 x 24 | 8 x 8 pikseli | 2 kolory | 1 bit/px (`0`=COLPF2, `1`=odcień COLPF2 z jasnością COLPF1). Bit 7 kodu znaku odwraca kolory. COLBAK to na Atari kolor ramki ekranu. |
| **Antic 4** | Multicolor Text | 40 x 24 | 4 x 8 pikseli | do 5 kolorów | 2 bity/px (`00`=COLBAK, `01`=COLPF0, `10`=COLPF1, `11`=COLPF2/3). |
| **Antic 5** | Multicolor Double | 40 x 12 | 4 x 16 pikseli | do 5 kolorów | 2 bity/px, każda z 8 linii glifu rysowana dwukrotnie w pionie. |

### Struktura Pamięci
* **Bank Fontu:** Bufor `Uint8Array(1024)`. Znak `N` (0–127) zajmuje bajty od indeksu `N * 8` do `N * 8 + 7`.
* **Wiersz Ekranu:** Bufor `Uint8Array(40)` zawierający kody znaków (0–255).

---

## 📂 Struktura Projektu

```
atari-charset-studio/
├── src/
│   ├── components/            # Komponenty interfejsu React
│   │   ├── Toolbar/           # Główny pasek narzędzi, import/eksport, zarządzanie bankami
│   │   ├── GlyphEditor/       # Edytor powiększonego znaku i narzędzia transformacji
│   │   ├── CharsetSheet/      # Siatka podglądu 128 znaków banku
│   │   ├── ColorPalette/      # Selektor rejestrów GTIA i 256-kolorowa matryca
│   │   └── ScreenMap/         # Edytor mapy ekranu (Display List)
│   ├── core/                  # Czysta domena biznesowa retro (bez zależności od Reacta)
│   │   ├── renderers/         # Silniki renderowania Canvas (Glyph, Sheet, ScreenMap)
│   │   └── services/          # Manipulacja glifami i konwerter kolorów
│   ├── store/                 # Globalny magazyn stanu Zustand z historią Undo/Redo
│   ├── utils/                 # Pomocniki bitowe, Atari Color LUT, domyślny ROM font, File I/O
│   ├── types/                 # Definicje typów TypeScript
│   ├── App.tsx                # Główny layout i skróty klawiaturowe
│   └── index.css              # Style Tailwind CSS i motyw retro dark
├── tests/                     # Testy jednostkowe Vitest (bitwise, manipulator, LUT)
├── spec.md                    # Specyfikacja techniczna aplikacji
├── architecture.md            # Dokumentacja architektury
└── package.json               # Konfiguracja projektu i zależności
```

---

## 🧪 Testy i Budowanie

### Uruchomienie testów jednostkowych (Vitest)
```bash
npm run test:run
```

### Budowanie wersji produkcyjnej
```bash
npm run build
```
Zbudowane, zoptymalizowane pliki produkcyjne zostaną wygenerowane w katalogu `dist/`.

### Lokalny podgląd buildu produkcyjnego (Vite Preview)
```bash
npm run preview
```
Uruchomi lokalny serwer HTTP serwujący zawartość katalogu `dist/` (domyślnie pod adresem `http://localhost:4173`).

---

## 🚀 Uruchamianie Wersji Produkcyjnej (Asset z Release)

Aplikacja jest w pełni statyczną aplikacją SPA (Single Page Application). Każdy oficjalny GitHub Release zawiera gotową paczkę `atari-charset-studio-vX.Y.Z.zip` ze skompilowanym kodem (`index.html` oraz zasoby w katalogu `assets/`).

### Jak uruchomić pobraną paczkę zip:

1. **Pobierz i rozpakuj** plik `atari-charset-studio-vX.Y.Z.zip` ze strony [Releases w repozytorium](https://github.com/grzes71/atari-charset-studio/releases).
2. Ze względu na politykę bezpieczeństwa nowoczesnych przeglądarek dla modułów JavaScript (ES Modules / CORS), plików SPA nie należy otwierać bezpośrednio dwuklikiem protokołem `file://`. Wystarczy uruchomić prosty, lokalny serwer HTTP w rozpakowanym katalogu:

#### Opcja A: Poprzez Node.js (`npx`)
W rozpakowanym folderze wykonaj:
```bash
npx serve .
# lub
npx http-server .
```
Aplikacja otworzy się pod adresem wskazanym w konsoli (np. `http://localhost:3000` lub `http://localhost:8080`).

#### Opcja B: Poprzez Pythona 3 (bez konieczności posiadania Node.js)
W rozpakowanym folderze uruchom:
```bash
python -m http.server 8080
```
Następnie otwórz przeglądarkę pod adresem: **[http://localhost:8080](http://localhost:8080)**.

#### Opcja C: Rozszerzenie VS Code (Live Server)
Otwórz rozpakowany folder w VS Code, kliknij prawym przyciskiem myszy na plik `index.html` i wybierz **"Open with Live Server"**.

#### Opcja D: Dowolny hosting statyczny / serwer WWW
Zawartość rozpakowanego archiwum można bezpośrednio wgrać na dowolny serwer lub hosting statyczny (GitHub Pages, Cloudflare Pages, Netlify, Vercel, Nginx, Apache, Caddy).

---

## ⚙️ Automatyzacja Wydań i Wdrożenie (GitHub Actions & GitHub Pages)

W repozytorium skonfigurowany jest w pełni zautomatyzowany przepływ wydań CI/CD ([release-on-pr-merge.yml](.github/workflows/release-on-pr-merge.yml)):

1. **Wyzwalacz (Trigger):**
   * Workflow uruchamia się automatycznie po **scaleniu (merge) Pull Requesta** do gałęzi `main` lub `master`.
2. **Automatyczne wersjonowanie SemVer (Conventional Commits):**
   * Analizuje tytuł PR oraz historię commitów zawartych w PR:
     * `feat:` ➔ podbicie wersji **minor** (np. `v1.0.2` ➔ `v1.1.0`).
     * `fix:`, `perf:` ➔ podbicie wersji **patch** (np. `v1.0.2` ➔ `v1.0.3`).
     * `BREAKING CHANGE:` lub `!:` ➔ podbicie wersji **major** (np. `v1.0.2` ➔ `v2.0.0`).
     * Pozostałe (np. `docs:`, `chore:`, `style:`) ➔ brak podbicia wersji i pominięcie wydania.
3. **Aktualizacja wersji i rejestru zmian:**
   * Automatycznie podbija wersję w `package.json` oraz `package-lock.json`.
   * Generuje i dołącza nowy wpis w pliku `CHANGELOG.md` z listą wprowadzonych zmian.
   * Tworzy commit `chore: release vX.Y.Z [skip ci]`.
4. **Weryfikacja, Budowanie i Pakowanie:**
   * Uruchamia zestaw testów jednostkowych (`npm run test:run`).
   * Buduje zoptymalizowaną wersję produkcyjną (`npm run build`).
   * Pakuje zawartość katalogu `dist/` do archiwum zip: `atari-charset-studio-vX.Y.Z.zip`.
   * Dopiero po udanych testach i budowaniu wypycha commit z nową wersją do gałęzi głównej.
5. **Wdrożenie na GitHub Pages:**
   * Automatycznie publikuje najnowszą wersję z katalogu `dist/` na gałąź `gh-pages`.
   * Aktualizacja strony online [https://grzes71.github.io/atari-charset-studio/](https://grzes71.github.io/atari-charset-studio/) następuje bezobsługowo przy każdym wydaniu.
6. **Publikacja GitHub Release:**
   * Tworzy nowy tag Git `vX.Y.Z` oraz oficjalny GitHub Release z automatycznie sformatowanymi Release Notes i dołączonym plikiem `.zip` jako gotowym do pobrania assetem.

---

## 📜 Licencja
Projekt udostępniony na licencji [**MIT**](LICENSE). Dedykowany społeczności retrocomputingu i twórcom oprogramowania dla komputerów Atari 8-bit.

Dołączone fonty interfejsu (JetBrains Mono i Press Start 2P) są na licencji SIL Open Font License 1.1. Jej treść jest w katalogu [public/licenses](public/licenses).

