# Healthcare Dashboard

Patient management dashboard: React + TypeScript (Vite), FastAPI, PostgreSQL.

## Run with Docker

```bash
cp .env.example .env   # optional; defaults work without it
docker compose up --build
```

- App: http://localhost:3000
- API docs: http://localhost:8000/docs
- Health check: http://localhost:8000/health

On first start the backend creates the schema and seeds 22 fictional patients with notes. A `seed_history` marker row is claimed atomically in the same transaction as the seed, so the demo data is inserted exactly once, even with concurrent starts, and never comes back after you delete patients. Reset everything with `docker compose down -v`.

## Docker development with hot reload

Use the development Compose override to run both the Vite frontend and FastAPI backend in watch mode:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```

The app remains at http://localhost:3000 and the API at http://localhost:8000. Source changes under `frontend/src`, `backend/app`, or `backend/migrations` reload automatically. The default `docker compose up --build` remains the production-style nginx frontend stack.

## Run without Docker (hot reload)

```bash
docker compose up db -d                       # Postgres on :5432
cd backend && python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload                 # :8000
cd ../frontend && npm install && npm run dev  # :5173, proxies /api to :8000
```

## Architecture and decisions

| Area | Choice | Why |
| --- | --- | --- |
| Server state | TanStack Query | Caching, request dedupe, `keepPreviousData` keeps the list stable while searching. No global store needed. |
| Forms | react-hook-form + zod | Client-side validation; server 422 errors map back onto the matching fields. |
| Routing | React Router, lazy-loaded routes | Code splitting per page. |
| Styling | Plain CSS with variables | No dependency, responsive grid layout, easy to restyle. |
| Backend | FastAPI, SQLAlchemy 2, Pydantic v2 | Typed request/response models, automatic OpenAPI docs. |
| Schema and seed | Alembic migrations run on startup + one-time seed guarded by a `seed_history` marker | Versioned schema, simple to recreate. A test fails if a model changes without a migration. |
| Summary | Template by default, optional LLM | `GET /patients/{id}/summary` builds a deterministic narrative. With `ANTHROPIC_API_KEY` set it asks Claude for a short chart summary restricted to the recorded facts, and silently falls back to the template on any error. The response reports `method` (`llm` or `template`). |

Lists are paginated, filtered and sorted in SQL (`page`, `page_size`, `q`, `status`, `blood_type`, `age_min`, `age_max`, `condition`, `sort_by`, `order`), so 100+ patients stay fast. Search input is debounced 300 ms. The table is virtualized (`@tanstack/react-virtual`) and rows are memoized, so a 100-row page mounts only the rows in view.

### Optional AI summaries

Set `ANTHROPIC_API_KEY` in `.env` to enable them. This sends the patient's name, age, conditions, allergies and notes to an external API, so leave it unset for anything beyond synthetic data. The prompt tells the model to use only the supplied facts and not to diagnose or recommend treatment; the UI labels AI-written summaries.

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/health` | `{"status": "ok"}` |
| GET | `/patients` | Query: `page`, `page_size` (max 100), `q` (name/email), `status`, `blood_type`, `age_min`, `age_max`, `condition`, `sort_by` (name, age, last_visit, status), `order` |
| GET | `/patients/stats` | Counts by status |
| GET / PUT / DELETE | `/patients/{id}` | 404 if missing, 422 on invalid body |
| POST | `/patients` | 201 on success |
| GET / POST | `/patients/{id}/notes` | POST takes `content` and optional `created_at` |
| DELETE | `/patients/{id}/notes/{note_id}` | 204 |
| GET | `/patients/{id}/summary` | Human-readable summary |

## Testing and CI

| Layer | Tool | What it covers |
| --- | --- | --- |
| API integration | pytest against real PostgreSQL | CRUD, pagination, search, sorting, 422 validation, 404s, notes, summary, cascade delete, seed runs once |
| Frontend unit | Vitest | API client: server validation errors mapped to fields, network failures, 204 handling, query params |
| Migrations | pytest + Alembic | Models and migrations must produce the same schema |
| Browser | Playwright (`e2e/`) | Dashboard, 404, search, status and advanced filters, sort, theme persistence, virtualized list, form validation, create/edit/delete patient, notes and summary, phone-size layout |
| Static checks | ESLint, `tsc --noEmit` | Run in CI and in `npm run build` |
| End to end | `scripts/smoke.py` | Through the nginx proxy: SPA routes, then create, note, summary, validation error, delete |

```bash
# backend tests need a disposable Postgres
docker compose up db -d
cd backend && pip install -r requirements-dev.txt
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/healthcare python -m pytest -q

cd ../frontend && npm ci && npm run lint && npm test

docker compose up --build -d --wait && python3 scripts/smoke.py   # full stack
cd e2e && npm ci && npx playwright install chromium && npm test   # browser tests against :3000
```

Tests create uniquely named patients and clean up after themselves. Point `DATABASE_URL` at a throwaway database, not data you care about.

GitHub Actions (`.github/workflows/ci.yml`) runs on every push and pull request, and can also be started manually. It runs backend tests (Postgres service container), frontend lint, tests and build, production Docker smoke and Playwright tests, and a development Docker stack check including the frontend-to-backend proxy. Playwright reports are uploaded if browser tests fail.

## Extras included

Alembic migrations, request logging middleware, sorting and filtering query params, list virtualization and memoization, route-level code splitting, status chart on the dashboard, optional LLM summaries, frontend and backend Docker hot reload in development mode, tests and CI.

## Limitations

Synthetic data only, not for real clinical use. There is no authentication, role-based access, audit log or encryption, which a real deployment would need. Migrations run automatically at startup, which suits a single instance; with several replicas, run them as a separate release step. AI summaries send chart data to a third party and should not be enabled for real patient data without the appropriate agreements. Playwright covers Chromium only.

## Lint and format

`cd frontend && npm run lint && npm run format`
