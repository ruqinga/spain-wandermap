"""Build the Alicante municipal stop catalog and exact urban timetable links."""

import json
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://movilidad.alicante.es/asmpois"

with urlopen(SOURCE, timeout=30) as response:
    feed = json.load(response)

stops = {
    item["id"]: [item["title"], item["lon"], item["lat"]]
    for item in feed
    if item["content_type"] == "bus_stop"
}
worker = (ROOT / "realtime/worker.js").read_text()
allowed = set(worker.split("const stopCatalog = new Set(`", 1)[1].split("`", 1)[0].split())
if set(stops) != allowed:
    raise SystemExit("Municipal station IDs differ from the deployed Worker catalog")

urban = json.loads((ROOT / "cities/alicante-bus.json").read_text())["stops"]
by_platform = {}
for stop_id, stop in stops.items():
    by_platform.setdefault(tuple(stop), []).append(stop_id)

links = {}
for stop_id, (_, *platform) in urban.items():
    candidates = by_platform.get(tuple(platform), [])
    if len(candidates) != 1:
        raise SystemExit(f"Urban stop {stop_id} has {len(candidates)} exact municipal matches")
    links[stop_id] = candidates[0]

output = ROOT / "cities/alicante-live-stops.json"
output.write_text(json.dumps({"stops": stops, "urban": links}, ensure_ascii=False,
                             sort_keys=True, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"{len(stops)} municipal stops, {len(links)} exact urban links")
