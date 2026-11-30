# Alicante live bus setup

Spain WanderMap keeps the scheduled feed in the Bus page as a separate section. The real-time panel reads from a small Cloudflare Worker. Deploy only after confirming ongoing third-party use of the municipal platform with the operator. A Cloudflare account and Worker deployment authorization are required.

```sh
cd realtime
npx wrangler deploy
```

Set the `bus-live-api` meta element in `index.html` to the deployed Worker origin. The Worker only accepts municipal bus stop IDs present in its embedded Alicante se mueve catalog. The catalog was derived from the municipal `/asmpois` response on 2026-11-30 by selecting `content_type: bus_stop`. No Cloudflare environment variable is required. In the dashboard, paste the complete `realtime/worker.js` into the Worker editor and deploy. It queries Alicante se mueve, validates the response and caches successful responses for 25 seconds. The client polls the selected stop after opening it and every 30 seconds while it is visible, and cancels requests when leaving.

Run `python scripts/build-bus-live.py` to refresh the public catalog. It verifies that the 698 municipal IDs match the Worker and links the 652 urban timetable platforms by exact title, longitude and latitude. The remaining municipal stops are searchable by name and municipal ID and can show live predictions when the city provides them. They display a separate message when no timetable is linked.

Regional timetable stops inherit live predictions only through an existing verified shared-platform association. Stops outside the municipal catalog, including regional-only platforms, retain their scheduled service information.
