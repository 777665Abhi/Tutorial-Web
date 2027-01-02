---
title: "Module 3: HTTP, Express & REST APIs"
description: "Build production-ready REST APIs with Express, middleware pipelines, request validation, centralized error handling, and pagination."
---

Building an HTTP server in Node.js starts with the built-in `node:http` module, and in production usually pairs with **Express**, **Fastify**, or **NestJS**.

---

## Part 1 — Raw `http` vs Express

```js
import express from 'express';

const app = express();
app.use(express.json({ limit: '100kb' })); // Parse JSON bodies & prevent huge payload DoS

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', uptime: process.uptime() });
});

app.listen(3000, () => console.log('API running on :3000'));
```

---

## Part 2 — Middleware Pipeline & Validation

Middleware functions execute in registration order: `(req, res, next)`. Every middleware must either send a response **or** call `next()`.

### 2.1 Request Validation (Schema-First)

Validate `req.body`, `req.params`, and `req.query` at the API boundary before touching your database.

```js
import { z } from 'zod';

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(80),
  role: z.enum(['user', 'admin']).default('user'),
});

export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: result.error.flatten(),
      });
    }
    req.body = result.data; // sanitized & typed
    next();
  };
}
```

---

## Part 3 — Centralized Error Handling

In Express 4, errors thrown inside `async` route handlers are **not** automatically caught unless wrapped or forwarded via `next(err)`. (Express 5 handles async rejections natively.)

```js
// Custom operational error class
export class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

// Async wrapper for Express 4 routes
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// Global error-handling middleware MUST have 4 parameters: (err, req, res, next)
export function errorMiddleware(err, req, res, _next) {
  const status = err.statusCode || 500;
  const isProd = process.env.NODE_ENV === 'production';

  res.status(status).json({
    error: err.isOperational ? err.message : 'Something went wrong',
    code: err.code || 'INTERNAL_ERROR',
    ...(isProd ? {} : { stack: err.stack }),
  });
}
```

---

## Part 4 — REST API Best Practices

- **Use proper HTTP status codes:** `200` OK, `201` Created, `204` No Content, `400` Bad Request, `401` Unauthorized, `403` Forbidden, `404` Not Found, `409` Conflict, `429` Too Many Requests.
- **Cursor Pagination over Offset Pagination:** `OFFSET 100000` forces the DB to scan and discard 100k rows. Use cursor-based pagination (`?cursor=abc&limit=20`) for feeds and large tables.
- **Idempotency Keys:** For payment or order creation (`POST /orders`), accept an `Idempotency-Key` header so mobile retries on flaky networks don't create duplicate charges.
- **Version your API:** `/api/v1/orders` allows breaking changes without breaking older mobile app versions still in the wild.
