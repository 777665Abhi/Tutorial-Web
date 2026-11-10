# TechMastery - Coding Practice & Tutorials

This is a modern learning platform built with **Next.js**. The project uses Next.js Server Components to read Markdown files dynamically from the local file system.

## 1. Start the Application (Next.js)
The frontend provides the premium UI and fetches markdown content directly using `gray-matter`. It runs on **Port 3000**.

Open a terminal and run the following commands:

```bash
# Ensure you are in the root directory (d:\AB\Tutorial)
cd d:\AB\Tutorial

# Install dependencies (only needed the first time)
npm install

# Start the frontend server
npm run dev
```
*You should see a message indicating it started on `http://localhost:3000`*

## 2. View the App
Once the server is running, open your web browser and navigate to:
**http://localhost:3000**

---

## Troubleshooting: "Port 3000 is in use" or "500 Internal Server Error"

If your Next.js server crashes, gets stuck loading, or says "EPERM: operation not permitted", it means your `.next` cache is corrupted and a hidden Node process is locking it. 

To fix it manually, run these exact commands in your terminal:

```powershell
# 1. forcefully kill all hidden node processes (this releases the file locks and frees port 3000)
taskkill /F /IM node.exe

# 2. Delete the corrupted Next.js cache folder
Remove-Item -Path d:\AB\Tutorial\.next -Recurse -Force

# 3. You can now start the Application normally again!
```
