---
title: "Module 6: Scaling, Queues & Real-Time"
description: "Scale Node.js across CPU cores with cluster and worker_threads, offload background jobs with BullMQ, and build WebSocket real-time systems."
---

A single Node.js process uses **one CPU core**. Modern servers have 4–64 cores, and real-world apps need background job processing, real-time messaging, and zero-downtime deployments.

---

## Part 1 — Multi-Core Scaling: `cluster` vs `worker_threads`

| Tool | What it Spawns | Memory | Best For |
| :--- | :--- | :--- | :--- |
| **`cluster` / PM2 / K8s replicas** | Separate OS processes sharing a port | Separate V8 heap per process | Scaling HTTP servers across all CPU cores |
| **`worker_threads`** | Threads inside the same process | Can share memory (`SharedArrayBuffer`) | Heavy CPU work (image resizing, crypto, PDF/CSV parsing) |
| **`child_process`** | External OS commands/binaries | Separate OS process | Running `ffmpeg`, Python scripts, CLI tools |

```js
// Offloading CPU-heavy work to a Worker Thread
import { Worker } from 'node:worker_threads';

export function runHeavyTask(payload) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./heavy-worker.js', import.meta.url), {
      workerData: payload,
    });
    worker.on('message', resolve);
    worker.on('error', reject);
    worker.on('exit', (code) => {
      if (code !== 0) reject(new Error(`Worker exited with code ${code}`));
    });
  });
}
```

---

## Part 2 — Background Job Queues (BullMQ)

Never make an HTTP request wait for slow tasks like sending emails, generating invoices, pushing FCM notifications, or transcoding video. Push a job to a **Redis-backed queue** and return `202 Accepted` immediately.

```js
import { Queue, Worker } from 'bullmq';

const connection = { host: '127.0.0.1', port: 6379 };

// Producer (in your API server)
export const emailQueue = new Queue('emails', { connection });
await emailQueue.add(
  'welcome-email',
  { userId: 'u_123', email: 'user@example.com' },
  { attempts: 3, backoff: { type: 'exponential', delay: 2000 } }
);

// Consumer (in a separate worker process)
const worker = new Worker(
  'emails',
  async (job) => {
    await sendWelcomeEmail(job.data.email);
  },
  { connection, concurrency: 5 }
);
```

---

## Part 3 — Real-Time with WebSockets

For chat, live order tracking, or collaborative dashboards, WebSockets keep a persistent, full-duplex TCP connection open.

- **Single instance:** `ws` or `socket.io` works out of the box.
- **Multiple instances (scaled):** Connect Socket.io instances using the **Redis Pub/Sub Adapter** so a message emitted on Server A reaches a mobile client connected to Server B.

---

## Part 4 — Graceful Shutdown (`SIGTERM`)

When Kubernetes or Docker restarts a container, it sends `SIGTERM`. If you exit immediately, in-flight HTTP requests and DB transactions are dropped.

```js
function setupGracefulShutdown(server, pool, redis) {
  const shutdown = async (signal) => {
    console.log(`Received ${signal}. Closing server gracefully...`);
    server.close(async () => {
      await pool.end();
      await redis.quit();
      process.exit(0);
    });

    // Force exit if connections hang too long
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
```
