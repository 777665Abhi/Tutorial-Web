---
title: "Async Patterns, Concurrency & Workers"
description: "Promises, async/await pitfalls, Promise combinators, worker_threads vs cluster vs child_process."
---

## 1. Compare `Promise.all`, `Promise.allSettled`, `Promise.race`, and `Promise.any`.
- **`Promise.all(promises)`**: Resolves when *all* fulfill; **rejects immediately** on the first rejection (fail-fast).
- **`Promise.allSettled(promises)`**: Always resolves with an array of `{ status: 'fulfilled', value }` or `{ status: 'rejected', reason }`. Best for batch operations where partial failures are acceptable.
- **`Promise.race(promises)`**: Settles as soon as the *first* promise settles (fulfilled or rejected). Commonly used for timeouts.
- **`Promise.any(promises)`**: Resolves with the *first fulfilled* promise; rejects with `AggregateError` only if *all* reject.

## 2. How do you avoid blocking the Event Loop?
1. Never use `*Sync` methods (`fs.readFileSync`, `crypto.pbkdf2Sync`) inside request handlers.
2. Avoid `JSON.parse()` / `JSON.stringify()` on massive payloads on the main thread; stream JSON or offload to a worker.
3. Avoid catastrophic backtracking in Regular Expressions (ReDoS) — validate regex complexity or use safe parsers.
4. Offload CPU-intensive tasks (image processing, PDF generation, heavy crypto) to **`worker_threads`** or a background job queue.

## 3. Compare `cluster`, `worker_threads`, and `child_process`.
| Feature | `cluster` | `worker_threads` | `child_process` |
| :--- | :--- | :--- | :--- |
| **Architecture** | Multiple Node processes | Multiple threads in 1 process | Separate OS process |
| **Memory** | Isolated V8 heap per process | Isolated V8 per thread, **can share** `SharedArrayBuffer` | Completely isolated |
| **Port Sharing** | Shares the same TCP port | Does not share ports directly | Independent |
| **Best Use Case** | Scaling HTTP server across CPU cores | CPU-bound JS/Wasm computation | Running external binaries (`ffmpeg`, Python) |

## 4. How do you cancel an in-flight async operation in Node.js?
Use **`AbortController`** and pass `controller.signal` to `fetch()`, `fs.readFile()`, `timers/promises`, or `EventEmitter` listeners.

```js
const controller = new AbortController();
setTimeout(() => controller.abort(), 2000);

await fetch('https://api.example.com/data', { signal: controller.signal });
```

## 5. What happens on `unhandledRejection` and `uncaughtException`?
In modern Node.js (v15+), an unhandled Promise rejection terminates the process by default. You should log the error, perform graceful cleanup, and let your process manager (PM2/Kubernetes) restart the container—never swallow `uncaughtException` and keep running in an unknown, corrupted state.
