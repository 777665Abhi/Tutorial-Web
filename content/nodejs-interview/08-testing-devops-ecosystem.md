---
title: "Testing, DevOps & Node.js Ecosystem"
description: "Unit vs integration testing, mocking vs Testcontainers, package.json exports, Docker multi-stage builds, and observability."
---

## 1. How should you structure testing for a Node.js API?
Follow a pragmatic testing pyramid:
- **Unit Tests (Vitest / Jest / `node:test`):** Fast, isolated tests for pure domain logic, validators, and edge cases.
- **Integration Tests (Supertest + real DB/Redis via Testcontainers):** Verify HTTP routing, middleware, SQL queries, and auth end-to-end. Mocking your database hides real SQL/constraint bugs.
- **Contract / E2E Tests:** Ensure API responses match what Android/Flutter clients expect.

## 2. Explain `dependencies` vs `devDependencies` vs `peerDependencies` in `package.json`.
- **`dependencies`:** Required at runtime in production (`express`, `pg`, `zod`).
- **`devDependencies`:** Only needed for local dev, linting, building, and testing (`typescript`, `vitest`, `eslint`). Excluded during `npm ci --omit=dev`.
- **`peerDependencies`:** Used by libraries/plugins to specify a host package version the consumer must provide (preventing duplicate copies of `react` or `express`).

## 3. Why use `npm ci` instead of `npm install` in CI/CD and Docker?
`npm ci` installs **exact** versions from `package-lock.json`, deletes `node_modules` first for a clean reproducible build, never modifies `package-lock.json`, and fails if `package.json` and the lockfile are out of sync.

## 4. What makes a production Node.js Dockerfile secure and small?
1. Use a slim base image like `node:20-alpine` (or distroless).
2. Use **multi-stage builds** so TypeScript compilers and `devDependencies` aren't shipped in the final image.
3. Run as a non-root user (`USER node`).
4. Copy `package*.json` and run `npm ci --omit=dev` *before* copying `src/` to maximize Docker layer caching.

## 5. What are the three pillars of Observability in a Node.js microservice?
1. **Structured Logs (Pino / Winston):** JSON logs with `requestId` (via `AsyncLocalStorage`), `userId`, and latency—with sensitive headers redacted.
2. **Metrics (Prometheus / OpenTelemetry):** Request rate, error rate (5xx), p95/p99 latency, Event Loop lag, and DB pool utilization.
3. **Distributed Tracing (OpenTelemetry):** Propagates a `traceparent` ID across HTTP/queue boundaries so you can see exactly how much time a request spent in Node vs PostgreSQL vs Redis.
