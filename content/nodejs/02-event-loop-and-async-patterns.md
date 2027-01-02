---
title: "Module 2: Event Loop & Asynchronous Patterns"
description: "Master the Node.js Event Loop phases, microtasks vs macrotasks, Promises, async/await, AbortController, and EventEmitter."
---

Every performance bug and race condition in Node.js comes down to misunderstanding **how asynchronous code is scheduled**. Mastering the Event Loop is the single highest-leverage skill for Node.js interviews and production debugging.

---

## Part 1 — The Event Loop Explained

### 1.1 Phases of the Event Loop

Each iteration ("tick") of the libuv Event Loop moves through six main phases in order:

1. **Timers** — executes callbacks scheduled by `setTimeout()` and `setInterval()`.
2. **Pending Callbacks** — executes I/O callbacks deferred to the next loop iteration (e.g., TCP errors).
3. **Idle, Prepare** — internal libuv housekeeping.
4. **Poll** — retrieves new I/O events (incoming HTTP requests, file reads) and executes their callbacks. If the queue is empty, Node may block here waiting for I/O.
5. **Check** — executes `setImmediate()` callbacks.
6. **Close Callbacks** — executes cleanup handlers like `socket.on('close', ...)`.

### 1.2 Microtasks vs Macrotasks (Priority Order)

Between **every** phase transition, Node drains two high-priority queues:
1. **`process.nextTick()` queue** (highest priority — runs before any Promise microtask).
2. **Promise Microtask queue** (`Promise.then`, `await`, `queueMicrotask`).

```js
console.log('1: sync start');

setTimeout(() => console.log('5: setTimeout (timers phase)'), 0);
setImmediate(() => console.log('6: setImmediate (check phase)'));

Promise.resolve().then(() => console.log('4: Promise microtask'));
process.nextTick(() => console.log('3: process.nextTick'));

console.log('2: sync end');
```

**Output order:**
`1` → `2` → `3` → `4` → `5` (or `6`, depending on I/O context). Inside an I/O callback (like `fs.readFile`), `setImmediate` **always** runs before `setTimeout(..., 0)` because the Poll phase transitions directly into Check.

> **Warning:** Recursive `process.nextTick()` starves the Event Loop because it keeps draining before I/O can ever run. Prefer `setImmediate()` when deferring work to the next tick.

---

## Part 2 — Promises, `async/await` & Concurrency

### 2.1 Sequential vs Parallel Execution

A common mistake is accidentally serializing independent I/O calls with `await`:

```js
// SLOW: waits for user, then orders, then notifications sequentially
const user = await getUser(id);
const orders = await getOrders(id);
const notifications = await getNotifications(id);

// FAST: runs all three concurrently
const [user, orders, notifications] = await Promise.all([
  getUser(id),
  getOrders(id),
  getNotifications(id),
]);
```

### 2.2 Choosing the Right Promise Combinator

| Method | Behavior on Rejection | Best Use Case |
| :--- | :--- | :--- |
| `Promise.all()` | Rejects immediately if **any** fails | All results required to proceed |
| `Promise.allSettled()` | Never rejects; returns `{ status, value \| reason }` | Batch jobs, partial success allowed |
| `Promise.race()` | Settles with the **first** settled promise | Implementing timeouts |
| `Promise.any()` | Resolves with the **first fulfilled** promise | Redundant mirrors/fallbacks |

---

## Part 3 — Timeouts, Cancellation (`AbortController`), and Events

### 3.1 Cancelling Slow Requests with `AbortController`

Never leave external `fetch` or DB calls hanging forever.

```js
async function fetchWithTimeout(url, ms = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}
```

### 3.2 `EventEmitter` Pattern

Many core Node APIs (`http.Server`, `fs.ReadStream`, `process`) inherit from `EventEmitter`.

```js
import { EventEmitter } from 'node:events';

class OrderService extends EventEmitter {
  placeOrder(order) {
    // Business logic...
    this.emit('order:created', order);
  }
}

const orders = new OrderService();
orders.on('order:created', (order) => {
  console.log('Send confirmation email for:', order.id);
});

// Always attach an 'error' listener to EventEmitters, otherwise an emitted 'error' crashes the process!
orders.on('error', (err) => console.error('OrderService error:', err));
```
