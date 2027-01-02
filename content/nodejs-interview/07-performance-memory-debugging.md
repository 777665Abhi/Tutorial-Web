---
title: "Performance, Memory & Debugging"
description: "Diagnosing Node.js memory leaks, V8 garbage collection, heap snapshots, Event Loop lag, and CPU flamegraphs."
---

## 1. What are the most common causes of Memory Leaks in Node.js?
1. **Unbounded global/module caches:** Storing objects in a `Map` or array without a max size (LRU) or TTL.
2. **Dangling EventEmitter listeners:** Adding `.on()` listeners per request without `.off()` or `.once()` (triggers `MaxListenersExceededWarning`).
3. **Unclosed timers or streams:** `setInterval` or streams that are never destroyed on error/abort.
4. **Closures retaining large scopes:** A small callback holding a reference to a huge `req` or `Buffer` object.

## 2. How do you debug a Memory Leak in production or staging?
1. Monitor `process.memoryUsage().heapUsed` and `rss` over time—a sawtooth pattern is normal GC; a steadily climbing floor is a leak.
2. Capture **Heap Snapshots** (`node --inspect` + Chrome DevTools, or `v8.writeHeapSnapshot()`).
3. Take Snapshot A, run load, take Snapshot B, and use **"Comparison"** view to inspect objects with positive `# Delta` and check their **Retainers** tree.

## 3. How does V8 Garbage Collection work?
V8 splits the heap into:
- **New Space (Young Generation):** Small, short-lived objects (request DTOs). Collected very fast using **Scavenge** (copying live objects).
- **Old Space (Old Generation):** Objects that survive multiple scavenges. Collected by **Mark-Sweep-Compact**, which can cause brief stop-the-world pauses if the heap grows too large.

## 4. How do you measure and debug Event Loop Lag?
Use `monitorEventLoopDelay()` from `node:perf_hooks` to expose a Prometheus/metrics histogram of event loop delay. If lag spikes above ~50 ms, capture a **CPU Profile** (`node --cpu-prof` or `clinic.js flame`) to find the synchronous function (e.g., giant `JSON.parse`, regex, or sync crypto) hogging the main thread.

## 5. What is `NODE_ENV=production` and why does it matter for performance?
Setting `NODE_ENV=production` tells frameworks like Express to cache compiled templates, skip verbose dev error stacks, and optimize internal middleware paths—often improving throughput by **2–3x** compared to running in `development` mode.
