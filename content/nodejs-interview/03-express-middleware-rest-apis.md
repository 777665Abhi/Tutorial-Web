---
title: "Express, Middleware & REST APIs"
description: "Middleware execution order, error handling, CORS preflight, idempotency, rate limiting, and REST vs GraphQL."
---

## 1. How does Express middleware work, and why does order matter?
Middleware functions have signature `(req, res, next)` and execute **sequentially in the order they are registered**.
- If a middleware sends a response (`res.json(...)`) without calling `next()`, the chain stops.
- If it calls `next(err)`, Express skips all remaining regular middleware and jumps directly to the **error-handling middleware**.

## 2. How do you write an Express error-handling middleware?
It **must** have exactly **4 parameters**: `(err, req, res, next)`. Express inspects `fn.length === 4` to recognize it as an error handler.

```js
app.use((err, req, res, next) => {
  res.status(err.statusCode || 500).json({ error: err.message });
});
```

Also note: in **Express 4**, async errors (`async (req, res) => { throw ... }`) are not caught automatically—you must wrap routes or call `next(err)`. **Express 5** catches rejected promises automatically.

## 3. What is a CORS preflight request (`OPTIONS`), and how do you handle it?
When a browser makes a "non-simple" cross-origin request (e.g., `PUT`/`DELETE`, `Content-Type: application/json`, or custom headers like `Authorization`), it first sends an **`OPTIONS` preflight** request asking the server for permission.

Your Node server must respond with `Access-Control-Allow-Origin` (whitelist exact origins, never `*` when `credentials: true`), `Access-Control-Allow-Methods`, and `Access-Control-Allow-Headers`.

## 4. What is Idempotency in REST APIs, and how do you implement it for `POST`?
An operation is **idempotent** if calling it multiple times produces the same result as calling it once (`GET`, `PUT`, `DELETE` are idempotent by spec; `POST` is not).

For mobile apps on flaky networks retrying `POST /payments`:
1. The client sends a unique `Idempotency-Key: <uuid>` header.
2. The Node server checks Redis/DB for that key.
3. If found, return the stored response immediately without re-charging; if not, process the request inside a transaction and store the response under that key with a TTL.

## 5. How do you implement Rate Limiting in a distributed Node.js cluster?
In-memory rate limiters fail when you have multiple Node instances behind a load balancer because each instance only sees a fraction of requests. Use **Redis** with a **Sliding Window** or **Token Bucket** algorithm (e.g., `rate-limit-redis` or an atomic Redis Lua script) keyed by `userId` or IP.
