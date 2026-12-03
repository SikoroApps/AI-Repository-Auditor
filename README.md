# AI Repository Auditor

Gemini-powered repository auditor for SikoroApps repositories. It can list repositories, inspect files, run a Gemini audit, and (with explicit approval) commit file changes through a server-side GitHub token.

## What this app does

- **GitHub connection (server-side):** Lists repos and reads/writes files via GitHub REST API using `GITHUB_TOKEN`. Public repos can be read without a token; private repos and writes require a token.
- **Repository selection:** Owner/org input defaults to `SikoroApps`; user selects a repo and branch/tree is loaded.
- **Gemini audit:** Selected files are sent to the server, which calls Gemini (`@google/genai`) and returns structured issues/proposed changes.
- **Approved fixes:** User reviews file content and explicitly clicks **Commit file to GitHub**. The server uses GitHub Contents API (`PUT /repos/{owner}/{repo}/contents/{path}`).
- **Supabase:** Optional env vars are preserved/readiness-reported; no Supabase data is removed. Add Supabase integration where your deployment requires it.

## Important: Google AI Studio access

Google AI Studio / Gemini does **not** automatically get GitHub write access just because a repo is public. This app uses a supported integration pattern:

1. **Gemini API key** for model calls (`GEMINI_API_KEY`).
2. **GitHub token** for repo read/write (`GITHUB_TOKEN`), used only on the server.
3. The browser never receives GitHub/Gemini secrets.

## Required GitHub permissions (owner must enable)

Use a **fine-grained Personal Access Token** (preferred) or GitHub App installation token with least privilege:

| Capability | Permission |
|---|---|
| List/read public repos | No token needed for public repos; token recommended for rate limits/private repos |
| Read repository contents | `Contents: Read`, `Metadata: Read` |
| Commit/apply fixes | `Contents: Read and Write` |
| Open PR workflows (if added later) | `Pull requests: Read and Write` |
| Update workflow files (only if intended) | `Workflows: Read and Write` |

Do **not** grant admin/delete permissions. Repository visibility is managed by the owner in GitHub Settings.

## Environment variables

Copy `.env.example` to `.env` for local dev (never commit `.env`):

```bash
GEMINI_API_KEY=         # Required for /api/audit
GEMINI_MODEL=gemini-2.5-flash
GITHUB_TOKEN=           # Required for private repos and file writes
GITHUB_DEFAULT_OWNER=SikoroApps
SUPABASE_URL=           # Optional
SUPABASE_ANON_KEY=      # Optional
PORT=3000
NODE_ENV=development
```

## Local development

```bash
npm install
npm run dev
```

- Dev server: `http://localhost:3000` (Express + Vite middleware can be added; current default runs API/server and serves built `dist` when present).
- Build frontend: `npm run build`
- Start production: `npm start`

## Build / checks

```bash
npm run lint   # TypeScript noEmit
npm run test   # Node/tsx tests
npm run build  # Vite production build
```

## Render deployment

This repo includes `render.yaml` for a Node web service.

- **Build command:** `npm ci --include=dev && npm run build` (installs locked build tools such as Vite even when `NODE_ENV=production`)
- **Start command:** `npm start` (`tsx` is a production dependency for the TypeScript server)
- **Port:** app listens on `process.env.PORT` and binds `0.0.0.0`.
- Set env vars in Render dashboard: `GEMINI_API_KEY`, `GEMINI_MODEL`, `GITHUB_TOKEN` (as secret), optional Supabase vars.

## API endpoints

- `GET /api/health` - health + config readiness (no secrets)
- `GET /api/config` - public config/readiness
- `GET /api/github/repos?owner=SikoroApps`
- `GET /api/github/tree?owner=...&repo=...&ref=...`
- `GET /api/github/file?owner=...&repo=...&path=...&ref=...`
- `POST /api/audit` - `{ owner, repo, ref?, paths[], goal? }`
- `POST /api/github/apply` - `{ owner, repo, path, content, message, branch?, sha? }`

## Security notes

- Never hardcode API keys/tokens.
- Keep `GITHUB_TOKEN` server-side only; do not expose it in client JS.
- Review Gemini-proposed replacements before applying.
- Prefer PR-based changes for production repos (can be added as a next enhancement).
