<div align="center">

<img src="./frontend/public/icon-192.png" width="112" alt="MindMap AI logo" />

# MindMap AI

### *From a wall of text to a map you can act on.*

Turn scattered notes, meeting minutes, and raw ideas into a clear, interactive mind map. **See the structure. Shape the thinking. Move forward.**

<br />

[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015-000000?style=flat-square&logo=next.js)](./frontend/README.md)
[![Database](https://img.shields.io/badge/Database-Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](./backend/docs/DATABASE.md)
[![Hosting](https://img.shields.io/badge/Hosting-Vercel-000000?style=flat-square&logo=vercel)](./backend/docs/DEPLOY.md)

<br />

[🌐 Try MindMap AI](https://mindmapp-ai.vercel.app) &nbsp;&bull;&nbsp;
[📖 Frontend Guide](./frontend/README.md) &nbsp;&bull;&nbsp;
[⚙️ API Reference](./backend/API.md) &nbsp;&bull;&nbsp;
[🚀 Run it locally](#quickstart)

</div>

---

## Table of Contents

- [The Pitch](#the-pitch)
- [What's Live](#whats-live)
- [Key Features](#key-features)
- [Business Model & Expansion](#business-model--expansion)
- [Tech Stack](#tech-stack)
- [How It Works (Mechanism)](#how-it-works-mechanism)
- [Architecture](#architecture)
- [Backend API & AI Agents](#backend-api--ai-agents)
- [Audit Posture](#audit-posture)
- [Security Model](#security-model)
- [Quickstart](#quickstart)
- [Deployment & CI/CD](#deployment--cicd)
- [Repository Structure](#repository-structure)
- [Team](#team)

---

## The Pitch

You have the notes. The meeting transcript. The half-formed idea you do not want to lose. The information is there—but finding the relationships, priorities, and next steps can take longer than capturing it.

MindMap AI helps make that hidden structure visible. Paste your text and get an editable visual starting point—not another wall of generated prose. Follow a promising branch, reshape the map, and keep what makes sense to you.

**AI proposes. You decide.** Every generated map is a draft you can edit. Every AI expansion stays in preview until you apply it. Your ideas remain yours to organize, save, and revisit.

> **Less rereading. More seeing the idea.**

## What's Live

- **Web app:** [mindmapp-ai.vercel.app](https://mindmapp-ai.vercel.app)
- **Backend health check:** [mindmap-backend-mocha.vercel.app/api/health](https://mindmap-backend-mocha.vercel.app/api/health)
- **Production services:** The frontend and backend are deployed on Vercel; Supabase provides authentication and PostgreSQL storage.

The health endpoint confirms that the backend health route responds. It does **not** by itself verify an authenticated generate, expand, or project-save flow. Paid plans and payment processing are not currently implemented.

## Key Features

- **Start with what you already have:** Turn notes, meeting minutes, or a rough brief into a structured first map.
- **Think in the mode you need:** Choose summary, brainstorming, or planning.
- **Go one level deeper:** Ask AI for 3–6 subtopics under a selected node. Review the suggestions first; Apply, Regenerate, or Cancel keeps you in control.
- **Make it yours:** Add, remove, rename, move, and reorganize nodes on the interactive canvas.
- **Pick up where you left off:** Save projects and reopen them from your workspace.
- **Take the map with you:** Export the canvas as a PNG.
- **Try before signing up:** Guest access is available when enabled in the deployment.

## Business Model & Expansion

### A business model built around useful thinking

MindMap AI is currently a working product, not a paid subscription service: **pricing, checkout, and payment processing are not implemented yet**. The opportunity is to earn revenue from ongoing value—helping people turn more of their information into work they can use—without putting a paywall in front of the first useful map.

The following is a **proposed expansion model**, not a description of features available today:

| Stage | Offer | Potential revenue model |
|---|---|---|
| **Free** | A simple way to create, edit, save, and export personal maps | Free entry tier with a clear, fair AI usage allowance |
| **Pro** | Higher AI usage and productivity features for frequent individual users | Monthly or annual subscription with included AI credits |
| **Teams & Education** | Shared workspaces, collaboration, and admin controls for groups, classrooms, and organizations | Per-seat plans or institution licenses |
| **Platform** | Integrations or API access for products that want visual thinking workflows | Usage-based API or partnership licensing |

### How to expand without outgrowing the product

1. **Prove repeat value:** Measure whether users return, save maps, and use AI expansion—not just whether they try one generation.
2. **Introduce paid capacity carefully:** Add a transparent usage allowance and a Pro plan only after real usage and AI costs are understood. Avoid promising “unlimited AI” when each request has an operating cost.
3. **Grow from individual to group use:** Build collaboration and shared workspaces only after users show that maps are part of a recurring team or classroom workflow.
4. **Open integrations when the core is reliable:** Explore API partnerships after authentication, quotas, documentation, and support expectations are ready.

Useful signals to track include time to a user's first map, maps saved, repeat usage, AI expansion acceptance, cost per successful generation, and free-to-paid conversion once billing exists. This keeps expansion grounded in customer value and sustainable AI economics.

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

1. **Bring the raw material:** Paste notes or a brief and choose summary, brainstorming, or planning.
2. **Get a visual first draft:** The frontend sends the request to the backend; the browser never calls the LLM directly.
3. **Follow the idea:** The backend validates the request and asks the configured server-side AI provider to generate or expand the map.
4. **Stay the editor:** Structured nodes appear on the canvas. Rearrange, rewrite, remove, and add to them.
5. **Choose what becomes part of the map:** AI expansion is only a preview until you apply it.
6. **Keep or share the result:** Save the graph to Supabase or export the canvas as a PNG.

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
- No automatic GitHub Actions CI workflow is configured. Run the relevant tests and checks locally before a release; a successful Vercel deployment is not a substitute for them.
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

- **CI:** Automatic GitHub Actions checks have been removed, so commits no longer start the repository's CI workflow.
- **CD:** Vercel Git integration continues to deploy the frontend and backend projects from their configured branches.
- **Release checks:** Run local checks, then confirm production environment variables, Supabase migrations, production domains, and backend health after deployment.
- **Database:** Review and apply migrations through the team's approved Supabase workflow. Do not treat a successful application build as proof that a database migration ran.

See [backend/docs/DEPLOY.md](./backend/docs/DEPLOY.md) for deployment and environment configuration details.

## Repository Structure

```text
.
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

## Team

| Name | Role | Focus |
|---|---|---|
| Nabilah Aprilia Darwin | Project Manager | Product planning and team coordination |
| Renatha Amelia Manggala Putri | AI Engineer | AI generation and node-expansion features |
| Rotua Paulina | Frontend Engineer | Frontend interface and interactive mind map editor |
| Grace Yoelanda Turnip | Backend Engineer | API, Supabase integration, and server-side services |

See the [GitHub contributors page](https://github.com/Grace488/Mindmap/graphs/contributors) for repository activity.
