---
title: "Databases, ORMs & Redis Caching"
description: "Connection pooling, ACID transactions, N+1 queries, SQL indexing, MongoDB design, and Redis caching patterns."
---

## 1. Why is database connection pooling critical in Node.js?
Creating a fresh TCP + TLS + auth handshake per request adds 20–50 ms of latency and quickly exhausts the database's `max_connections` limit under load. A **connection pool** keeps a bounded set of warm connections (e.g., `max: 10–20` per Node instance) and queues or reuses them across concurrent async requests.

## 2. What is the N+1 query problem and how do you fix it?
You run **1** query to fetch `N` parent records (e.g., 50 orders), and then inside a loop run **`N` separate queries** to fetch each order's user—totaling 51 queries.
- **Fix in SQL/ORMs:** Use `JOIN`, Prisma `include`, or batch IDs with `WHERE id = ANY($1)`.
- **Fix in GraphQL:** Use **DataLoader** to batch and deduplicate per-request lookups.

## 3. When should you embed vs reference data in MongoDB?
- **Embed:** One-to-few relationships, data always read together, and bounded size (e.g., order items, user address). Avoids extra round-trips.
- **Reference:** One-to-many with unbounded growth (e.g., millions of logs/comments), or many-to-many data updated independently (e.g., authors referenced by many posts). Remember MongoDB has a **16 MB** document size limit.

## 4. Explain Redis caching patterns: Cache-Aside vs Write-Through.
- **Cache-Aside (Lazy Loading):** App checks Redis first -> on miss, queries DB -> writes to Redis with a TTL -> returns data. Simple and resilient if Redis goes down, though the first read is a miss.
- **Write-Through:** App writes to Redis and DB synchronously on every write. Cache is always warm and consistent, but adds write latency and caches data that may never be read.

## 5. What is a Cache Stampede (Thundering Herd) and how do you prevent it?
When a popular cached key expires, hundreds of concurrent requests miss Redis at the same millisecond and slam the database simultaneously.
**Mitigations:**
1. **TTL Jitter:** Add random seconds to the TTL so keys don't expire together.
2. **Mutex / Singleflight Lock:** Only one request recomputes the cache while others wait briefly or serve stale data.
3. **Background Refresh:** Refresh hot keys before they expire.
