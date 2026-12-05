# Synaptiq AI Chat

A MERN chatbot with JWT authentication, persistent conversations, real-time streamed AI responses, user preferences, feedback, and admin analytics. The frontend is React 18/Vite/Tailwind; the backend is Node.js/Express/Mongoose with Socket.io and mock, OpenAI, and Gemini providers.

## Requirements

- Node.js 20 or newer and npm
- MongoDB locally or a MongoDB Atlas connection string for persistent runtime data
- An OpenAI or Gemini API key only when enabling that provider; mock streaming is the default

## Local setup

1. Copy `.env.example` to `.env` and set `MONGODB_URI` to your running MongoDB instance.
2. Replace both JWT secrets with different random strings of at least 32 characters.
3. Run `npm install`, then `npm run dev`.
4. Open http://localhost:5173. The API listens at http://localhost:4000.

The API starts without MongoDB, but routes that read or write user data require a configured and reachable database. Tests and E2E use disposable MongoDB Memory Server instances. To use OpenAI, set `AI_PROVIDER=openai` and `OPENAI_API_KEY`. To use Gemini, create a key at [Google AI Studio](https://aistudio.google.com/apikey), set `AI_PROVIDER=gemini` and `GEMINI_API_KEY` (the default model is `gemini-3.5-flash-lite`). `AI_PROVIDER=mock` is deterministic and requires no key.

## Architecture

```text
React 18 + Vite + Tailwind
        │
        ├── REST / JWT access token ── Express ── Mongoose ── MongoDB
        │                                  │
        └── Socket.io / token stream ──────┤
                                           └── AIProvider
                                                ├── MockAIProvider
                                                ├── OpenAIProvider
                                                └── GeminiProvider
```

The access token is short-lived; the refresh token is rotated, SHA-256 hashed in MongoDB, and sent only in an httpOnly cookie. Socket handshakes use the access token and conversation room joins are ownership-checked. AI context always retains a server-owned category prompt; prompt text is treated as untrusted input.

## Commands

| Command                 | Purpose                                                           |
| ----------------------- | ----------------------------------------------------------------- |
| `npm run dev`           | Start the client and API together                                 |
| `npm test`              | Run client and server unit/integration/socket tests               |
| `npm run test:coverage` | Measure server coverage with Vitest's V8 provider                 |
| `npm run test:e2e`      | Run Playwright browser flows with an isolated in-memory database  |
| `npm run lint`          | Run ESLint                                                        |
| `npm run format:check`  | Verify Prettier formatting                                        |
| `npm run build`         | Create production client assets and check the server entry points |

The Playwright web server seeds a local-only admin account (`e2e-admin@example.com` / `Example-admin-pass-123`) into its disposable database. Do not use these credentials outside E2E.

## Environment

All server and client variables are listed and commented in `.env.example`. Production requires `MONGODB_URI`, distinct `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values (32+ characters), `COOKIE_SECURE=true`, and the exact client origin in `CLIENT_ORIGIN`. `OPENAI_API_KEY` and `GEMINI_API_KEY` are optional unless their respective provider is selected.

For split-domain Vercel/Render hosting, set `COOKIE_SAME_SITE=none` with `COOKIE_SECURE=true` so the refresh cookie can be sent cross-site; CORS remains restricted to the configured `CLIENT_ORIGIN`. Local development defaults to `strict`.

## HTTP API

Protected endpoints use `Authorization: Bearer <accessToken>`. JSON request bodies and query/path inputs are Zod-validated. Responses carry an `X-Request-Id` header.

| Method                   | Path                              | Purpose                                                          |
| ------------------------ | --------------------------------- | ---------------------------------------------------------------- |
| `GET`                    | `/api/health`                     | API availability and database configuration status               |
| `POST`                   | `/api/auth/signup`                | Create an account and issue a session                            |
| `POST`                   | `/api/auth/login`                 | Authenticate and issue a session                                 |
| `POST`                   | `/api/auth/refresh`               | Rotate the httpOnly refresh cookie and return a new access token |
| `POST`                   | `/api/auth/logout`                | Revoke the refresh session and clear its cookie                  |
| `GET`                    | `/api/auth/me`                    | Read the authenticated user                                      |
| `GET`, `POST`            | `/api/conversations`              | List (cursor-paginated) or create conversations                  |
| `GET`, `PATCH`, `DELETE` | `/api/conversations/:id`          | Read, rename/category-update, or delete an owned conversation    |
| `GET`, `POST`            | `/api/conversations/:id/messages` | Read paginated history or add a user message                     |
| `GET`                    | `/api/users/me`                   | Read profile and preferences                                     |
| `PATCH`                  | `/api/users/me/preferences`       | Update theme or chatbot name                                     |
| `POST`                   | `/api/feedback`                   | Create or update feedback for an owned assistant response        |
| `GET`                    | `/api/admin/analytics?days=30`    | Admin-only aggregate metrics; `days` is 7–90                     |

## Socket.io chat protocol

Authenticate the connection with `auth: { token: "<accessToken>" }`.

| Event               | Direction       | Payload / result                                                                            |
| ------------------- | --------------- | ------------------------------------------------------------------------------------------- |
| `chat:join`         | Client → server | `{ conversationId }`; joins only an owned conversation room                                 |
| `chat:send`         | Client → server | `{ conversationId, requestId, content, category? }`; ack `{ ok, requestId, messageId }`     |
| `chat:regenerate`   | Client → server | `{ conversationId, assistantMessageId, requestId }`; regenerates the latest assistant reply |
| `chat:stop`         | Client → server | `{ requestId }`; aborts an active generation                                                |
| `chat:user-message` | Server → client | Persisted user message and updated conversation                                             |
| `chat:token`        | Server → client | `{ conversationId, requestId, messageId, token }` streamed incrementally                    |
| `chat:done`         | Server → client | Persisted assistant message and response/token usage metadata                               |
| `chat:stopped`      | Server → client | Generation stopped without persisting an incomplete assistant response                      |
| `chat:error`        | Server → client | Safe error code/message; provider internals are not exposed                                 |

The mock provider streams deterministic `You said: …` responses and is used by automated socket and E2E tests.

## Deployment

### MongoDB Atlas

Create a database user and network access rule, then copy the connection string into Render's `MONGODB_URI`. Never commit credentials or put them in the client build environment.

### API on Render

1. Create a Render Blueprint from this repository and apply `render.yaml`.
2. Set `MONGODB_URI` and `CLIENT_ORIGIN` in the Render service environment.
3. Keep the generated JWT secrets; set `AI_PROVIDER=openai` or `AI_PROVIDER=gemini` and add the matching API key only when enabling a hosted provider.
4. Render exposes `/api/health` as the service health check.

### Client on Vercel

1. Import the repository into Vercel; `vercel.json` builds `client` and configures SPA rewrites.
2. Set `VITE_API_URL` and `VITE_SOCKET_URL` to the Render API origin, with no trailing slash.
3. Set Render's `CLIENT_ORIGIN` to the exact deployed Vercel origin.
4. For separate Vercel/Render domains, use `COOKIE_SAME_SITE=none` and `COOKIE_SECURE=true` on Render. Rebuild the client after changing its Vite variables.

The repository includes `vercel.json` and `render.yaml` as deployment starting points; configure deployment secrets in the hosting providers, not in source control.

## Dependency notes

`concurrently` starts both workspaces; ESLint, Prettier, Vitest with its V8 coverage provider, and `@playwright/test` support linting, formatting, unit/integration tests, coverage, and browser E2E. React Router, Socket.io, Markdown/highlighting, and Recharts provide the client flows; Express middleware, Mongoose, JWT, bcrypt, Zod, and the OpenAI SDK cover the API, persistence, security, and AI. The direct `ws` dependency pins Socket.io's WebSocket transport to a patched release while its upstream dependency range catches up.
