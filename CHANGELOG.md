# Changelog

Všetky významné zmeny testovacích scenárov sa zapisujú sem. Formát vychádza z
[Keep a Changelog](https://keepachangelog.com/sk/1.1.0/).

## [Unreleased] – 2026-12-08

### Zmenené
- Upgrade `tui-grade` z 1.0.1 na **1.1.0** (`"tui-grade": "^1.1.0"` z npm).
- Po upgrade je výsledok nezmenený: 112 scenárov je platných, referenčné riešenie má 16/20 (jediný červený scenár
  je `args-no-arguments`), body 28 prác sa nezmenili.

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
