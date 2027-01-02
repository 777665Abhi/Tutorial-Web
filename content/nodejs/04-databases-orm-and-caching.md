---
title: "Module 4: Databases, ORMs & Redis Caching"
description: "Connection pooling, SQL transactions, N+1 query prevention, MongoDB schema design, and Redis caching strategies."
---

A Node.js API is only as fast and reliable as its data layer. Understanding connection pooling, transactions, indexing, and caching separates junior backends from production-grade systems.

---

## Part 1 — PostgreSQL & Connection Pooling

Opening a new TCP + TLS database connection per HTTP request takes 20–50 ms and quickly exhausts `max_connections`. Always use a **connection pool**.

```js
import pg from 'pg';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,                 // max concurrent connections per Node instance
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
```

### 1.1 ACID Transactions

When transferring funds or creating an order + deducting inventory, wrap queries in a transaction (`BEGIN` / `COMMIT` / `ROLLBACK`):

```js
async function transferFunds(fromId, toId, amount) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE accounts SET balance = balance - $1 WHERE id = $2 AND balance >= $1',
      [amount, fromId]
    );
    await client.query(
      'UPDATE accounts SET balance = balance + $1 WHERE id = $2',
      [amount, toId]
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release(); // CRITICAL: always release back to the pool
  }
}
```

### 1.2 Preventing the N+1 Query Problem

Fetching 100 posts in 1 query and then running 100 separate queries to fetch each post's author is the **N+1 problem**.
- **SQL / Prisma:** Use `JOIN`s or Prisma's `include: { author: true }` (which batches into an `IN (...)` query).
- **Indexes:** Add B-Tree indexes on foreign keys, `WHERE` filter columns, and `ORDER BY` columns. Verify with `EXPLAIN ANALYZE`.

---

## Part 2 — MongoDB Schema Design

In MongoDB, **embed** data that is read together and bounded (e.g., an order's line items), and **reference** data that grows unboundedly or is shared across many documents (e.g., comments on a viral post, or user profiles).

```js
// Always use .lean() in Mongoose for read-only endpoints to skip heavy Document hydration
const posts = await Post.find({ published: true })
  .sort({ createdAt: -1 })
  .limit(20)
  .lean();
```

---

## Part 3 — Redis Caching Strategies

Redis stores data in memory with sub-millisecond reads, making it ideal for caching hot reads, session stores, and distributed rate limiting.

### 3.1 Cache-Aside Pattern (Most Common)

```js
import { createClient } from 'redis';

const redis = createClient({ url: process.env.REDIS_URL });
await redis.connect();

async function getUserProfile(userId) {
  const cacheKey = `user:profile:${userId}`;

  // 1. Check cache first
  const cached = await redis.get(cacheKey);
  if (cached) return JSON.parse(cached);

  // 2. Cache miss -> query DB
  const { rows } = await pool.query('SELECT id, name, avatar FROM users WHERE id = $1', [userId]);
  if (!rows[0]) return null;

  // 3. Populate cache with TTL (Time-To-Live)
  await redis.set(cacheKey, JSON.stringify(rows[0]), { EX: 300 }); // 5 minutes
  return rows[0];
}
```

### 3.2 Cache Invalidation & Stampede Protection
- **Invalidate on write:** When a user updates their profile, call `await redis.del(\`user:profile:\${userId}\`)`.
- **Add jitter to TTLs:** If 10,000 keys expire at the exact same second, all requests hit the DB simultaneously (cache stampede). Add random jitter (`300 + Math.floor(Math.random() * 60)`).
