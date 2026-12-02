# Map settings and Bus UI implementation report

All six phases were applied in order on `province-transit`. Git denied creation of `.git/index.lock` when staging the phases. The changes remain in the working tree. No branch was pushed or merged, and `docs/logos/` was left untouched.

## Changes by phase

1. Moved area, category and density controls to a top-right map panel. It opens by default, remembers its state locally and is included in landmark collision checks. Alicante city remains the startup camera. The province index and landmark list load at startup, while introductions, photos and other transit areas load as needed. Removed the masthead Map button.
2. Added the distance and normalized-name rule to the platform builder and regenerated the platform and nearby-landmark data. Stop search accepts raw and cleaned names. The Hospital pair resolves to one result with both poles, both board links and schedules in both directions. Existing favorites resolve through member IDs.
3. Replaced directional tags with line number and destination, including the Alicante and Mutxamel names for 23/23N.
4. Restyled the Bus page with map cards, segmented controls, SVG stars, a search field and a source footer. Moved favorites into a card above the browsing controls and added an expansion control for lists over four items.
5. Added clickable platform circles at zoom 15, with line chips and a schedule action in the popup. The map action adds a persistent bus pin. Landmark transit rows offer both the stop page and a map shortcut.
6. Updated the README, changelog, transit source notes, browser checks and review screenshots. Updated the service worker cache version to pick up the rebuilt platform data.

## Phase C findings

The province data had no Shopping entry. Added Mercat de Sant Mateu in Alcoi, using the existing market artwork. Browser coverage verifies that the province overview shows Shopping and Food places, maps History to Art and maps Nature to Leisure. The Altea check exercises the photo credits, the Google Maps place link and both actions on a nearby stop. [Official visitor information](https://www.comunitatvalenciana.com/es/alacant-alicante/alcoi-alcoy/donde-ir-de-compras/mercado-de-san-mateo-de-alcoy) · [OSM reference](https://www.openstreetmap.org/way/957733886)

## Platform build

| Area | Successful new unions |
| --- | ---: |
| Alicante city | 177 |
| Alicante metro | 27 |
| Elx Rodalia | 6 |
| Marina Baixa | 18 |
| Marina Alta | 14 |
| Vega Baja | 9 |
| Vinalopó | 8 |
| Alcoi interurban | 19 |
| Other GVA | 3 |
| TRAM | 0 |
| **Total** | **281** |

The build logged 50 same-name pairs beyond 80 m. The longest was Madrid 37 in Vinalopó, about 24.6 km apart, followed by city examples such as Albufereta–El Greco at 392 and 420 m and Plaza La Coruña at 276 m. The Luceros–El Sabio poles 2503 and 2947 were about 23 m apart and share a name, but the prior reviewed check separates their regional services. An explicit exclusion preserves that decision. The full list is in [the platform build log](../../test-results/platform-build.log), reproducible with `python scripts/build-platforms.py`.

## Review screenshots

The screenshot script produces each state at 1280 × 800 and 390 × 844.

| State | Desktop | Mobile | What to check |
| --- | --- | --- | --- |
| City map | [Desktop](../../test-results/after-desktop-map.png) | [Mobile](../../test-results/after-mobile-map.png) | Open settings, city camera, landmark labels and map controls. |
| Collapsed settings | [Desktop](../../test-results/after-desktop-map-collapsed.png) | [Mobile](../../test-results/after-mobile-map-collapsed.png) | Reopen button in the top-right corner. |
| Province map | [Desktop](../../test-results/after-desktop-province.png) | [Mobile](../../test-results/after-mobile-province.png) | Whole-province camera and lightweight landmark dots. |
| Bus lines | [Desktop](../../test-results/after-desktop-bus.png) | [Mobile](../../test-results/after-mobile-bus.png) | Pinned favorites card, three tabs and route badges. |
| Stop search | [Desktop](../../test-results/after-desktop-stops.png) | [Mobile](../../test-results/after-mobile-stops.png) | A single clean Av. Hospital search result. |
| Stop detail | [Desktop](../../test-results/after-desktop-stop.png) | [Mobile](../../test-results/after-mobile-stop.png) | Both pole codes, destination-led groups and the map action. |
| Stop on map | [Desktop](../../test-results/after-desktop-stopmap.png) | [Mobile](../../test-results/after-mobile-stopmap.png) | Highlighted Hospital pin, nearby stop circles, popup and clear control. |

## Verification

- Started the local server with `python -m http.server 8765`. Both browser commands used the installed Microsoft Edge through `CHROMIUM_BIN`.
- `npm.cmd test` passed at 1440 × 900 and 390 × 844. The Windows command shim runs the same test as `npm test` and avoids the local PowerShell script policy. The suite also checked the 320 × 568 layout, the two Hospital poles and their old favorite alias, clickable map stops, the pin below zoom 15, TRAM loading and the Altea card. It observed zero Vectalia host requests.
- `node tests/screens.mjs after` produced all 14 screenshots above. I inspected the map panel, Bus layout, merged-stop detail and highlighted pin on desktop and mobile. The screenshot script uses a fixed clock and a stubbed live-arrivals response so schedules are reproducible locally.
- Rebuilt the platform data, province landmark modules and guide twice. Their file hashes matched.
- The earlier absolute-path grep over `scripts docs bus.js bus-directions.js app.js trip.js sw.js` found only the pattern quoted in the earlier transit plan and report, and an escaped HTTPS regex in the place builder. `git diff --check` passed.

## Reviewer questions

- Should any of the same-name pairs beyond 80 m receive a reviewed exception, especially the near-threshold Gran Vía–Benisaudet or Estación–Aguilera pairs?
- Is there a suitably licensed photo for Mercat de Sant Mateu?
