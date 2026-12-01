/* SiteReport Web — boot */

(async function () {
  // Apply saved language (default: French) incl. RTL direction.
  Lang.set(Lang.current);
  App.applyI18n();
  App.init();

  // Ask the browser to never evict our data under storage pressure.
  // (Without this, iOS may wipe IndexedDB of little-used web apps.)
  if (navigator.storage && navigator.storage.persist) {
    try { await navigator.storage.persist(); } catch (e) {}
  }

  await DB.open();
  App.route();

  // Service worker only registers over HTTPS/localhost — on plain LAN
  // HTTP it silently skips (app still works while the server runs).
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    try { await navigator.serviceWorker.register("sw.js"); } catch (e) {}
  }
})();
