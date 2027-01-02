---
title: "Module 5: Authentication & Security"
description: "Secure Node.js backends with password hashing, JWT access & refresh token rotation, RBAC, Helmet, CORS, and rate limiting."
---

Security is not an optional add-on—one leaked secret, missing authorization check, or SQL injection flaw can compromise your entire platform.

---

## Part 1 — Password Hashing

Never store plaintext passwords or use fast hashes like SHA-256. Use **Argon2id** (preferred) or **bcrypt** with an appropriate cost factor.

```js
import bcrypt from 'bcrypt';

const SALT_ROUNDS = 12;

export async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

export async function verifyPassword(plainPassword, hash) {
  return bcrypt.compare(plainPassword, hash);
}
```

---

## Part 2 — JWT Access Tokens & Refresh Token Rotation

**Why two tokens?**
- **Access Token (short-lived: 10–15 min):** Stateless JWT sent in `Authorization: Bearer <token>`. If stolen, the damage window is short.
- **Refresh Token (long-lived: 7–30 days):** Stored in an `HttpOnly`, `Secure`, `SameSite=Strict` cookie (for web) or encrypted Keystore/Keychain (for Android/Flutter), and **persisted hashed in DB/Redis** so it can be revoked on logout or compromise.

```js
import jwt from 'jsonwebtoken';

export function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: '15m', issuer: 'api.techmastery.dev' }
  );
}

export function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing bearer token' });
  }

  try {
    const token = header.slice(7);
    req.user = jwt.verify(token, process.env.JWT_ACCESS_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}
```

### 2.1 Role-Based Access Control (RBAC)

Authentication (*who are you?*) is separate from Authorization (*what are you allowed to do?*).

```js
export const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
};
```

Always check **resource ownership** too (preventing IDOR — Insecure Direct Object Reference): verify `order.userId === req.user.sub` before returning or modifying a record.

---

## Part 3 — Production Hardening Checklist

1. **Helmet:** Sets secure HTTP headers (`X-Content-Type-Options`, `Strict-Transport-Security`, CSP).
2. **Strict CORS:** Never use `origin: '*'` with `credentials: true`. Whitelist exact frontend origins.
3. **Parameterized Queries:** Always use `$1, $2` placeholders (or ORM bindings). Never interpolate user input into SQL or MongoDB `$where` queries.
4. **Rate Limiting:** Protect `/login`, `/otp`, and public endpoints using Redis-backed rate limiting (`express-rate-limit` + `rate-limit-redis`).
5. **Secrets:** Never commit `.env` files to Git. Use secret managers (AWS Secrets Manager, GCP Secret Manager, Vault) in production.
