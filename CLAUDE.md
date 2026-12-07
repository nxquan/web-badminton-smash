# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

"Smash Calculator", a Vietnamese-language web app for a badminton group. It records play sessions and splits their costs (court, shuttlecocks, iced tea, meals, custom types) among players, and tracks who has settled up. A separate **Room Expenses** module splits shared rent and utility costs between two roommates ("Quân AP" and "Trí Trần").

All UI text, toasts, and most code comments are in Vietnamese. Keep new user-facing strings in Vietnamese.

## Commands

```bash
npm run dev            # backend (nodemon server.js) + frontend (vite --host --open) together
npm run dev:server     # Express API only, port 3002 by default
npm run dev:frontend   # Vite dev server only
npm run build          # build the frontend into dist/
npm start              # production: Express serves the API and dist/
npm run migrate:players  # one-off: turn name strings in sessions into player docs/ids
```

There is no test suite, linter, or formatter configured. To verify a change, run `npm run build` and test it manually in the browser.

## Environment

`.env` (gitignored) needs `MONGODB_URI` and optionally `PORT` (default 3002). The frontend can override the dev API base with `VITE_API_BASE_URL`.

## Architecture

**Stack:** React 18 + Vite 4 (plain JSX, no TypeScript, no router, no state library), Express 5, MongoDB native driver (database `badminton`). Libraries: `lucide-react` for icons, `react-toastify` for notifications, `recharts` for stats charts, `html2canvas` for exporting bill images.

### Backend: `server.js` (single file)
- Connects to MongoDB in the background with exponential-backoff retry. Until it is connected, every `/api` request returns **503** (the cluster may be paused). If the connection drops, it reconnects automatically.
- On connect, `cleanupDuplicateSessions()` removes duplicate sessions with the same `id` and creates unique partial indexes on `id` for `sessions` and `room_expenses`.
- Collections and routes:
  - `sessions`: `GET/POST /api/sessions`, `PUT/DELETE /api/sessions/:id`. `POST /api/sessions/bulk` is **disabled** and returns 403.
  - `players`: `GET/POST /api/players`, `POST /api/players/bulk`, `PUT/DELETE /api/players/:id`
  - `expense_types`: `GET /api/expense-types`, `POST .../bulk`, `PUT/DELETE .../:value`
  - `combos`: `GET /api/combos`, `POST .../bulk`, `PUT/DELETE .../:label`
  - `settings`: `GET/PUT /api/settings` (for example `defaultPayer`)
  - `room_expenses`: `GET/POST /api/room-expenses`, `PUT/DELETE .../:id`
- Serves `dist/` statically, with an SPA fallback (`/{*path}`).
- Records are addressed by the app-level `id` field (a UUID string), not by Mongo's `_id`. `_id` is removed before responses are sent.

### Player identity (important)
Sessions in the DB store `entry.payer` and `entry.people` as **player ids**, where a player id is the player doc's `_id` as a string. The server handles the conversion both ways:
- **On write** (POST/PUT session): accepts names, ids, or `{id, name}` objects and resolves each one to an id.
- **On read** (GET sessions): expands values into `payer: {id, name}`, `payerId`, `payerName`, `people: [{id, name}]`, and `peopleNames`.

On the client, players can show up as strings or as objects. Use the helpers in `src/constants.js` (`createPlayerResolver`, `sortPlayerNames`, `getSessionPeople`, `normalizeStr`) rather than comparing raw values. They also guard against the legacy `'[object Object]'` corruption.

### Frontend
- `src/App.jsx` (about 1400 lines) is the root. It holds all global state (sessions, players, expenseTypes, combos, roomExpenses, appSettings, theme), loads everything on mount with `Promise.allSettled`, contains the CRUD handlers that call `src/services/mongoApi.js`, and hosts the shared modals (add/edit player, expense type, session).
- **Navigation is state-based, not URL-based.** `sidebarView.view` is one of `home | room-expenses | sessions | match-history | session | players | combo-T3 | combo-T7 | types | stats | settings`, and `App.jsx` renders the matching page from `src/pages/`. To add a page, add a view key in `App.jsx` and an entry in `src/components/Sidebar.jsx`.
- `src/pages/` holds mostly thin page wrappers. The exceptions are `HomePage.jsx` and `RoomExpensesPage.jsx`, which are large and self-contained.
- `src/components/` holds the heavy UI: `SessionForm` (create/edit entries; includes a custom date picker rendered through a portal), `SessionResult` (split table, settled toggles, bill export), `SessionHistory`, `QuickBatchForm`, `ConsolidateSessionsModal`, `Stats`.
- `src/services/mongoApi.js` is a thin fetch wrapper. It throws `Error('API <status>: <body>')` when a response is not OK.

### localStorage keys
`badminton_app_theme` (`light | dark | system`), `badminton-combos`, `badminton_room_expenses` (cache of the server data). MongoDB is the source of truth for everything else.

## Domain rules

- **Badminton entry `amount` is in thousands of VND.** For example, `240` means 240,000đ. Multiply by 1000 for display: `formatMoney(Math.round(x * 1000))`. **Room expenses are stored in full VND**, for example `3300000`. Do not mix the two units.
- **Entry shape:** `{ id, type, amount, note, payer, people[], amounts?, useDetailedAmounts?, hours? }`. By default the amount is split equally across `people`. When `useDetailedAmounts` is set and `amounts.length === people.length`, each person pays their own amount instead. `calculateTotals(entries)` in `src/constants.js` is the single place that computes splits. Change the split logic there and nowhere else.
- **Settlement:** in `SessionResult`, a person's `paid` is the sum of the entries they paid for, and `owe = share - paid`. `session.settledPlayers[]` records who has settled.
- **Expense types:** the defaults are `san`, `cau`, `tra-da`, and `com`. Users can add more, stored in the DB. A type's `value` is a slug derived from its label (`expenseTypeValueFromLabel`). `san`, `cau`, and `tra-da` are the "core badminton" types (`isCoreBadmintonType`). A `san` entry also takes `hours`.
- **Combos** are preset member lists named by weekday label (`T3` = Tuesday, `T7` = Saturday). They are used to fill in participants quickly.
- **Room expenses:** see `src/utils/roomExpenseUtils.js`. A room-expense session has `isSettled`/`settledAt`, and settled sessions cannot be edited or deleted.

## Styling

- All CSS lives in `src/index.css`, built on CSS custom properties (`--color-court-green`, `--font-family-display`, and so on). Dark mode overrides are under `[data-theme="dark"]`. Use the CSS variables rather than hardcoded colors; a recent refactor removed hardcoded colors from components.
- Many components also use inline `style={{...}}` objects. Follow the conventions of the file you are editing.
- The exported bill HTML in `SessionResult` is an inline-styled string with hardcoded colors, which html2canvas renders into an image. That part is not themed.

## Other files

- `MCP_CONTEXT.md` is an older project summary written in Vietnamese without diacritics. Parts of it are out of date (players now live in the DB, and bulk session import is disabled). Trust the code over it.
- `.github/skills/` contains third-party agent skill packs (React best practices, composition patterns, deploy-to-vercel). They are not app code.
- `dist/` is build output and is gitignored.
