// watchdog
(() => {
  "use strict";
  const Native = window.WebSocket;
  if (!Native || window.__surrealWisp) return;

  const live = { sockets: new Set(), lastIn: performance.now(), resets: 0 };

  const isWisp = (url) => {
    try { return new URL(String(url), location.href).pathname.startsWith("/wisp"); }
    catch (e) { return false; }
  };

  function Watched(url, protocols) {
    const ws = protocols === undefined ? new Native(url) : new Native(url, protocols);
    if (isWisp(url)) {
      live.sockets.add(ws);
      const seen = () => { live.lastIn = performance.now(); };
      ws.addEventListener("open", seen);
      ws.addEventListener("message", seen);
      ws.addEventListener("close", () => live.sockets.delete(ws));
    }
    return ws;
  }
  Watched.prototype = Native.prototype;
  for (const key of ["CONNECTING", "OPEN", "CLOSING", "CLOSED"]) Watched[key] = Native[key];
  window.WebSocket = Watched;

  // reset
  live.reset = (why) => {
    live.resets += 1;
    console.warn("[search] Wisp connection went silent; reconnecting.", why || "");
    for (const ws of live.sockets) {
      try { ws.close(); } catch (e) {
        // closing
      }
    }
    live.sockets.clear();
  };

  window.__surrealWisp = live;
})();
