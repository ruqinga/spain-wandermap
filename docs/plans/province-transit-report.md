# Alicante province transit implementation report

Snapshot date 2026-12-01. Branch `province-transit` at `62a49a2`.

Git staging failed with `Unable to create '.git/index.lock': Permission denied`. This session has read-only access to the repository’s `.git` directory. The phase changes and this report are in the working tree, and the phase commits and report commit remain outstanding. The branch was left unpushed and unmerged.

## Phase results

| Phase | Result |
| --- | --- |
| 0 · Browser baseline | Tests open the header settings control before using themes and density. They check the current Chinese interface, use keyboard activation for the phone location control when a notice covers it, and stub the municipal live service because its production CORS rule excludes localhost. These baseline changes are test-only. |
| 1 · Shared platforms | `build-platforms.py` produces the membership table and checks the manual overrides. Search, nearby and favorites show one row per platform. Old favorites still resolve. Stop details combine member timetables, look for a municipal live ID across members and show one board link. Ordered line stops open the corresponding platform. All nine previously unlisted urban–regional pairs now merge. |
| 2 · Inventory and boundary | The feed inventory records publishers, reuse terms, dates, counts and exclusions. The simplified OSM province boundary is stored as a multipolygon with ODbL attribution. See [province-sources.md](../province-sources.md). |
| 3 · Ingestion | Official GTFS produced eight interurban packages with 102 additional lines and one TRAM package with six rider-facing lines. Province stops pass the boundary filter. The city route and timetable files, stop IDs and municipal mapping were retained. Platform generation covers 2,093 stop IDs in 1,868 platforms, with up to six IDs per platform. |
| 4 · Bus interface | The area selector defaults to Alicante city and remembers the selection. Area files load on selection or for matching nearby bounds. All-province browsing groups lines by area. Opening an off-screen line or stop adjusts the camera. The service worker pre-caches city data and caches province files when requested. |
| 5 · Documentation and checks | Updated source and rebuild instructions, README and changelog. Added browser checks for platform aliases, one-area loading, an initial page load without any province requests, province schedules, a stop without a board, camera movement and runtime caching. |

