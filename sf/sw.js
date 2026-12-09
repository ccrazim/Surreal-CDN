importScripts("./controller.sw.js");

// paths
const SCOPE = new URL("./", self.location).pathname;
const PROXY_PREFIX = SCOPE + "~/sj/";
const APP_PAGE = SCOPE + "app.html";
const APP_SOURCE = new URL("./app.txt", self.location).href;
const REVIVE_WAIT_MS = 6000;
const REVIVE_POLL_MS = 25;
const REVIVE_PING_MS = 500;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

addEventListener("install", () => self.skipWaiting());
addEventListener("activate", (event) => event.waitUntil(clients.claim()));

// page
async function appPage(request) {
  const response = await fetch(APP_SOURCE, { cache: "no-cache" });
  return new Response(response.body, {
    status: response.status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}

// stuck
const stuckPage = () => `<!doctype html>
<meta charset="utf-8"><title></title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:16px sans-serif">
<p>Search is still starting. Press reload.</p>`;

// wake
async function askRevive() {
  const pages = await clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const page of pages) page.postMessage({ $controller$swrevive: {} });
}

async function routeAfterRevive(event) {
  for (let waited = 0; waited < REVIVE_WAIT_MS; waited += REVIVE_POLL_MS) {
    if ($scramjetController.shouldRoute(event)) return $scramjetController.route(event);
    if (waited % REVIVE_PING_MS === 0) askRevive().catch(() => {});
    await sleep(REVIVE_POLL_MS);
  }
  if (event.request.mode === "navigate") {
    return new Response(stuckPage(), {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
  return new Response("Search is still starting. Press reload.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" }
  });
}

// errors
const ERROR_PREFIX = "Internal Service Worker Error: ";
const errorPage = (message) => `<!doctype html>
<meta charset="utf-8"><title></title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:16px sans-serif;text-align:center;padding:0 24px;box-sizing:border-box">
<p>${message.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c])}</p>
<script>addEventListener("online", () => location.reload());</script>`;

async function friendly(event, response) {
  if (response.status !== 500 || event.request.mode !== "navigate") return response;
  if (response.headers.get("Content-Type") !== "text/plain;charset=UTF-8") return response;
  let text = "";
  try { text = await response.clone().text(); } catch (e) { return response; }
  if (!text.startsWith(ERROR_PREFIX)) return response;
  const message = text.slice(ERROR_PREFIX.length).replace(/^TypeError: /, "");
  return new Response(errorPage(message), {
    status: 502,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
  });
}

addEventListener("fetch", (event) => {
  const path = new URL(event.request.url).pathname;
  if (path === APP_PAGE) {
    event.respondWith(appPage(event.request));
  } else if ($scramjetController.shouldRoute(event)) {
    event.respondWith($scramjetController.route(event).then((r) => friendly(event, r)));
  } else if (path.startsWith(PROXY_PREFIX)) {
    event.respondWith(routeAfterRevive(event).then((r) => friendly(event, r)));
  }
});
