<div align="center">

<img src="./frontend/public/icon-192.png" width="112" alt="MindMap AI logo" />

# MindMap AI

### *Turn Your Thoughts Into Clarity*

Turn scattered notes and rough ideas into **interactive mind maps** with AI. Edit the map, expand branches, save your work, and export it as an image.

<br />

[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015-000000?style=flat-square&logo=next.js)](./frontend/README.md)
[![Database](https://img.shields.io/badge/Database-Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](./backend/docs/DATABASE.md)
[![Hosting](https://img.shields.io/badge/Hosting-Vercel-000000?style=flat-square&logo=vercel)](./backend/docs/DEPLOY.md)

<br />

[🌐 Live App](https://mindmapp-ai.vercel.app) &nbsp;&bull;&nbsp;
[📖 Frontend Guide](./frontend/README.md) &nbsp;&bull;&nbsp;
[⚙️ API Reference](./backend/API.md) &nbsp;&bull;&nbsp;
[🚀 Quickstart](#quickstart)

</div>

---

## Table of Contents

- [The Pitch](#the-pitch)
- [What's Live](#whats-live)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [How It Works (Mechanism)](#how-it-works-mechanism)
- [Architecture](#architecture)
- [Backend API & AI Agents](#backend-api--ai-agents)
- [Audit Posture](#audit-posture)
- [Security Model](#security-model)
- [Quickstart](#quickstart)
- [Deployment & CI/CD](#deployment--cicd)
- [Repository Structure](#repository-structure)
- [Hackathon](#hackathon)
- [Team](#team)
- [License](#license)

---

## The Pitch

Long notes and unstructured ideas are hard to review, summarize, and share. MindMap AI turns text into a structured, editable mind map so people can move from a blank canvas to a useful first draft quickly.

The AI creates a draft; the user stays in control. Nodes remain editable, AI expansions are previewed before they are applied, and projects can be saved and exported.

## What's Live

- **Web app:** [mindmapp-ai.vercel.app](https://mindmapp-ai.vercel.app)
- **Backend health check:** [mindmap-backend-mocha.vercel.app/api/health](https://mindmap-backend-mocha.vercel.app/api/health)
- **Production services:** Frontend and backend are deployed on Vercel; Supabase provides authentication and PostgreSQL storage.

The health endpoint confirms that the backend health route responds. It does **not** by itself verify an authenticated generate, expand, or project-save flow.

## Key Features

- **Generate a mind map from text:** Turn notes, meeting minutes, or rough ideas into a structured map.
- **Choose a thinking mode:** Create summary, brainstorming, or planning maps.
- **Expand with AI:** Get 3–6 suggested subtopics for a selected node. Suggestions are a preview; Apply changes the canvas, while Regenerate and Cancel do not apply the preview.
- **Edit the canvas:** Add, remove, rename, move, and reorganize nodes and branches.
- **Save projects:** Store and reopen a user's mind maps through the backend and Supabase.
- **Export as PNG:** Download an image of the canvas from the browser.
- **Try guest access:** Supabase Anonymous Sign-In can enable guest sessions when configured by the deployment.

## Tech Stack

| Area | Technology |
|---|---|
| Frontend | Next.js 15 App Router, React 19, TypeScript |
| Styling and canvas | Tailwind CSS, React Flow (`@xyflow/react`) |
| Image export | `html-to-image` |
| Backend | Next.js Route Handlers, TypeScript |
| Authentication and database | Supabase Auth, PostgreSQL, Row Level Security (RLS) |
| AI layer | Shared `@mindmap-ai/ai-layer` package; mock and server-side LLM providers |
| Hosting | Vercel |

## How It Works (Mechanism)

1. The user enters a title, text, and optional map type in the web app.
2. The frontend sends the request to the backend API. The browser does not call the LLM directly.
3. The backend validates the request and asks the configured server-side AI provider to generate or expand the map.
4. Generated data is returned as structured nodes. The frontend renders those nodes on the interactive canvas.
5. The user reviews and edits the result. AI expansion remains a preview until the user applies it.
6. When the user saves, the backend writes the project graph to Supabase. PNG export is performed in the browser.

## Architecture

```mermaid
flowchart LR
    U[User] --> FE[Next.js frontend]
    FE -->|Auth/session| SA[Supabase Auth]
    FE -->|REST API| BE[Next.js backend]
    BE -->|Generate or expand| LLM[External AI provider]
    BE -->|Projects, nodes, rate limits| DB[(Supabase PostgreSQL)]
    FE -->|Export canvas| PNG[PNG download]
```

The frontend and backend are separate Vercel projects. The backend uses Supabase server credentials for privileged operations; browser requests use the public Supabase configuration and authenticated sessions.

## Backend API & AI Agents

The API is designed for the MindMap AI web client. All routes except `GET /api/health` require a Supabase session; guest access to AI routes depends on server configuration.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Public backend health check |
| `POST` | `/api/generate` | Generate a mind map from text; returns structured tree and flat nodes |
| `POST` | `/api/expand` | Preview suggested child nodes for a selected node |
| `GET` | `/api/projects` | List the signed-in user's projects; supports `?q=` title search |
| `POST` | `/api/projects` | Create a project and save its graph |
| `GET` | `/api/projects/[id]` | Load a project and rebuild its tree |
| `PUT` | `/api/projects/[id]` | Save project graph and editor state |
| `PATCH` | `/api/projects/[id]` | Update project details |
| `DELETE` | `/api/projects/[id]` | Delete a project and its graph |

Project endpoints return `{ "success": true, "data": ... }` or `{ "success": false, "error": ... }`. AI endpoints return `{ "ok": true, "data": ... }` or `{ "ok": false, "error": ... }`.

**AI agent integration:** This repository does not include an MCP server or a dedicated autonomous-agent gateway. AI generation is exposed through the authenticated REST API and is intended to be called by the application; API details are in [backend/API.md](./backend/API.md).

## Audit Posture

- No independent third-party security audit is documented for this project.
- Automated unit and integration tests, linting, type checks, and builds are available in the repository. Passing these checks is not equivalent to a security audit.
- GitHub Actions checks and Vercel deployment checks are separate. Review the latest Actions run before treating a release as CI-verified.
- The production health check is not an end-to-end test of authentication, AI generation, or project persistence.

## Security Model

- **Authentication and ownership:** Supabase sessions identify users. Row Level Security restricts project data to its owner.
- **Server-only secrets:** The service-role key and LLM credentials must remain in server environment variables and must never use a `NEXT_PUBLIC_` prefix.
- **AI request handling:** The backend validates inputs and calls the configured AI provider. User text is processed by that external provider; do not submit sensitive personal information.
- **Privacy-conscious logs:** Generation logs store operation metadata, not the user's source text or prompt contents.
- **Rate limiting:** AI and project-write counters are updated atomically in Supabase PostgreSQL through a server-only RPC. Concurrent AI request limits remain per serverless instance.
- **Input limits:** Text, titles, node labels, descriptions, and request bodies have configured size limits. See [backend/API.md](./backend/API.md) for API behavior.
- **Database changes:** Apply migrations in order and verify access controls before deploying schema changes. See [backend/docs/DEPLOY.md](./backend/docs/DEPLOY.md).

## Quickstart

### Prerequisites

- Node.js 22
- npm
- A Supabase project for authentication and database-backed features

### 1. Configure and run the backend

```bash
cd backend
npm install
cp .env.example .env.local
```

Fill in the required Supabase values in `backend/.env.local`. The example sets `MOCK_AI=true`, which lets you try AI flows with fixtures without an LLM API key.

```bash
npm run dev
```

The backend runs at `http://localhost:3001`; check it at `http://localhost:3001/api/health`.

### 2. Configure and run the frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env.local
```

Set the Supabase public values in `frontend/.env.local`. The local API base URL should point to `http://localhost:3001`.

```bash
npm run dev
```

The frontend runs at `http://localhost:3000`. Apply the SQL files in `backend/supabase/migrations/` in order to your development Supabase project before using database-backed project features.

For detailed setup and API contracts, see [backend/docs/BACKEND_SETUP.md](./backend/docs/BACKEND_SETUP.md), [backend/API.md](./backend/API.md), and [frontend/README.md](./frontend/README.md).

## Deployment & CI/CD

- **CI:** [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) runs checks for the AI module, backend, and frontend on pushes to `main`, pull requests to `main`, and manual dispatch.
- **CD:** Vercel Git integration deploys the frontend and backend projects. The GitHub Actions workflow runs CI; it does not deploy to Vercel.
- **Release checks:** Confirm the latest CI result, production environment variables, Supabase migrations, production domains, and backend health after a deployment.
- **Database:** Review and apply migrations through the team's approved Supabase workflow. Do not treat a successful application build as proof that a database migration ran.

See [backend/docs/DEPLOY.md](./backend/docs/DEPLOY.md) for deployment and environment configuration details.

## Repository Structure

```text
.
├── .github/workflows/       # GitHub Actions CI
├── ai-engineer/lib/ai/      # Shared AI layer, contracts, and fixtures
├── backend/                 # Next.js API, Supabase migrations, and tests
│   ├── app/api/             # REST API route handlers
│   ├── docs/                # API, database, security, and deployment guides
│   ├── src/                 # Server libraries and services
│   └── supabase/            # SQL migrations and verification scripts
├── frontend/                # Next.js web app
│   └── src/                 # App Router pages and UI components
└── README.md
```

## Hackathon

No hackathon participation, track, or award is currently documented for MindMap AI. Add verified event details here if the project is submitted to a hackathon.

## Team

| Name | Role | Focus |
|---|---|---|
| Nabilah Aprilia Darwin | Project Manager | Product planning and team coordination |
| Rotua Paulina | Frontend Engineer | Frontend interface and interactive mind map editor |
| Renatha Amelia Manggala Putri | AI Engineer | AI generation and node-expansion features |
| Grace Yoelanda Turnip | Backend Engineer | API, Supabase integration, and server-side services |

See the [GitHub contributors page](https://github.com/Grace488/Mindmap/graphs/contributors) for repository activity.

## License

There is currently no `LICENSE` file in this repository, so no open-source license is specified. Do not assume the code is licensed for reuse or redistribution; contact the project maintainers for permission.
