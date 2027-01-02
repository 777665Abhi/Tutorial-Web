---
title: "Node.js Architecture & Event Loop"
description: "V8, libuv, Event Loop phases, process.nextTick vs setImmediate, and Streams with backpressure."
---

## 1. Is Node.js truly single-threaded?
**No—only your JavaScript execution is single-threaded.** Node.js itself is multi-threaded underneath:
- **Main Thread:** Runs V8 (your JS code) and the **libuv Event Loop**.
- **libuv Thread Pool:** Default 4 threads (`UV_THREADPOOL_SIZE`, max 1024) used for tasks the OS doesn't handle asynchronously—such as `fs` file I/O, `dns.lookup()`, `crypto` (pbkdf2/scrypt), and `zlib` compression.
- **OS Kernel Async I/O:** Network sockets (`http`, `net`) use OS-level non-blocking primitives (`epoll` on Linux, `kqueue` on macOS, `IOCP` on Windows) without consuming thread pool threads.

## 2. Explain the phases of the Node.js Event Loop.
Each tick cycles through:
1. **Timers:** `setTimeout` and `setInterval` callbacks whose threshold has elapsed.
2. **Pending Callbacks:** Deferred I/O callbacks (e.g., TCP connection errors).
3. **Idle, Prepare:** Internal libuv setup.
4. **Poll:** Retrieves new I/O events and executes their callbacks; may block here waiting for I/O if no timers/immediates are due.
5. **Check:** Executes `setImmediate()` callbacks.
6. **Close Callbacks:** Executes close events (e.g., `socket.on('close', ...)`).

## 3. What is the difference between `process.nextTick()`, `Promise.then()`, and `setImmediate()`?
- **`process.nextTick()`** runs **immediately** after the current operation completes, *before* the Event Loop moves to the next phase and *before* Promise microtasks.
- **`Promise.then()` / `queueMicrotask()`** runs in the microtask queue right after `nextTick` drains, also before the next Event Loop phase.
- **`setImmediate()`** runs in the **Check** phase of the Event Loop (after Poll).

```js
setImmediate(() => console.log('3: setImmediate'));
Promise.resolve().then(() => console.log('2: Promise'));
process.nextTick(() => console.log('1: nextTick'));
```

**Interview trap:** Calling `process.nextTick()` recursively starves the Event Loop because I/O in the Poll phase never gets a chance to run. Use `setImmediate()` when you want to yield to I/O.

## 4. What are Streams and what is Backpressure?
Streams process data in small chunks instead of loading entire files/payloads into RAM. There are four types: **Readable**, **Writable**, **Duplex**, and **Transform**.

**Backpressure** happens when a fast Readable stream produces data faster than a slow Writable stream (e.g., disk or slow network client) can consume it. Without backpressure, Node buffers chunks in memory until the process crashes with Out-Of-Memory (OOM).

```js
import { pipeline } from 'node:stream/promises';
import { createReadStream, createWriteStream } from 'node:fs';

// pipeline() automatically pauses the Readable when Writable's internal buffer is full
await pipeline(createReadStream('big.csv'), createWriteStream('copy.csv'));
```

## 5. What is the difference between `Buffer` and a JavaScript `String`?
- A `String` is UTF-16 encoded and lives inside the V8 JavaScript heap.
- A `Buffer` represents raw fixed-size binary bytes allocated **outside** the V8 heap (off-heap C++ memory), making it efficient for TCP streams, file I/O, and cryptography without GC overhead.
