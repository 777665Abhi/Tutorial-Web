---
title: "Security, Auth & Production Hardening"
description: "JWT vs Sessions, refresh token rotation, bcrypt vs argon2, XSS/CSRF/Injection prevention, and Helmet."
---

## 1. JWT vs Session-based Authentication: when to use which?
- **Sessions (Stateful):** Server stores session ID in Redis and sends it in an `HttpOnly` cookie. Instant revocation, tiny cookie size, great for web apps.
- **JWT (Stateless):** Server signs a token (`header.payload.signature`) containing claims (`sub`, `role`, `exp`). No DB lookup per request, works cleanly across mobile apps and microservices—but **cannot be revoked** before expiry without a blacklist/blocklist.
- **Best practice:** Short-lived JWT Access Token (10–15 min) + stateful Refresh Token stored hashed in Redis/DB.

## 2. How does Refresh Token Rotation work?
1. Client sends `refreshToken_1` to `/auth/refresh`.
2. Server verifies it, **invalidates** `refreshToken_1`, issues a new `(accessToken, refreshToken_2)` pair, and stores `refreshToken_2`.
3. **Reuse detection:** If an attacker or stolen device later tries to reuse `refreshToken_1`, the server detects a revoked token was reused and immediately invalidates the entire token family for that user, forcing a fresh login.

## 3. Why use `bcrypt` or `argon2` instead of `SHA-256` for passwords?
`SHA-256` is designed to be **fast**—modern GPUs can compute billions of SHA-256 hashes per second. `bcrypt` and `argon2id` are **intentionally slow and memory-hard** (with automatic per-user salts), making brute-force and rainbow-table attacks orders of magnitude more expensive.

## 4. How do you prevent SQL Injection, NoSQL Injection, and XSS in Node.js?
- **SQL Injection:** Always use parameterized queries (`$1, $2`) or ORM query builders; never string-concatenate user input into SQL.
- **NoSQL Injection (MongoDB):** Validate/sanitize `req.body` with Zod/Joi so attackers can't pass `{ "$ne": null }` or `{ "$gt": "" }` as a password or email object.
- **XSS:** Never reflect raw user HTML; use `HttpOnly` cookies so JS cannot read auth tokens; set Content-Security-Policy (CSP) via **Helmet**.

## 5. What is IDOR (Broken Object Level Authorization) and how do you stop it?
IDOR occurs when `/api/orders/123` checks that the user is *logged in* (authentication), but forgets to check if order `123` actually *belongs* to `req.user.id` (authorization). Always scope queries by the authenticated user:
`WHERE id = $1 AND user_id = $2`.
