import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";

test("local server returns the aquarium page", async (context) => {
  const server = spawn(process.execPath, ["scripts/serve.mjs"], {
    cwd: process.cwd(),
    stdio: ["ignore", "pipe", "pipe"],
  });

  context.after(() => server.kill());

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Server did not start in time")), 3000);
    server.once("error", reject);
    server.stdout.on("data", (chunk) => {
      if (!chunk.toString().includes("http://127.0.0.1:4173")) return;
      clearTimeout(timeout);
      resolve();
    });
  });

  const response = await fetch("http://127.0.0.1:4173/");
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/html/);
  assert.match(html, /404 Aquarium/);
  assert.match(html, /id="scene-host"/);
  assert.match(html, /id="control-panel"/);
  assert.match(html, /id="aquarium-panel"/);
  assert.match(html, /id="resident-dock-count"/);
  assert.match(html, /id="feed-button"/);
  assert.match(html, /id="pulse-button"/);

  const resources = ["/vendor/pixi.min.js", "/ecosystem.js", "/aquarium-scene.js", "/script.js"];
  for (const resource of resources) {
    const asset = await fetch(`http://127.0.0.1:4173${resource}`);
    assert.equal(asset.status, 200, `${resource} should be available`);
    assert.match(asset.headers.get("content-type"), /^text\/javascript/, `${resource} should be JavaScript`);
    assert.ok((await asset.text()).length > 100, `${resource} should not be empty`);
  }
});
