/* Suivi FPGC v2 — numéro de version discret en bas à droite des widgets repris de la v1 (remplace commun/version.js
   de la v1). Utilise : Socle.VERSION. */
(function () {
  "use strict";
  const poser = () => {
    const e = document.createElement("div");
    e.className = "pied-version";
    e.textContent = `v${window.Socle ? Socle.VERSION : "?"}`;
    e.setAttribute("aria-hidden", "true");
    e.style.cssText = "position:fixed;right:6px;bottom:4px;font:10px/1 sans-serif;color:#666;opacity:.55;pointer-events:none;z-index:1;";
    document.body.appendChild(e);
    const style = document.createElement("style");
    style.textContent = "@media print { .pied-version { display: none; } }";
    document.head.appendChild(style);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", poser);
  else poser();
  window.VERSION_FPGC = window.Socle ? Socle.VERSION : "";
})();
