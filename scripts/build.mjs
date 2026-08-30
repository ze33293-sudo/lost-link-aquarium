import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const client = path.join(dist, "client");
const server = path.join(dist, "server");

const publicFiles = [
  "index.html",
  "styles.css",
  "core.js",
  "ecosystem.js",
  "aquarium-scene.js",
  "script.js",
];

await rm(dist, { recursive: true, force: true });
await mkdir(client, { recursive: true });
await mkdir(server, { recursive: true });

await Promise.all(publicFiles.map((file) => cp(path.join(root, file), path.join(client, file))));
await cp(path.join(root, "vendor"), path.join(client, "vendor"), { recursive: true });

await writeFile(path.join(client, "_headers"), `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()

/vendor/*
  Cache-Control: public, max-age=31536000, immutable
`, "utf8");

await writeFile(path.join(server, "index.js"), `function withSecurityHeaders(response) {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request, env) {
    if (!env?.ASSETS) return new Response("Static assets unavailable", { status: 503 });
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    const url = new URL(request.url);
    const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
    const assetUrl = new URL(pathname, url);
    assetUrl.search = url.search;
    let response = await env.ASSETS.fetch(new Request(assetUrl, request));

    if (response.status === 404 && !pathname.split("/").pop().includes(".")) {
      response = await env.ASSETS.fetch(new Request(new URL("/index.html", url), request));
    }

    return withSecurityHeaders(response);
  },
};
`, "utf8");

console.log(`Built static deployment in ${dist}`);
