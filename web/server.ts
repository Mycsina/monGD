import { statSync } from "node:fs";
import { join, extname } from "node:path";

const PORT = Number(process.env.PORT ?? 4173);
const PUBLIC_DIR = join(import.meta.dir, "public");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".map": "application/json; charset=utf-8",
};

const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  async fetch(req) {
    const url = new URL(req.url);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.includes("..")) {
      return new Response("Bad Request", { status: 400 });
    }
    let filePath = join(PUBLIC_DIR, pathname);
    try {
      const info = statSync(filePath);
      if (info.isDirectory()) {
        if (!pathname.endsWith("/")) {
          return new Response(null, { status: 301, headers: { Location: pathname + "/" + url.search } });
        }
        filePath = join(filePath, "index.html");
      }
    } catch {
      return new Response("Not Found", { status: 404 });
    }
    const file = Bun.file(filePath);
    if (!(await file.exists())) {
      return new Response("Not Found", { status: 404 });
    }
    const ext = extname(filePath).toLowerCase();
    return new Response(file, {
      headers: {
        "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream",
        "Cache-Control": "no-cache",
      },
    });
  },
});

console.log(`monGD server listening on http://127.0.0.1:${server.port}`);
