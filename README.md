## MemeGenius

Multiplayer meme caption party game with a node.js api backend and a next.js web client.

This repo is a monorepo with three main parts:

- **apps/server** – express + socket.io api, sqlite db, discord oauth
- **apps/web** – next.js 16 app router frontend
- **packages/shared** – shared types, schemas, and events used by both

---

## Prerequisites

- node.js **>= 20.11.0**
- npm **>= 10**

For local dev you also need a discord application for oauth (client id + secret).

---

## Install

From the repo root:

```bash
npm install
```

This will install dependencies for the root, `apps/server`, `apps/web`, and `packages/shared` via workspaces.

---

## Environment configuration

### Server (`apps/server`)

Create a `.env` file in `apps/server` based on the example:

```bash
cp apps/server/.env.example apps/server/.env
```

Edit `apps/server/.env` and set at least:

- `DISCORD_CLIENT_ID` – your discord application client id
- `DISCORD_CLIENT_SECRET` – your discord application client secret
- `SESSION_SECRET` – long random string for cookie sessions
- `CORS_ORIGIN` – usually `http://localhost:3000` for local dev
- `BASE_URL` – url where the web app runs, e.g. `http://localhost:3000`
- `SERVER_URL` – url where the api runs, e.g. `http://localhost:4000`

Optional:

- `WHITELIST_ENABLED` – `true` or `false`
- `WHITELIST_DISCORD_IDS` – comma separated discord user ids
- `ADMIN_DISCORD_IDS`, `CREATOR_DISCORD_IDS` – comma separated ids for extra roles

The sqlite database path and uploads directory are controlled by:

- `DATABASE_PATH` (default `./data/memegenius.db`)
- `UPLOADS_PATH` (default `./uploads`)

Both the db file and uploads directory are git‑ignored.

### Web (`apps/web`)

The web app talks to the backend via `NEXT_PUBLIC_SOCKET_URL`. for local dev you can use:

```bash
echo NEXT_PUBLIC_SOCKET_URL=http://localhost:4000 > apps/web/.env.local
```

For production you can set `NEXT_PUBLIC_SOCKET_URL` through your hosting provider’s env settings instead.

---

## Running locally

From the repo root you can run everything together:

```bash
npm run dev
```

This will:

- build and watch `packages/shared`
- start the api server (`apps/server`) on **http://127.0.0.1:4000**
- start the web client (`apps/web`) on **http://127.0.0.1:3000**

Once everything is running:

- open `http://localhost:3000` in your browser
- click “login with discord” to authenticate via your discord app
- host a room or join an existing room using the room code

### Running pieces individually

From the repo root:

```bash
# shared package (types, events, schemas)
npm --workspace packages/shared run watch

# api server
npm --workspace apps/server run dev

# web client
npm --workspace apps/web run dev
```

---

## Project structure

- `apps/server`
  - express api (`src/index.ts`)
  - discord oauth (`src/auth`)
  - sqlite db and data access layer (`src/db/database.ts`)
  - meme template / pack management and file uploads (`src/utils/upload.ts`, `src/auth/creator-routes.ts`)
  - socket.io game orchestration (`src/services/room-service.ts`)
- `apps/web`
  - next.js app router entry point (`src/app/page.tsx`)
  - game ui: prompting, voting, round summary, chat
  - lobby, admin, and creator tools
- `packages/shared`
  - zod schemas shared between client and server
  - socket.io event types and game state types

---

## Production notes

The dev configuration assumes:

- server bound to `127.0.0.1:4000`
- web client on `http://localhost:3000`

For a real deployment you will usually:

- run the server behind nginx or cloudflare, bound to `0.0.0.0` on a private port
- point `BASE_URL` and `SERVER_URL` at your public https origins
- store `.env` values in your hosting provider’s secret store (not in git)

`SECURITY_AUDIT.md` and `apps/server/SQL_INJECTION_AUDIT.md` in this repo describe the security posture of the api in more detail.

---

## Licence

This project is released under the **Memegenius License**.

- you **can** read the code, run it, and modify it for your own projects
- you **can** host it for friends, communities, or other non-commercial use
- you **cannot** sell it, use it in a paid product, or run it as a money‑making service

For full details, see the `LICENSE` file in the repo root.