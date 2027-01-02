---
title: "Module 7: Testing, Performance & Deployment"
description: "Write unit and integration tests with Vitest/Supertest, profile memory leaks, add structured logging, and containerize Node.js with Docker."
---

Shipping Node.js to production means having confidence in your tests, visibility into errors and latency, and reproducible container builds.

---

## Part 1 — Testing Strategy (Unit + Integration)

- **Unit Tests:** Test pure business logic (pricing, validators, state transitions) in isolation—fast and deterministic.
- **Integration Tests:** Test HTTP routes end-to-end with **Supertest** against a real test database (or Testcontainers).

```js
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('GET /health', () => {
  it('returns 200 and uptime', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
```

---

## Part 2 — Performance Profiling & Memory Leaks

Common causes of Node.js memory leaks:
1. Unbounded in-memory caches (`Map`/`Array` that only grows, never evicts).
2. Forgotten `EventEmitter` listeners or `setInterval` timers.
3. Closures holding references to large `req`/`Buffer` objects.

**How to diagnose:**
- Run with `node --inspect server.js` and attach Chrome DevTools (`chrome://inspect`) to capture **Heap Snapshots** (compare two snapshots to see retained objects) and **CPU Profiles**.
- Monitor **Event Loop Lag** (`monitorEventLoopDelay` from `node:perf_hooks`). If lag exceeds ~50 ms, a synchronous function is blocking the main thread.

---

## Part 3 — Structured Logging & Observability

Replace `console.log()` in production with a fast structured JSON logger like **Pino** so logs can be queried by `requestId`, `userId`, and `statusCode` in Datadog, ELK, or CloudWatch.

```js
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  redact: ['req.headers.authorization', 'password'], // Never log secrets!
});
```

---

## Part 4 — Production Dockerfile (Multi-Stage)

```dockerfile
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
USER node
COPY --from=deps /app/node_modules ./node_modules
COPY . .
EXPOSE 3000
CMD ["node", "src/server.js"]
```

**Production Must-Haves:**
- Always set `NODE_ENV=production` (Express skips dev stack traces and caches view templates).
- Run as non-root `USER node`.
- Expose `/health/live` (process up) and `/health/ready` (DB + Redis reachable).
