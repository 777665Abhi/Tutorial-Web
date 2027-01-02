---
title: "Scaling, Microservices & Message Queues"
description: "Horizontal scaling, sticky sessions, BullMQ/Kafka queues, Dead-Letter Queues, circuit breakers, and graceful shutdown."
---

## 1. How do you scale a Node.js backend to handle 10x traffic?
1. **Stateless App Tier:** Keep no user state in Node memory (store sessions/cache in Redis) so you can horizontally scale containers behind a Load Balancer (Nginx / AWS ALB).
2. **Multi-Core Utilization:** Run 1 Node process per vCPU (via Kubernetes pod replicas, PM2 cluster mode, or Node `cluster`).
3. **Database Scaling:** Add indexes, read replicas for read-heavy endpoints, and Redis caching for hot data.
4. **Async Offloading:** Move slow work (emails, video/image processing, webhooks) to background workers via queues.

## 2. Why do WebSockets need Sticky Sessions or Redis Pub/Sub when scaled?
- With HTTP polling/long-polling (like Socket.io initial handshake), requests must hit the same instance (**sticky sessions**) during the handshake.
- Once connected, if User A is connected to **Server 1** and User B is connected to **Server 2**, Server 1 cannot directly emit to User B. A **Redis Pub/Sub adapter** broadcasts events across all Node instances so every connected client receives them.

## 3. Why use a Message Queue (BullMQ / RabbitMQ / Kafka) and what is a Dead-Letter Queue (DLQ)?
Queues decouple producers from consumers, absorb traffic spikes (load leveling), and provide automatic retries with exponential backoff.

A **Dead-Letter Queue (DLQ)** holds messages that repeatedly failed after max retries (e.g., malformed payload or downstream outage) so they don't block the main queue and can be inspected or replayed later.

## 4. What is the Circuit Breaker pattern?
If a downstream payment or third-party API is timing out, continuing to wait 10s per request exhausts your Node server's connections and memory. A **Circuit Breaker** tracks failure rates:
- **Closed:** Requests flow normally.
- **Open:** After threshold failures, fail fast immediately (return cached fallback or `503`) without calling the broken service.
- **Half-Open:** After a cooldown, allow a few probe requests; if they succeed, close the circuit.

## 5. Why is Graceful Shutdown (`SIGTERM`) important in Docker/Kubernetes?
When Kubernetes scales down or deploys a new version, it sends `SIGTERM`. Without a handler, active HTTP requests and DB transactions are severed mid-flight. A graceful shutdown stops accepting new connections (`server.close()`), finishes in-flight requests, closes DB/Redis pools cleanly, and exits with `0` before the `SIGKILL` timeout.
