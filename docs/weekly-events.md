# Weekly update

Every Friday two things are refreshed: the province bus timetables, whose GVA source only covers about two weeks ahead, and the calendar's events, where new ones get a Chinese description. No API key is used: the person or agent running the update writes the Chinese text.

## Province timetables

From the repository root (Python 3.10+, `curl`), with today's date as `YYYY-MM-DD`:

```sh
mkdir -p .cache
curl -fL 'https://dadesobertes.gva.es/dataset/2f380ffd-b389-4ff4-9f7c-be92b30fbf28/resource/3c8a2e6b-5b5e-49f5-872f-5f33fcd52547/download/gtfs.zip' -o .cache/interurban.zip
curl -fL 'https://files.mobilitydatabase.org/mdb-2829/latest.zip' -o .cache/tram.zip
python scripts/build-bus.py --area all --data-date YYYY-MM-DD .cache/interurban.zip .cache/tram.zip
python scripts/build-vectalia-codes.py --province .cache 2> .cache/pole-rejections.tsv
PYTHONIOENCODING=utf-8 python scripts/build-platforms.py
```

Check that every area in `cities/province/index.json` has an `end` date at least a week away; if the GVA download fails, keep the old files and report it. When the files changed, bump `cacheName` in `sw.js` and update the snapshot row (date, service dates, SHA-256) in `docs/sources.md`. The TRAM archive ends on 2026-12-31; if `latest.zip` still ends then, say so in the report, because FGV's own copy on NAP needs a login.

## Events

1. `node scripts/build-events.mjs` (behind an HTTPS proxy, run it with `NODE_USE_ENV_PROXY=1`, as Node's fetch ignores `HTTPS_PROXY` otherwise) fetches the three agendas and rewrites `cities/alicante-events.json`. It prints how many events have no Chinese yet and writes them, with their Spanish text, to `.cache/events-pending.json`.
2. For each pending event write a Chinese title and a one- or two-sentence summary, using only what the Spanish text says (no invented prices, times or opening days). Keep proper names of people, bands and venues in their original spelling. Save them as `.cache/zh-YYYY-MM-DD.json`, an object keyed by the event `url`:

   ```json
   {"https://…": {"title": "圣尼古拉斯集市", "summary": "12 月 3 日至 13 日在港口广场举办……"}}
   ```

3. `node scripts/add-chinese.mjs .cache/zh-YYYY-MM-DD.json` merges them; it should report `0 still without`.
4. `npm test` (needs `python -m http.server 8765` running), then commit `cities/alicante-events.json` with the message `Update events YYYY-MM-DD` and push to `main`.

If a listing is clearly not for visitors (a course for enrolled students, staff training), add a pattern to `notForVisitors` in `scripts/build-events.mjs` instead of translating it. If every source fails, the script stops and leaves the file as it was; report that instead of committing.
