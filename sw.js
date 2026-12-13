importScripts("/uv/dist/uv.bundle.js");
importScripts("/uv/dist/uv.config.js");
importScripts("/uv/dist/uv.sw.js");

const uv = new UVServiceWorker();
self.addEventListener("fetch", (event) => {
  event.respondWith(uv.fetch(event));
});