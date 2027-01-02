---
title: "Module 1: JavaScript & Node.js Fundamentals"
description: "V8, CommonJS vs ESM, global objects, Buffers, Streams, and the core built-in modules every Node.js developer must know."
---

Node.js is a JavaScript runtime built on Chrome's **V8** engine and the **libuv** C++ library. It lets you run JavaScript outside the browser—powering REST APIs, real-time backends, CLI tools, and microservices.

Unlike browser JavaScript, Node.js has no `window` or `document`. Instead, it gives you direct access to the operating system: files, network sockets, child processes, and environment variables.

---

## Part 1 — Runtime Architecture & Module Systems

### 1.1 V8, libuv, and Why Node.js Is Fast

Node.js combines three layers:
1. **Your JS/TS Code + Node Standard Library** (`fs`, `http`, `crypto`, `path`)
2. **V8 Engine** — compiles JavaScript to native machine code and manages the heap/garbage collector.
3. **libuv** — provides the **Event Loop** and a thread pool (default 4 threads via `UV_THREADPOOL_SIZE`) for OS-level async I/O, DNS lookups, and file system operations.

> **Key Rule:** Your JavaScript runs on a **single main thread**, while I/O operations are offloaded to the OS kernel or libuv's thread pool. Never block that main thread with heavy synchronous CPU work.

---

### 1.2 CommonJS (`require`) vs ES Modules (`import`)

Node.js supports two module systems:

```js
// CommonJS (CJS) — synchronous, dynamic, traditional Node default
const fs = require('node:fs');
const { readFile } = require('node:fs/promises');

module.exports = { myHelper };
```

```js
// ES Modules (ESM) — static, async-capable, modern standard ("type": "module" in package.json or .mjs)
import fs from 'node:fs';
import { readFile } from 'node:fs/promises';

export function myHelper() {}
```

| Feature | CommonJS (`require`) | ES Modules (`import`) |
| :--- | :--- | :--- |
| **Loading** | Synchronous at runtime | Asynchronous, statically analyzed |
| **Tree-shaking** | Hard | Supported by bundlers |
| **Top-level `await`** | Not supported | Supported |
| **`__dirname` / `__filename`** | Available globally | Use `import.meta.dirname` (Node 20.11+) or `fileURLToPath` |

Always prefix built-in imports with `node:` (e.g., `import path from 'node:path'`) so it is obvious you are importing a core module and not a third-party npm package.

---

## Part 2 — Core Built-in Modules

### 2.1 `process` and Environment Configuration

```js
// Read environment variables safely with defaults
const PORT = Number(process.env.PORT ?? 3000);
const NODE_ENV = process.env.NODE_ENV ?? 'development';

console.log(`PID: ${process.pid}, Node: ${process.version}, Env: ${NODE_ENV}`);

// Graceful exit codes: 0 = success, non-zero = failure
if (!process.env.DATABASE_URL) {
  console.error('Missing DATABASE_URL');
  process.exit(1);
}
```

### 2.2 `path` and `fs/promises`

Never concatenate file paths with `'/'` or `'\\'`—use `path.join` or `path.resolve` so your code works on both Linux containers and Windows.

```js
import path from 'node:path';
import { readFile, writeFile, mkdir } from 'node:fs/promises';

async function saveReport(filename, data) {
  const dir = path.resolve(process.cwd(), 'reports');
  await mkdir(dir, { recursive: true });

  const filePath = path.join(dir, filename);
  await writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');

  const raw = await readFile(filePath, 'utf8');
  return JSON.parse(raw);
}
```

---

## Part 3 — Buffers and Streams

### 3.1 `Buffer` (Raw Binary Data)

JavaScript strings are UTF-16, whereas network sockets and files deal in raw bytes. `Buffer` represents a fixed-size chunk of memory allocated outside the V8 JavaScript heap.

```js
const buf = Buffer.from('Hello Node', 'utf8');
console.log(buf);                 // <Buffer 48 65 6c 6c 6f 20 4e 6f 64 65>
console.log(buf.toString('hex')); // 48656c6c6f204e6f6465
console.log(buf.length);          // 10 bytes
```

### 3.2 Streams & `pipeline` (Handling Large Data)

Reading a 2 GB file with `fs.readFile()` loads all 2 GB into RAM at once and crashes your server. **Streams** process data chunk-by-chunk with constant memory usage.

```js
import { createReadStream, createWriteStream } from 'node:fs';
import { createGzip } from 'node:zlib';
import { pipeline } from 'node:stream/promises';

// Compresses a large file with automatic backpressure and error cleanup
async function compressFile(inputPath, outputPath) {
  await pipeline(
    createReadStream(inputPath),
    createGzip(),
    createWriteStream(outputPath)
  );
}
```

**Why `stream.pipeline()` instead of `.pipe()`?**
`.pipe()` does **not** forward errors or close streams when one step fails, causing memory and file-descriptor leaks. `pipeline()` handles backpressure, error propagation, and cleanup automatically.
