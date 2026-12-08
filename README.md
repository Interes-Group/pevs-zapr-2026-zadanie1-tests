# MISSION CONTROL – automatické testy pre `tui-grade`

Testovacie scenáre pre semestrálne zadanie 1 predmetu ZAPR (PEVŠ, 2026) – *MISSION CONTROL, simulátor vesmírnej
výpravy*. Znenie zadania je v [`ASSIGNMENT.md`](ASSIGNMENT.md). Scenáre spúšťa nástroj
[`tui-grade`](https://github.com/tuplle/tui-grade), ktorý skompiluje odovzdanú prácu, spustí ju s rôznymi argumentmi
a vstupom a pridelí body podľa [`assignment.yaml`](assignment.yaml).

Celkovo je **125 scenárov** v 6 skupinách; všetkých 20 bodov sa hodnotí automaticky. K reportu sa navyše pripája
statická analýza zdrojového kódu (gcc, cppcheck, lizard), ktorá body neovplyvňuje.

## Obsah repozitára

| Cesta                    | Čo obsahuje                                                                                                            |
|--------------------------|------------------------------------------------------------------------------------------------------------------------|
| `assignment.yaml`        | Konfigurácia: preklad (`gcc -std=c17 -Wall -Wextra`), `student_id`, skupiny a body (spolu 20), limity, zoznam pluginov |
| `scenarios/*.yaml`       | Scenáre, jeden súbor na skupinu bodov                                                                                  |
| `plugins/same-output.js` | Vlastný plugin: check `same_output` (rovnaký výstup dvoch spustení) a krok `pause`                                      |
| `plugins/code-analysis.js` | Vlastný plugin: statická analýza (gcc -fanalyzer, cppcheck, lizard) pripojená k reportu                              |
| `package.json`           | Závislosť `tui-grade` (potrebuje ju plugin)                                                                            |
| `fixtures/`, `template/` | Prázdne – scenáre nepotrebujú žiadne vstupné súbory ani šablónu                                                        |

## Požiadavky a príprava

- Node.js 26 alebo novší, `gcc` (zadanie sa prekladá ako `gcc -std=c17 -Wall -Wextra`).
- Jednorazovo `npm install` (nainštaluje `tui-grade` do `node_modules/`, ten je v `.gitignore`).
- Nástroj spúšťajte lokálnou verziou: `npx tui-grade …` (alebo `npm run check`).
- Používa sa `tui-grade` **1.1.0** (`"tui-grade": "^1.1.0"` v `package.json`, balík z npm).
- Nepovinné nástroje statickej analýzy: `cppcheck` (`sudo dnf install cppcheck`) a `lizard` (`pipx install lizard` alebo
  `pip install --user lizard`). Bez nich funguje len `gcc -fanalyzer` a report uvedie „nenainštalovaný“ – body sa
  nezmenia, výsledok hodnotenia od nástrojov nezávisí.

## Použitie

```bash
# Overí YAML, scenáre aj plugin; nič nespúšťa
npx tui-grade check .
npx tui-grade check . --list          # zoznam všetkých rozbalených id scenárov

# Ohodnotí jednu prácu (priečinok s src/main.c alebo .zip) alebo celý priečinok prác
npx tui-grade run . ../pevs-zapr-2026-zadanie1-solution --out /cesta/na/vysledky
npx tui-grade run . ../submissions --out /cesta/na/vysledky

# Ladenie: iba vybrané scenáre (body sa potom delia len medzi ne)
npx tui-grade run . ../submissions --out /tmp/vysl --only args-help,int-all-yes

# Webové rozhranie
npx tui-grade
```

Výsledky (`report.md`, `results.json`, `summary.csv`, `analysis/`, logy a obrazovky relácií) patria **mimo repozitára**
(`--out`). Pre každú prácu je v `logs/` presný stdout, stderr a exit kód každého spustenia a v `screens/` finálna
obrazovka terminálových relácií – podľa nich sa dá pri reklamácii presne ukázať, prečo scenár neprešiel.

### Pomenovanie prác (`student_id`)

Priečinok alebo ZIP s prácou sa volá `meno_priezvisko` alebo `meno_stredne_priezvisko`. Vzor v `assignment.yaml`
(`^(?<name>[^_]+)(?:_(?<middlename>[^_]+))?_(?<surname>[^_]+)$`) ho rozdelí na meno a priezvisko; ID študenta je
celý názov. Otestované na 28 priečinkoch: všetky sedia.

## Body

Body skupiny sa delia medzi jej scenáre podľa `weight`; scenár získa svoj podiel vynásobený podielom splnených
kontrol (každá kontrola má váhu 1). Súčet sa zaokrúhľuje nahor (`rounding: ceil`).

| Skupina       | Body | Súbor              | Scenárov | Čo sa kontroluje                                                                                         |
|---------------|-----:|--------------------|---------:|----------------------------------------------------------------------------------------------------------|
| `build`       |    2 | `build.yaml`       |        2 | `src/main.c` existuje a obsahuje kód, program sa dá spustiť                                              |
| `args`        |    3 | `args.yaml`        |       58 | `--help`, ľubovoľné poradie, chýbajúce / neplatné / duplicitné / neznáme argumenty, hranice rozsahov     |
| `simulation`  |    5 | `simulation.yaml`  |       21 | denná spotreba, zostatky po dňoch, slnečná búrka (zadaná aj náhodná), nedostatok jedla/kyslíka           |
| `interactive` |    3 | `interactive.yaml` |       21 | otázka `y/n`, `y/Y/n/N`, neplatná odpoveď, koniec vstupu, `--non-interactive`, terminálová relácia     |
| `statistics`  |    3 | `statistics.yaml`  |       10 | výsledný stav, dokončené dni, percentá na 2 desatinné miesta, počiatočné/spotrebované/zostávajúce zásoby |
| `quality`     |    4 | `quality.yaml`     |       13 | aspoň 5 funkcií, zrozumiteľné chybové správy, nápoveda s rozsahmi, upozornenie pri neplatnej odpovedi    |

Skupina `build` má `requires_build: false`, preto sa kontrola `src/main.c` boduje aj pri nepodarenom preklade;
`args`, `simulation`, `interactive` a `statistics` pri nepodarenom preklade dostanú 0. Skupina `quality` má tiež
`requires_build: false`: kontrola počtu funkcií je statická, scenáre s chybovými správami bez binárky samy zlyhajú.

### Skupina `quality` (4 body, váhy = body)

| Scenár                           | Body | Čo sa kontroluje                                                                                          |
|----------------------------------|-----:|-----------------------------------------------------------------------------------------------------------|
| `quality-functions`              |    2 | aspoň 5 vlastných funkcií (definícií s telom, vrátane `main`)                                             |
| `quality-err-*` (10 scenárov)    |  1.5 | chybná správa hovorí, **čo je zle**: pomenúva chýbajúci / chybný argument, zlú hodnotu, neznámy argument  |
| `quality-help-details`           | 0.25 | `--help` uvádza rozsahy (100, 365, 1000000) a tvar použitia argumentov (`--crew N`)                       |
| `quality-invalid-answer-warning` | 0.25 | po neplatnej odpovedi `y/n` sa vypíše upozornenie                                                         |

Chybové scenáre `quality-err-*` (každý po 0.15 b): chýbajúci `--crew` / `--days` / `--food` / `--oxygen`, `--oxygen`
bez hodnoty, `--crew abc`, `--crew 101`, neznámy `--turbo`, `--crew` dvakrát (správa musí aj povedať, že ide o
opakovanie), `--solar-storm 4` pri 3 dňoch. Kde sa správa vypíše (stdout alebo stderr) **nezáleží** – zadanie žiada len
zrozumiteľnú správu. Rozdelenie programu na funkcie sa boduje len tu (nie aj v `build`), aby sa nepenalizovalo dvakrát.

## Ako scenáre posudzujú výstup

Zadanie dovoľuje slovenský aj anglický výstup a nepredpisuje formát („presné medzery a ozdobné oddeľovače nemusia
zodpovedať ukážke“). Scenáre preto **nelepia na formát**, ale na hodnoty:

- Všetky textové kontroly ignorujú veľkosť písmen a diakritiku (`ignore_case`, `fold_diacritics`); slová sú vo
  verzii SK aj EN (`jedl|food`, `kysl|oxyg`, `zostav|remain`, …).
- Čísla sa hľadajú **na riadku s kľúčovým slovom zdroja** (alebo do troch riadkov za samostatným riadkom
  `Jedlo:`). Zostatky po dňoch sa kontrolujú **v poradí dní**.
- Použité čísla sa vo všetkých scenároch **líšia navzájom** (spotreba ≠ zostatok ≠ počiatok), aby zhoda nebola
  náhodná. Napríklad 3 členovia, 4 dni, jedlo 40, kyslík 100 → zostatok jedla 37, 34, 31, 28.
- Stav misie (úspech / predčasne / zlyhanie) sa rozpozná podľa viacerých slovných variantov (`uspesn`, `success`,
  `predcas`, `stopped by crew`, `zlyhan`, `not enough`, `out of`, …); frázy „Dokončené dni“
  a „Success rate“ sa za stav **nepočítajú**.
- Otázka sa rozpozná podľa značky `y/n`; zátvorky sú voliteľné a veľkosť písmen nezáleží (`[y/n]`, `(y/n)`, `[Y/N]`,
  `[y/N]`, `y/n`, `y / n`), `yes/no` sa neuznáva. Text otázky je voľný. **Počet otázok** sa overuje regexom
  `(?:\b[yY]\s*/\s*[nN]\b[\s\S]*){N}` – kladne pre N a negovane pre N+1 (= presne N).
- Chybné volanie musí skončiť **nenulovým kódom**, niečo vypísať (stdout alebo stderr) a **nespustiť simuláciu** –
  to sa pozná podľa chýbajúceho záverečného percenta `NN.NN %`.
- `--help` stačí, ak obsahuje `help`, `pomoc`, `nápoveda`, `usage` alebo `použitie` (akékoľvek písmená, aj
  bez diakritiky, na stdout alebo stderr) a zmieňuje všetkých 6 prepínačov.

### Slnečná búrka bez zadaného dňa

Zadanie hovorí o náhodnom dni, ale zároveň vyžaduje deterministický výstup. Scenáre preto nehádajú deň, ale
kontrolujú to, čo platí pre **každý** deň: pri 1 dni musí byť búrka v dni 1 (kyslík 8 pre 2 členov) a pri 5 dňoch
musí byť presne jeden deň s dvojnásobnou spotrebou (spotrebované 24, zostáva 76; bez búrky by to bolo 20 / 80).
Scenár `sim-deterministic` navyše spustí program dvakrát a pomocou pluginu porovná výstup.

## Analýza kódu v reporte

Ku každému hodnoteniu sa pripojí **statická analýza** `src/main.c`. Je **len informatívna** a body neovplyvňuje.

| Nástroj          | Povinný | Čo hlási                                                                                       |
|------------------|---------|------------------------------------------------------------------------------------------------|
| `gcc -fanalyzer` | áno     | varovania (`-Wall -Wextra -Wpedantic -Wshadow -Wconversion -Wnull-dereference`) a analyzátor kompilátora |
| `cppcheck`       | nie     | chyby, varovania, štýl, výkon, prenosnosť, nepoužité funkcie (bez `staticFunction`, ktoré je v programe v jednom súbore šum) |
| `lizard`         | nie     | počet funkcií, ich dĺžku (NLOC), cyklomatickú zložitosť (CCN) a počet parametrov                |

Chýbajúci nástroj sa v reporte uvedie ako „nenainštalovaný“, nikomu sa kvôli tomu nestrhnú body. Analýza beží aj
vtedy, keď sa práca nepodarí preložiť (nepotrebuje binárku).

Výstup:

- na koniec `report.md` pribudne sekcia **Statická analýza**: tabuľka nástrojov (verzia, stav, výsledok), počty
  nálezov podľa kategórie, prvých 25 nálezov a pri `lizard` tabuľka funkcií s upozornením na funkcie s CCN > 15 alebo
  viac než 60 riadkami;
- v priečinku `analysis/` sú úplné výstupy `gcc.txt`, `cppcheck.txt`, `lizard.csv`, strojovo čitateľné `summary.json`
  a kópia sekcie `section.md`. Priečinok balí aj `<student>-results.zip`, ktorý dostane študent.

Technicky ide o plugin `plugins/code-analysis.js`: hook `onBuild` spustí nástroje, kým je práca ešte na disku, a
reportér `code-analysis` zapíše sekciu a súbory. Texty od študenta (názvy funkcií, správy kompilátora) sa v reporte
vkladajú len v blokoch kódu s plotom dlhším než akákoľvek postupnosť backtickov v obsahu; riadky sú orezané na 300
znakov a riadiace znaky odstránené. Časový limit každého nástroja je 20 s, výstup najviac 256 KiB.

**Poradie pluginov je dôležité.** Reportér musí bežať po `reporter-markdown` (dopĺňa jeho `report.md`) a pred
`reporter-zip` (zip balí obsah priečinka študenta). Preto `assignment.yaml` používa `preset: none` a vstavané pluginy
vymenúva sám, presne v poradí predvoleného presetu. Ak niektorá budúca verzia `tui-grade` pridá nový vstavaný plugin,
treba ho do zoznamu doplniť ručne (`npx tui-grade describe .` ukáže všetko, čo je dostupné).

**`tui-grade rescore` a analýza.** `rescore` prepíše `report.md` a ZIP bez spustenia vlastných reportérov, takže zo
`report.md` sekcia zmizne (v ZIP-e ostáva `analysis/` aj kópia sekcie `analysis/section.md`). Po `rescore` ju vrátite
príkazom (bezpečne sa dá spustiť aj opakovane; ZIP sa pritom nemení, obsahuje `analysis/section.md`):

```bash
for d in /cesta/na/vysledky/*/; do
  [ -f "$d/analysis/section.md" ] && ! grep -q 'code-analysis -->' "$d/report.md" && cat "$d/analysis/section.md" >> "$d/report.md"
done
```

Prečo nie SonarQube: Community Build C a C++ neanalyzuje (ofic. až platený Developer Edition; komunitný `sonar-cxx`
len importuje reporty z cppcheck), potrebuje server, databázu, token a projekt pre každého študenta a jeho výsledok sa
nedá vložiť do reportu `tui-grade`. `cppcheck` a `lizard` dávajú to isté lokálne a offline.

## Plugin `same_output`

`plugins/same-output.js` pridáva check `same_output`, ktorý vstavané kontroly nevedia (čítajú vždy jedno spustenie),
a krok `pause`:

```yaml
steps:
  - id: first
    run: { args: [ --crew, '2', --days, '5', --food, '10', --oxygen, '100', --solar-storm ] }
  - pause: { seconds: 1.1 }
  - id: second
    run: { args: [ --crew, '2', --days, '5', --food, '10', --oxygen, '100', --solar-storm ] }
expect:
  - same_output: { runs: [ first, second ] }
```

Prejde, ak majú všetky uvedené spustenia rovnaký stdout, stderr aj exit kód (CRLF sa normalizuje). Pri rozdiele
uvedie prvý rozdielny riadok. Zoznam všetkých checkov vrátane tohto vypíše `npx tui-grade describe .`.

**Prečo `pause`:** program so `srand(time(NULL))` mení náhodné čísla len raz za sekundu. Dve spustenia hneď za sebou
by vypísali to isté a nedeterministický program by prešiel. Medzi spusteniami preto treba počkať viac než sekundu
(`pause: { seconds: 1.1 }`, najviac 10 s). Bez pauzy by `sim-deterministic` a `int-deterministic` prešli aj práce so
`srand(time(NULL))`.

## Rozhodnutia a interpretácie zadania

Zadanie niektoré veci nešpecifikuje. Scenáre ich riešia takto (kvôli férovosti sú to často kontroly s nižšou váhou):

| Téma                                                           | Rozhodnutie                                                                                                                                        |
|----------------------------------------------------------------|----------------------------------------------------------------------------------------------------------------------------------------------------|
| Exit kód pri zlyhaní misie, predčasnom ukončení a konci vstupu | **Nekontroluje sa** (zadanie ho neurčuje; niektoré práce vracajú 1). Kontroluje sa len 0 pri dokončenej misii a nenulový pri chybných argumentoch. |
| Spustenie bez argumentov                                       | Chyba (nenulový kód): chýbajú povinné argumenty (`args-no-arguments`, váha 0.5). Vypísať nápovedu s kódom 0 neprejde.                              |
| Varovania kompilátora                                          | **Netestujú sa** – študentom nebolo komunikované, že majú prekladať bez varovaní.                                                                  |
| Slovo `Help` / `Pomoc`                                         | Prijímajú sa aj iné veľkosti písmen a synonymá (viď vyššie).                                                                                       |
| Odpoveď `maybe`                                                | Jedna neplatná odpoveď = jedno zopakovanie otázky (`int-invalid-word`, váha 0.4). Program čítajúci po znakoch uvidí `m`, `a`, `b`, `e`…            |
| Prázdny riadok ako odpoveď                                     | Ako iná odpoveď → otázka sa zopakuje (`int-invalid-empty-line`, váha 0.3).                                                                         |
| Odpovede `yes` / `no`, medzera pred `y`                        | Netestujú sa (zadanie ich nerieši).                                                                                                                |
| Upozornenie pri neplatnej odpovedi                             | Skupina `interactive` overuje, že sa otázka zopakuje a deň sa nepreskočí; skupina `quality` overuje, že sa vypíše upozornenie (0.25 b).         |
| Chybové správy pri argumentoch                                 | Musia pomenovať, čo je zle (argument / hodnota / slovo). Nevyžaduje sa stderr, záleží len na obsahu správy (skupina `quality`).                    |
| Nápoveda                                                       | Pre skupinu `quality` má uvádzať rozsahy hodnôt a tvar použitia argumentov; literálny príklad s číslami sa nevyžaduje.                             |
| Informácia o slnečnej búrke v dennom reporte                   | Kontroluje sa s nízkou váhou 0.5 (`ano`/`yes`/`true`/`nastala`…).                                                                                  |
| Zlyhanie: „uvedie chýbajúci zdroj“                             | Vyžaduje sa, aby správa pri nedostatku spomínala príslušný zdroj (jedlo/kyslík, aj `hladovanie`). Všeobecné „nedostatok zásob“ nestačí.            |

## Overenie scenárov

Scenáre boli overené:

- **Referenčné riešenie** (`../pevs-zapr-2026-zadanie1-solution`): 20/20 (po zaokrúhlení nahor; presne 19.97).
  Jediný červený scenár je `args-no-arguments` (riešenie bez argumentov vypíše nápovedu a vráti 0). Skupina `quality`: 4/4.
- **28 skutočných prác** (`../submissions`): regexy boli kalibrované podľa reálnych výstupov (SK/EN, rôzne
  formáty, tabuľky, jednoriadkové reporty). Padá to, čo skutočne porušuje zadanie (napr. chýba označenie dňa
  `N/M`, neuvedený chýbajúci zdroj, neprijaté neplatné hodnoty, zlyhanie na `--help`), a nie kvôli formátu.
- **Plugin `same_output`** na zhodnom aj nedeterministickom programe a na neznámom `id` spustenia.
- **Plugin `code-analysis`**: s reálnym `cppcheck` a `lizard` nad všetkými 28 prácami a referenčným riešením; bez
  nástrojov na `PATH` (výsledok a body zostali rovnaké, report uvádza „nenainštalovaný“); so zdrojmi, ktoré obsahujú
  backticky, `|`, HTML, riadiace znaky, veľmi dlhé riadky a syntaktické chyby (report zostal platný Markdown).

## Údržba a rozširovanie

- Jeden súbor na skupinu; YAML anchory (`&x` / `*x`) fungujú iba v rámci súboru.
- Nový scenár: pridajte ho do príslušného súboru a overte `npx tui-grade check .`, potom ho spustite nad
  referenčným riešením (`--only id`).
- Parametrizované scenáre používajú `matrix` – premenná `${v}` musí byť v `id`, hodnoty sú reťazce (hodnoty ako `1e1`
  treba dať do úvodzoviek).
- Regex na zostatok zdroja má tvar
  `(?:jedl|food)(?:[^\n]*|\w*[ \t:]*\n(?:[^\n]*\n){0,2}[^\n]*)(?<![\d-])N(?!\d)`; reťazenie hodnôt v poradí dní
  robí `[\s\S]*?` medzi dvoma takými výrazmi. Pri úprave dodržte pravidlo odlišných čísel v jednom scenári.
- Pri každej zmene regexov skúste scenáre spustiť aj nad referenčným riešením a niekoľkými prácami – nepresný
  regex pozná podľa toho, že padá aj práci, ktorá zadanie spĺňa.
- Samostatné skripty (`script` kroky a checky) nepoužívame: všetko, čo YAML nezvládne, patrí do pluginu v `plugins/`.
