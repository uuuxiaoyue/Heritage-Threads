const page = new URLSearchParams(location.search).get("view") || "overview";
const destinations = { gotoOverview: "overview", gotoAtlas: "explore", gotoExchange: "exchange" };
for (const [id, destination] of Object.entries(destinations)) {
  document.getElementById(id)?.addEventListener("click", (event) => {
    if (window.parent === window) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.parent.postMessage({ type: "heritage:navigate", page: destination }, location.origin);
  }, true);
}
document.getElementById("gotoExchange").onclick = () => { enterAtlas(); switchExplore(3); };
window.addEventListener("heritage:ready", () => {
  if (page === "overview") overviewPage();
  else {
    document.getElementById("atlasTitle").textContent = page === "exchange" ? "文明互鉴" : "万象探索";
    enterAtlas(); switchExplore(page === "exchange" ? 3 : 0);
  }
  for (const [id, destination] of Object.entries(destinations))
    document.getElementById(id)?.setAttribute("aria-pressed", String(page === destination));
});
