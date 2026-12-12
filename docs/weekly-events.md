# Weekly event update

Every Friday the calendar's events are refreshed and new ones get a Chinese description. No API key is used: the person or agent running the update writes the Chinese text.

1. `node scripts/build-events.mjs` fetches the three agendas and rewrites `cities/alicante-events.json`. It prints how many events have no Chinese yet and writes them, with their Spanish text, to `.cache/events-pending.json`.
2. For each pending event write a Chinese title and a one- or two-sentence summary, using only what the Spanish text says (no invented prices, times or opening days). Keep proper names of people, bands and venues in their original spelling. Save them as `.cache/zh-YYYY-MM-DD.json`, an object keyed by the event `url`:

   ```json
   {"https://…": {"title": "圣尼古拉斯集市", "summary": "12 月 3 日至 13 日在港口广场举办……"}}
   ```

3. `node scripts/add-chinese.mjs .cache/zh-YYYY-MM-DD.json` merges them; it should report `0 still without`.
4. `npm test` (needs `python -m http.server 8765` running), then commit `cities/alicante-events.json` with the message `Update events YYYY-MM-DD` and push to `main`.

If a listing is clearly not for visitors (a course for enrolled students, staff training), add a pattern to `notForVisitors` in `scripts/build-events.mjs` instead of translating it. If every source fails, the script stops and leaves the file as it was; report that instead of committing.
