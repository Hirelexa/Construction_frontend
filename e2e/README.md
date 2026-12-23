# Live end-to-end checks (no mocked API)

`live-smoke.mjs` drives the real frontend against a real local backend with **synthetic data only**.
It never mocks `/api/v1`. It refuses to run unless the backend is on `localhost`/`127.0.0.1`, so it
cannot touch a shared or production server.

```
# backend: an isolated local FastAPI with a disposable database
# frontend: npm run dev   (VITE_API_URL=http://localhost:8000)
LIVE_EMAIL=<synthetic admin> LIVE_PASSWORD=<its password> LIVE_PROJECT=<project name> \
  node e2e/live-smoke.mjs
```

It needs `playwright-core` (not a dependency of this repo): `npm i --no-save playwright-core`, and a
Chrome at `CHROME_PATH` (default: macOS Google Chrome). Output: `e2e/live-results-<role>.json`, listing for
each page whether it rendered its heading, made any failed `/api/v1` request, or threw a script error.

## RC4.3.1 scripts

`lib-live.mjs` caches login tokens and browser refresh cookies in the scratchpad (never the repository), because logins are throttled. Run with `LIVE_CREDENTIALS_FILE=<local credentials file>`: `fpna-rc431-access-ui.mjs`, `fpna-rc431-security-api.mjs`, `fpna-rc431-ownership-ui.mjs` (reassignment steps need the Administrator account), `fpna-rc431-compare-ui.mjs`, `fpna-rc431-export-ui.mjs`, `fpna-rc431-responsive-ui.mjs`. `node scripts/api-inventory.mjs <runtime openapi.json>` regenerates the API inventory.
