# MISSION CONTROL – automatické testy pre `tui-grade`

Testovacie scenáre pre semestrálne zadanie 1 predmetu ZAPR (PEVŠ, 2026) – *MISSION CONTROL, simulátor vesmírnej
výpravy*. Znenie zadania je v [`ASSIGNMENT.md`](ASSIGNMENT.md). Scenáre spúšťa nástroj
[`tui-grade`](https://github.com/tuplle/tui-grade), ktorý skompiluje odovzdanú prácu, spustí ju s rôznymi argumentmi
a vstupom a pridelí body podľa [`assignment.yaml`](assignment.yaml).

Celkovo je **112 scenárov** v 5 automaticky hodnotených skupinách (šiesta skupina, kvalita kódu, je manuálna).

## Obsah repozitára

| Cesta                    | Čo obsahuje                                                                                                            |
|--------------------------|------------------------------------------------------------------------------------------------------------------------|
| `assignment.yaml`        | Konfigurácia: preklad (`gcc -std=c17 -Wall -Wextra`), `student_id`, skupiny a body (spolu 20), limity, zoznam pluginov |
| `scenarios/*.yaml`       | Scenáre, jeden súbor na skupinu bodov                                                                                  |
| `plugins/same-output.js` | Vlastný plugin: check `same_output` (rovnaký výstup dvoch spustení)                                                    |
| `package.json`           | Závislosť `tui-grade` (potrebuje ju plugin)                                                                            |
| `fixtures/`, `template/` | Prázdne – scenáre nepotrebujú žiadne vstupné súbory ani šablónu                                                        |

## Požiadavky a príprava

- Node.js 26 alebo novší, `gcc` (zadanie sa prekladá ako `gcc -std=c17 -Wall -Wextra`).
- Jednorazovo `npm install` (nainštaluje `tui-grade` do `node_modules/`, ten je v `.gitignore`).
- Nástroj spúšťajte lokálnou verziou: `npx tui-grade …` (alebo `npm run check`).
- Používa sa `tui-grade` **1.1.0** (`"tui-grade": "^1.1.0"` v `package.json`, balík z npm).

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

# Ručné body za kvalitu (skupina quality, 4 body)
npx tui-grade run . ../submissions --out /tmp/vysl --manual manual.yaml
#   manual.yaml:   priezvisko_meno: { quality: 3.5 }

# Webové rozhranie
npx tui-grade
```

Výsledky (`report.md`, `results.json`, `summary.csv`, logy a obrazovky relácií) patria **mimo repozitára**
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
| `build`       |    2 | `build.yaml`       |        2 | aspoň 5 vlastných funkcií v `src/main.c`, program sa dá spustiť                                          |
| `args`        |    3 | `args.yaml`        |       58 | `--help`, ľubovoľné poradie, chýbajúce / neplatné / duplicitné / neznáme argumenty, hranice rozsahov     |
| `simulation`  |    5 | `simulation.yaml`  |       21 | denná spotreba, zostatky po dňoch, slnečná búrka (zadaná aj náhodná), nedostatok jedla/kyslíka           |
| `interactive` |    3 | `interactive.yaml` |       21 | otázka `[y/n]`, `y/Y/n/N`, neplatná odpoveď, koniec vstupu, `--non-interactive`, terminálová relácia     |
| `statistics`  |    3 | `statistics.yaml`  |       10 | výsledný stav, dokončené dni, percentá na 2 desatinné miesta, počiatočné/spotrebované/zostávajúce zásoby |
| `quality`     |    4 | –                  |        – | **manuálna** (funkcie, čitateľnosť, komunikácia chýb)                                                    |

Skupina `build` má `requires_build: false`, preto sa kontrola počtu funkcií boduje aj pri nepodarenom preklade;
ostatné skupiny pri nepodarenom preklade dostanú 0.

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
- Otázka sa rozpozná podľa značky `[y/n]` (aj `(y/n)`, `[Y/N]`); jej text je voľný. **Počet otázok** sa overuje
  regexom `(?:[y/n][\s\S]*){N}` – kladne pre N a negovane pre N+1 (= presne N).
- Chybné volanie musí skončiť **nenulovým kódom**, niečo vypísať (stdout alebo stderr) a **nespustiť simuláciu** –
  to sa pozná podľa chýbajúceho záverečného percenta `NN.NN %`.
- `--help` stačí, ak obsahuje `help`, `pomoc`, `nápoveda`, `usage` alebo `použitie` (akékoľvek písmená, aj
  bez diakritiky, na stdout alebo stderr) a zmieňuje všetkých 6 prepínačov.

### Slnečná búrka bez zadaného dňa

Zadanie hovorí o náhodnom dni, ale zároveň vyžaduje deterministický výstup. Scenáre preto nehádajú deň, ale
kontrolujú to, čo platí pre **každý** deň: pri 1 dni musí byť búrka v dni 1 (kyslík 8 pre 2 členov) a pri 5 dňoch
musí byť presne jeden deň s dvojnásobnou spotrebou (spotrebované 24, zostáva 76; bez búrky by to bolo 20 / 80).
Scenár `sim-deterministic` navyše spustí program dvakrát a pomocou pluginu porovná výstup.

## Plugin `same_output`

`plugins/same-output.js` pridáva check, ktorý vstavané kontroly nevedia (čítajú vždy jedno spustenie):

```yaml
steps:
  - id: first
    run: { args: [ --crew, '2', --days, '5', --food, '10', --oxygen, '100', --solar-storm ] }
  - id: second
    run: { args: [ --crew, '2', --days, '5', --food, '10', --oxygen, '100', --solar-storm ] }
expect:
  - same_output: { runs: [ first, second ] }
```

Prejde, ak majú všetky uvedené spustenia rovnaký stdout, stderr aj exit kód (CRLF sa normalizuje). Pri rozdiele
uvedie prvý rozdielny riadok. Zoznam všetkých checkov vrátane tohto vypíše `npx tui-grade describe .`.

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
| Upozornenie pri neplatnej odpovedi                             | Overuje sa len, že sa otázka zopakuje a deň sa nepreskočí; samotný text upozornenia je v manuálnej skupine.                                        |
| Informácia o slnečnej búrke v dennom reporte                   | Kontroluje sa s nízkou váhou 0.5 (`ano`/`yes`/`true`/`nastala`…).                                                                                  |
| Zlyhanie: „uvedie chýbajúci zdroj“                             | Vyžaduje sa, aby správa pri nedostatku spomínala príslušný zdroj (jedlo/kyslík, aj `hladovanie`). Všeobecné „nedostatok zásob“ nestačí.            |

## Overenie scenárov

Scenáre boli overené:

- **Referenčné riešenie** (`../pevs-zapr-2026-zadanie1-solution`): 16/20 – to sú všetky automatické body, zvyšné 4
  sú manuálna skupina. Jediný červený scenár je `args-no-arguments` (riešenie bez argumentov vypíše nápovedu a vráti 0).
- **28 skutočných prác** (`../submissions`): regexy boli kalibrované podľa reálnych výstupov (SK/EN, rôzne
  formáty, tabuľky, jednoriadkové reporty). Padá to, čo skutočne porušuje zadanie (napr. chýba označenie dňa
  `N/M`, neuvedený chýbajúci zdroj, neprijaté neplatné hodnoty, zlyhanie na `--help`), a nie kvôli formátu.
- **Plugin** na zhodnom aj nedeterministickom programe a na neznámom `id` spustenia.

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
