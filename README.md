# Synaptiq AI Chat

A MERN chatbot with JWT authentication, persistent conversations, real-time AI token streaming, user preferences, feedback, and admin analytics. The backend uses Express and Mongoose; the responsive React client is built with Vite and Tailwind CSS.

## Prerequisites

- Node.js 20+ and npm
- MongoDB locally or a MongoDB Atlas connection string
- An OpenAI API key for live AI; mock streaming is the default and needs no key

Copy `.env.example` to `.env`, set `MONGODB_URI` and both distinct JWT secrets, then run `npm install` and `npm run dev`. The client is at http://localhost:5173 and the API at http://localhost:4000. Set `AI_PROVIDER=openai` and `OPENAI_API_KEY` to enable OpenAI.

## Architecture

```text
React + Vite + Tailwind ── HTTP / JWT ── Express ── Mongoose ── MongoDB
           │                                  │
           └──── Socket.io token stream ──────┤
                                              └── AIProvider (mock or OpenAI)
```

## Scripts

- `npm run dev` — start client and server
- `npm test` — run workspace unit and integration tests
- `npm run test:e2e` — run Playwright end-to-end tests
- `npm run lint` — lint JavaScript
- `npm run build` — build the production client and server

## Dependencies

`concurrently` starts both workspace apps together; ESLint with `eslint-plugin-react`, Prettier, and Vitest/Playwright provide code quality and testing; React Router, Socket.io, Markdown/highlighting, and Recharts provide the requested client interactions; Express middleware, Mongoose, JWT, bcrypt, Zod, and the OpenAI SDK implement the API, persistence, security, and AI integration. The direct `ws` dependency pins Socket.io's WebSocket transport to a patched release while its upstream dependency range catches up.
