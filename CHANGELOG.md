# Changelog

Všetky významné zmeny testovacích scenárov sa zapisujú sem. Formát vychádza z
[Keep a Changelog](https://keepachangelog.com/sk/1.1.0/).

## [Unreleased] – 2026-12-08

### Pridané
- **Skupina `quality` (4 b) sa hodnotí automaticky**: nový súbor `scenarios/quality.yaml` (13 scenárov, váhy = body):
  - `quality-functions` (2 b): aspoň 5 vlastných funkcií (definícií s telom, vrátane `main`),
  - `quality-err-*` (10 × 0.15 b): chybová správa pomenúva, čo je zle – chýbajúci argument (`--crew`, `--days`,
    `--food`, `--oxygen`), argument bez hodnoty, zlú hodnotu (`abc`), hodnotu mimo rozsahu (`101`), neznámy argument,
    duplicitný argument (a hovorí o opakovaní), neplatný deň `--solar-storm`; stdout aj stderr sa akceptuje,
  - `quality-help-details` (0.25 b): nápoveda uvádza rozsahy a tvar použitia argumentov,
  - `quality-invalid-answer-warning` (0.25 b): po neplatnej odpovedi `y/n` sa vypíše upozornenie.
- **Statická analýza v reporte** (plugin `plugins/code-analysis.js`, informatívna, body neovplyvňuje):
  - `gcc -fanalyzer` (vždy) a voliteľne `cppcheck` a `lizard` (ak sú na `PATH`; chýbajúci nástroj sa uvedie
    v reporte ako „nenainštalovaný“),
  - sekcia **Statická analýza** na konci `report.md` (verzie nástrojov, počty nálezov, prvých 25 nálezov, tabuľka
    funkcií s NLOC/CCN/parametrami) a súbory `analysis/gcc.txt`, `cppcheck.txt`, `lizard.csv`, `summary.json`,
    ktoré sa zbalia aj do `<student>-results.zip`,
  - beží aj pri nepodarenom preklade, text od študenta sa vkladá len do blokov kódu s bezpečným plotom.
- `README.md`: sekcie o skupine `quality`, analýze kódu a prečo nie SonarQube.

### Zmenené
- Výzva `y/n` v interaktívnych scenároch sa rozpozná aj **bez zátvoriek** (`y/n`, `Y/N`, `y / n`, popri `[y/n]`, `(y/n)`,
  `[Y/N]`, `[y/N]`): regex `[\[(]\s*[yY]\s*/\s*[nN]\s*[\])]` je nahradený regexom `\b[yY]\s*/\s*[nN]\b` (30 výskytov
  v `interactive.yaml` a `quality.yaml`). Práce, ktoré vypisujú `y/n` bez zátvoriek (lev_turov, jakub_surovec), sa už
  neposudzujú ako práce bez otázky. Referenčné riešenie ostáva 20/20.
- Upgrade `tui-grade` z 1.0.1 na **1.1.0** (`"tui-grade": "^1.1.0"` z npm).
- `assignment.yaml`:
  - skupina `quality` už nie je manuálna a má `requires_build: false`,
  - `preset: none` a explicitný zoznam vstavaných pluginov v poradí predvoleného presetu; `code-analysis` je zaradený
    za `reporter-markdown` a pred `reporter-zip`, aby bola analýza v reporte aj v ZIP-e (nový vstavaný plugin
    budúcej verzie `tui-grade` treba do zoznamu doplniť ručne).
- Scenár `build-structure` už nekontroluje počet funkcií, ale že `src/main.c` existuje a obsahuje kód. Počet funkcií
  sa boduje iba v `quality-functions`, aby sa nepenalizoval dvakrát.
- `--help` v `args-help` už nevyžaduje presné slovo „Help“/„Pomoc“, prijíma aj iné veľkosti písmen a synonymá
  (`napoveda`, `usage`, `pouzitie`).

### Opravené (z auditu, TODO.md body 1–3)
- `quality-err-duplicate`: regexy dostali na začiatok `^`. Bez neho sa obe predbežné kontroly skúšali na každom
  znaku a čas rástol so štvorcom veľkosti výstupu (400 KB ≈ 63 s, 1 MiB ≈ 7 minút), takže jedna práca s veľkým
  výstupom by zablokovala celé hodnotenie. Teraz 1 MiB trvá 1 ms; výsledky všetkých prác sú rovnaké.
- `sim-deterministic` a `int-deterministic` už nepustia nedeterministický program: medzi dve spustenia pribudol krok
  `pause: { seconds: 1.1 }` (nový krok v `plugins/same-output.js`). Programy so `srand(time(NULL))` vypísali dvakrát
  hneď za sebou to isté a test prešiel. Po oprave zlyhali navyše alex_schulcz, darien_dalog, monika_balazova,
  peter_balaz, peter_krutil a timotej_simunic; zaokrúhlené body sa nezmenili.
- Analýza po `tui-grade rescore`: `rescore` nespúšťa vlastné reportéry, preto sa sekcia z `report.md` stratí a v plugine
  sa to opraviť nedá. Plugin teraz ukladá kópiu sekcie do `analysis/section.md` (ostáva aj v ZIP-e) a README obsahuje
  príkaz, ktorý ju do `report.md` vráti.

### Overenie
- 125 scenárov je platných. Referenčné riešenie: 20/20 (presne 19.97), skupina `quality` 4/4; jediný červený scenár je
  `args-no-arguments`.
- Pluginy otestované s reálnym `cppcheck` 2.22.0 a `lizard` 1.26.1 nad 28 prácami, bez nástrojov na `PATH` (body
  nezmenené) a so zdrojmi s backtickami, `|`, HTML, riadiacimi znakmi, veľmi dlhými riadkami a syntaktickými chybami.

## [1.0.0] – 2026-12-07

Prvá verzia testov pre semestrálne zadanie 1 (MISSION CONTROL), 112 scenárov.

### Pridané
- **Scenáre** v `scenarios/`:
  - `build.yaml` (2): aspoň 5 vlastných funkcií v `src/main.c`, program sa dá spustiť.
  - `args.yaml` (58): `--help`, argumenty v ľubovoľnom poradí, chýbajúce povinné argumenty, argument bez
    hodnoty, neceločíselné hodnoty, hodnoty mimo rozsahu, hraničné platné hodnoty (1/100, 1/365, 0/1000000),
    neplatné a platné dni `--solar-storm`, duplicitné a neznáme argumenty.
  - `simulation.yaml` (21): denná spotreba a zostatky po dňoch, škálovanie podľa posádky, dlhá misia, slnečná
    búrka v dňoch 1/2/3, búrka násobená posádkou, búrka v poslednom dni, zlyhanie spôsobené búrkou, náhodná búrka
    (1 deň, 5 dní, rôzna poloha argumentu), nedostatok jedla/kyslíka/oboch, o jednotku menej, nulové zásoby,
    deterministický výstup.
  - `interactive.yaml` (21): otázka `[y/n]` presne po každom dni okrem posledného, `y`/`Y`/`n`/`N`, neplatné
    odpovede (`x`, `2`, `maybe`, prázdny riadok), koniec vstupu, `--non-interactive` bez otázok aj pri zatvorenom
    vstupe, žiadna otázka po zlyhaní, tri scenáre v reálnom terminále (výzva viditeľná pred odpoveďou).
  - `statistics.yaml` (10): úspech, presné vyčerpanie zásob nie je zlyhanie, predčasné ukončenie (33.33 / 66.67 /
    12.50 / 57.14 %), zlyhanie pre jedlo, kyslík a po búrke, nula dokončených dní.
- **Plugin** `plugins/same-output.js` s checkom `same_output` na porovnanie výstupu a exit kódu dvoch spustení.
- `package.json` so závislosťou `tui-grade` (potrebuje ju plugin) a skriptmi `check` a `describe`.
- Registrácia pluginu v `assignment.yaml`.
- `README.md` s popisom scenárov, bodovania, rozhodnutí a údržby.

### Zmenené
- `assignment.yaml`: vzor `student_id` zvláda aj mená bez stredného mena (`alex_schulcz`); zhoda 28/28 pri
  testovacej sade prác (predtým 2/28). Komentár o „login ako ID“ odstránený.

### Rozhodnutia (kde zadanie mlčí)
- Exit kód sa pri zlyhaní misie, predčasnom ukončení a konci vstupu nekontroluje.
- Varovania kompilátora sa netestujú.
- Slovo „Help“ / „Pomoc“ sa v nápovede hľadá bez ohľadu na veľkosť písmen a diakritiku, prijímajú sa aj
  `napoveda`, `usage` a `pouzitie`.
- Spustenie bez argumentov je chyba (nenulový kód).
- Neplatná odpoveď „maybe“ a prázdny riadok majú samostatné scenáre s nízkou váhou.

### Overenie
- Referenčné riešenie: 16/20 (zvyšné body sú manuálna skupina), jediný červený scenár `args-no-arguments`.
- 28 študentských prác: regexy kalibrované podľa reálnych výstupov; plugin overený na zhodnom a nedeterministickom
  programe.