The requested 23N assertion at pole 2503 could not be implemented from the official data. The retained and newly downloaded GVA schedules both place line 23 at this platform. The closest 23N stop in the current snapshot was about 849 m away. The available AliBus stop order also lists 2503 on 23. The test verifies one search row at 2503, with urban lines and line 23. Pole 3410 tests the regional-only board and 23N service. The opposite platform at 2947 remains separate. [GVA GTFS source](https://dadesobertes.gva.es/es/dataset/tra-hyr-atmv-horaris-i-rutes), [AliBus](https://alibus.es/).

## Feed decisions

- **Included** Vectalia / UTE MIA Alicante city from the existing NAP extract, Generalitat Valenciana’s open interurban bus feed and FGV TRAM via the licensed NAP mirror. The two existing 23/23N lines remain in the city package to preserve their IDs and avoid duplicate routes in province browsing.
- **Excluded** The San Vicente urban mirror expired on 2024-12-31. The NAP interurban listing covers the same GVA series, which was ingested once. The direct FGV mirror has no published reuse licence in the catalogue. The NAP FGV distribution supplies the TRAM schedules used here.
- **No eligible urban GTFS found** Elche, Benidorm, Torrevieja, Orihuela, Elda–Petrer, Alcoi, Dénia and the additional town networks checked. Available GVA interurban services through these areas are included. The Alcoi and Elda urban board paths were identified separately from the interurban concessions.

Feed URLs, attribution and rebuild commands are in the [inventory](../province-sources.md) and [data sources](../sources.md#alicante-province-schedules).

## Pole-code matching

| Area | Stop IDs | Official pole codes | AliBus matches | Rejected observations |
| --- | ---: | ---: | ---: | --- |
| Alicante city urban | 652 | 652 | 0 | 0 |
| Alicante city package, 23 and 23N | 74 | 0 | 73 | 2 above 60 m. The reviewed override links `gva:57050239229` to pole 4065. |
| Alicante metropolitano | 371 | 0 | 325 | 120 at 61 stops. 50 had no same-line route, 43 exceeded 60 m and 27 proposed conflicting codes. 46 stops received no code from this match pass. |
| Elx Rodalia | 117 | 0 | 97 | 52 at 20 stops. 45 exceeded 60 m, 5 had no representative direction and 2 proposed conflicting codes. 20 stops received no code from this match pass. |
| La Marina Baixa | 238 | — | — | No board in the source inventory. |
| La Marina Alta | 102 | — | — | No board in the source inventory. |
| Vega Baja | 54 | — | — | No board in the source inventory. |
| Vinalopó | 142 | — | — | No board in the source inventory. |
| Alcoi interurbano | 188 | — | — | No board confirmed for these interurban concessions. |
| Otras líneas interurbanas | 85 | — | — | No board in the source inventory. |
| TRAM d’Alacant | 70 | — | — | No Vectalia board. |

A stop can have a rejected candidate in one direction and a valid candidate in another. The build logs each rejection with its stop, line, destination and reason. Four GVA stop IDs appear in both Alicante and Elx Rodalia board networks with separate pole codes. The build retains one platform per shared official stop ID and uses the Alicante code in the app. No platform is formed using distance alone. [Rebuild the rejection log](../sources.md#alicante-province-schedules).

### Board samples for a phone check

These are visitor links derived from the AliBus paths. Their responses were not checked by automation.

| Area | Example |
| --- | --- |
| Alicante city | [Ó. Esplá–Foglietti, 3102](https://qr.vectalia.es/Alicante/consulta.aspx?p=3102) |
| Alicante city package, regional only | [Av. Rambla, 34, 3410](https://qr.vectalia.es/Alicante/consulta.aspx?p=3410) |
| Alicante metropolitano | [C. Hogar Provincial, 6, 3453](https://qr.vectalia.es/Alicante/consulta.aspx?p=3453) |
| Elx Rodalia | [C. Almoeixa, 10, 1087](https://qr.vectalia.es/cv211/consulta.aspx?p=1087) |
| Alcoi urban, excluded | [Code 7001](https://qr.vectalia.es/alcoi/consulta.aspx?p=7001) |
| Elda urban, excluded | [Code 9264](https://qr.vectalia.es/elda/consulta.aspx?p=9264) |

## Remaining issues

- The GVA snapshot ends on 2026-12-15 and the FGV snapshot on 2026-12-31. The static timetable data needs rebuilding as the operators publish new service dates.
- Towns with missing or expired urban feeds and stops without a confirmed board remain as listed above. The phone checks are pending.
- On the narrow map layout, a location notice can overlap the locate button. The baseline regression test activates the button by keyboard to keep testing both permission outcomes.
- The working tree needs writable Git metadata to record the phase and report commits.

## Verification

Browser checks used Microsoft Edge through Playwright, Node 24.14.1 and Python 3.12.2. The two viewports were 1440 × 900 and 390 × 844.

```powershell
# Start the final app server in a separate terminal.
python -m http.server 8765

$env:MAP_URL='http://localhost:8765/'
$env:CHROMIUM_BIN=(Get-Item (Join-Path ${env:ProgramFiles(x86)} 'Microsoft/Edge/Application/msedge.exe')).FullName
npm.cmd test
```

The final Phase 5 run exited 0 at both viewports. It verified that the initial load requested no province files, selecting TRAM requested only `tram.json`, the Dénia stop showed scheduled times and no Vectalia link, the map moved to Dénia, and the service worker cached the TRAM files. All-province browsing showed the area groups. The browser recorded zero attempted requests to `vectalia.es` hosts.

Phases 0 through 3 passed both viewports from isolated snapshots. Each snapshot used the phase’s app and browser tests and the applicable generated files. The Phase 4 browser regression suite also passed both viewports before the new Phase 5 assertions were added.

```powershell
# Each server ran in a separate terminal.
python -m http.server 8766 --directory .cache/phase0
python -m http.server 8767 --directory .cache/phase1
python -m http.server 8768 --directory .cache/phase2
python -m http.server 8769 --directory .cache/phase3

$env:MAP_URL='http://localhost:8766/'; npm.cmd --prefix .cache/phase0 test
$env:MAP_URL='http://localhost:8767/'; npm.cmd --prefix .cache/phase1 test
$env:MAP_URL='http://localhost:8768/'; npm.cmd --prefix .cache/phase2 test
$env:MAP_URL='http://localhost:8769/'; npm.cmd --prefix .cache/phase3 test
```

The audit confirmed 28 urban routes and 655 stops in the available urban download, 3 routes and 100 stops in the expired San Vicente feed, 104 interurban routes and 2,086 stop records inside the province, and 49 FGV route variants and 70 stops. Rebuilding in a clean scratch copy with the same source files reproduced all 21 generated files byte-for-byte. The platform build refused a deliberately conflicting manual pair in that scratch copy. The data checks confirmed index counts, province containment, timetable references and complete platform membership.

```sh
python scripts/audit-province.py .cache/urban.zip .cache/san-vicente.zip .cache/interurban.zip .cache/tram.zip
python scripts/province_boundary.py .cache/alicante-province.geojson
python scripts/build-bus.py --area all --data-date 2026-12-01 .cache/interurban.zip .cache/tram.zip
python scripts/build-vectalia-codes.py --province .cache 2> .cache/pole-rejections.tsv
python scripts/build-platforms.py
git diff --check
```

The plan’s recursive `grep` reported the regex quoted in the plan itself and matches in binary screenshots and locally generated bytecode. The text-only equivalent below returned no matches and exit code 1. `git diff --check` passed.

```sh
grep --binary-files=without-match --exclude=province-transit.md --exclude=province-transit-report.md --exclude-dir=__pycache__ -rnE '[A-Za-z]:[\\]|/Users/|/home/' scripts docs bus.js bus-catalog.js bus-directions.js bus-times.js sw.js
```
