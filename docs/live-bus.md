# Alicante live bus setup

Spain WanderMap keeps the scheduled feed in the Bus page as a separate section. The real-time panel reads from a small Cloudflare Worker. Deploy only after confirming ongoing third-party use of the municipal platform with the operator. A Cloudflare account and Worker deployment authorization are required.

```sh
cd realtime
npx wrangler deploy
```

Set the `bus-live-api` meta element in `index.html` to the deployed Worker origin. The Worker only accepts municipal bus stop IDs present in its embedded Alicante se mueve catalog. The catalog was derived from the municipal `/asmpois` response on 2026-11-30 by selecting `content_type: bus_stop`. No Cloudflare environment variable is required. In the dashboard, paste the complete `realtime/worker.js` into the Worker editor and deploy. It queries Alicante se mueve, validates the response and caches successful responses for 25 seconds. The client polls the selected stop after opening it and every 30 seconds while it is visible, and cancels requests when leaving.

Validate representative stops before publishing changes to the endpoint configuration. Municipal ID 1892 corresponds to operator stop 6100, Estación–Salamanca. ID 2018 corresponds to operator stop 3102, Ó. Esplá–Foglietti. The map currently forwards only stops whose WanderMap-to-municipal mapping has been checked. Update that mapping independently of the Worker catalog. The 23 terminus in the Generalitat timetable has a different coordinate from stop 3102 and remains unmapped pending confirmation. Municipal results show route and destination separately and are always filtered to the requested line when entering from a route.

The municipal response was observed returning line 04 predictions at Estación–Salamanca. No 23 prediction was confirmed during the checks. Keep the schedule available for empty or unavailable live responses.
