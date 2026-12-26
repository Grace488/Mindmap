<div align="center">

<img src="./frontend/public/icon-192.png" width="112" alt="Logo MindMap AI" />

# MindMap AI

### *Turn Your Thoughts Into Clarity*

Turn scattered notes and rough ideas into **interactive mind maps** with AI. Edit the map, expand branches, save your work, and export it as an image.

<br />

[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2015-000000?style=flat-square&logo=next.js)](./frontend/README.md)
[![Backend](https://img.shields.io/badge/Backend-Next.js%20API-000000?style=flat-square&logo=next.js)](./backend/API.md)
[![Database](https://img.shields.io/badge/Database-Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)](./backend/docs/DATABASE.md)
[![Hosting](https://img.shields.io/badge/Hosting-Vercel-000000?style=flat-square&logo=vercel)](https://mindmapp-ai.vercel.app)

<br />

[🌐 Open MindMap AI](https://mindmapp-ai.vercel.app) &nbsp;&bull;&nbsp;
[📖 Frontend Guide](./frontend/README.md) &nbsp;&bull;&nbsp;
[⚙️ API Reference](./backend/API.md) &nbsp;&bull;&nbsp;
[🚀 Local Setup](#running-the-backend-locally-for-the-team)

</div>

---

## The Problem

Students, professionals, and researchers often work with information buried in long paragraphs or unstructured notes. Identifying key ideas, choosing subtopics, and mapping relationships between ideas manually takes time and effort. As a result, people may put off summarizing or feel overwhelmed when starting with a blank canvas.

## The Solution

MindMap AI streamlines the process into a few steps: **Paste text → Generate → Edit → Save / Export**.

- **AI drafts, people edit:** AI generates validated structured data (JSON), not a static image. Nodes and branches are rendered on an interactive canvas (**React Flow**), where users can edit labels, add or delete nodes, collapse branches, and rearrange positions.
- **Human-in-the-loop AI expansion:** Expand a selected node into 3–6 new subtopics, with optional instructions. Results always appear as a **preview** (Apply / Regenerate / Cancel), so the canvas never changes without the user's approval.
- **Three mind map modes:** Create **Summary** (`summary`), **Brainstorming** (`brainstorming`), or **Planning** (`planning`) maps.
- **Easy guest access:** Supabase Anonymous Sign-In lets new users try the app and see results in seconds.

---

## Repository Structure

- `frontend/` — Next.js (App Router) UI, TypeScript, Tailwind CSS, React Flow (`@xyflow/react`), and `html-to-image` (**in development**)
- `backend/` — Next.js Route Handler REST API, Supabase (PostgreSQL + Auth + RLS), and an abstracted AI service (**implemented according to the requirements specification**)
- `ai-engineer/` — AI exploration module, contracts, and sample data fixtures

---

## Backend Overview

The following modules and features are implemented in `backend/`:

### 1. REST API Endpoints (`backend/app/api/**`)

All endpoints use a standardized response format:
- **Success:** `{ "success": true, "data": { ... } }`
- **Error:** `{ "success": false, "error": { "code": "...", "message": "Indonesian-language message", "details": {} } }`

| Method | Endpoint | Purpose | Notes |
|---|---|---|---|
| `GET` | `/api/health` | Check server health | Public (no authentication) |
| `POST` | `/api/generate` | Convert `{ title, text, mapType }` into a render-ready mind map (`root`, `nodes`, `edges`) | Does not save to the database; includes auto-layout and duplicate-click protection |
| `POST` | `/api/expand` | Expand one node into 3–6 new subtopics | Preview only (IDs start with `tmp_`); does not change the database |
| `GET` | `/api/projects` | List the user's projects (`?q=` searches titles) | Sorted by most recently updated |
| `POST` | `/api/projects` | Create a project and save its initial graph | Single atomic PostgreSQL transaction |
| `GET` | `/api/projects/[id]` | Open project details with `nodes`, `edges`, and `root` | Rebuilds the `root` tree from `parentId` |
| `PUT` | `/api/projects/[id]` | Save editor changes (title, nodes, edges, and positions) | Single atomic transaction (`save_project_graph`) |
| `PATCH` | `/api/projects/[id]` | Update the project name or description | — |
| `DELETE` | `/api/projects/[id]` | Delete a project and all its nodes and edges | Automatic database cascade |

> Full payload documentation and endpoint examples are in [backend/API.md](backend/API.md). Ready-to-use requests are in [backend/api-requests.http](backend/api-requests.http).

---

### 2. Database, RLS, and Atomic Transactions (`backend/supabase/migrations/0001_init.sql`)

The PostgreSQL/Supabase schema includes:
- `projects`: user-owned project data (`user_id`, `title`, `description`, `source_text`, `map_type`, `created_at`, and `updated_at`, with an auto-update trigger).
- `mindmap_nodes`: hierarchical nodes (`parent_id` is `NULL` only for the root, plus `position_x`, `position_y`, `order_index`, and `node_type`: `root | branch | leaf`). Constraints prevent self-parenting, allow at most one root per project, and use `ON DELETE CASCADE` so deleting a parent also deletes its descendants.
- `mindmap_edges`: relationships between nodes, validated to prevent self-loops.
- `generation_logs`: AI request logs (`operation_type`, `model_name`, `status`, `error_code`, `latency_ms`) — **user source text is never stored** for privacy.
- `api_rate_limit_counters`: AI and project-write quota counters, updated atomically through a server-only RPC.
- **Row Level Security (RLS):** Enabled on all tables so users can access only their own data (`auth.uid() = user_id`).
- **Single-transaction RPCs:** `create_project_with_graph` and `save_project_graph` atomically save a project and all its nodes and edges, so a failed save does not corrupt existing data.
- **Editor decorations:** The `0002_editor_decorations.sql` migration adds sticky notes, sections, labels, stickers, node colors, images, and canvas themes to project documents. Apply all SQL files in `backend/supabase/migrations/` before running this backend version.

---

### 3. AI Service and Business-Rule Validation (`backend/src/services/**`)

- **LLM abstraction (`LLMProvider`):** Supports OpenAI (`openai.ts`) and Anthropic (`anthropic.ts`), selectable through the `LLM_PROVIDER` environment variable, with JSON mode and a 30-second default timeout.
- **Three mind map types:** `summary` (default), `brainstorming`, and `planning`, each with different prompt instructions.
- **Prompt-injection protection:** User text is wrapped in `<source_text>...</source_text>` tags and treated as **raw data**, not instructions.
- **Handling invalid AI output:**
  - Strips Markdown code fences from generated responses.
  - Validates against the Zod schema `{ root: { id, label, description, children } }`.
  - Attempts at most **one automatic repair** if the JSON or schema is invalid; if it still fails, returns the structured `502 LLM_INVALID_OUTPUT` error.
  - Optional demo fallback mode (`LLM_FALLBACK_ENABLED=true`) uses [backend/fixtures/sample-mindmap.json](backend/fixtures/sample-mindmap.json).
- **Business rules and graph handling:**
  - Validates input before calling AI: title is limited to 100 characters and text to 8,000 characters (empty text returns `400`; text over the limit returns `413` without calling the LLM).
  - Node labels are limited to 120 characters and descriptions to 500 characters.
  - Supports at most **50 nodes** and **4 levels of depth** (deterministic pruning with `truncated: true` when exceeded).
  - The backend generates new unique UUIDs, detects cycles, removes duplicate sibling labels, calculates initial positions (`layout.ts`), and rebuilds the tree (`reassemble.ts`).

---

### 4. Security, Rate Limiting, and Tests (`backend/src/lib/**` and `backend/tests/**`)

- **Authentication and guests:** Verifies Supabase sessions from SSR cookies or the `Authorization: Bearer <token>` header, including expired-token handling (`401`). Guest mode uses Supabase Anonymous Sign-In so RLS remains active.
- **Rate limiting and duplicate-request protection:** AI and project-write quotas are stored atomically in Supabase PostgreSQL, with a `Retry-After` header. Concurrent AI request limits are still per serverless instance.
- **Production rate limiter:** Apply `backend/supabase/migrations/0005_atomic_rate_limits.sql`. Counters are accessible only through the server's service role. Redis or another rate-limiting service is not required.
- **Sanitization and CORS:** Removes unsafe HTML/script tags and control characters (`sanitize.ts`), limits request bodies to `1 MB` (`request.ts`), and applies CORS through `middleware.ts` according to `ALLOWED_ORIGINS`.
- **Testing:** Unit and integration tests in `backend/tests/` use Supabase and LLM mocks to cover the core requirements test cases (`TC-01` through `TC-11`).

---

## Running the Backend Locally (For the Team)

1. **Go to the backend directory and install dependencies:**
   ```bash
   cd backend
   npm install
   ```
2. **Set up environment variables:**
   Copy `backend/.env.example` to `backend/.env.local` (or `backend/.env`) and add your Supabase credentials and LLM API key.
   > **Important:** Never put secret keys (`SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`) in variables prefixed with `NEXT_PUBLIC_`, and never commit `.env*` files.
3. **Make sure the Supabase SQL migrations have been applied:**
   Run every file in `backend/supabase/migrations/` in order using the team's Supabase project's **SQL Editor**, including migration `0005` for rate-limit counters. Enable **Allow anonymous sign-ins** if you plan to use guest mode.
4. **Start the development server:**
   ```bash
   npm run dev
   ```
   The backend runs at **`http://localhost:3001`**. Check it with `GET http://localhost:3001/api/health`.
5. **Run quality checks and tests:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```

---

## Frontend Integration Notes

1. **Local base URL:** `http://localhost:3001`
2. **CORS:** By default, `http://localhost:3000` is allowed. If the frontend runs on another port (for example, Vite at `http://localhost:5173`), add it to `backend/.env.local`:
   ```env
   ALLOWED_ORIGINS=http://localhost:3000,http://localhost:5173
   ```
3. **Required headers for protected requests:**
   - `Content-Type: application/json` (for `POST`/`PUT`/`PATCH`)
   - `Authorization: Bearer <supabase_access_token>` (or a Supabase session cookie)
4. **AI-quota-saving demo mode:** Set `LLM_FALLBACK_ENABLED=true` in `.env.local` to test the UI without an active LLM API key.
