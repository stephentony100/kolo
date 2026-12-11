// Run in the page before each still of the real app (kolo-walkthrough-16x9.mp4). Hides the local-only chrome: the
// DevBar (the dark bar that starts with "local fork") and Next's dev indicator. The app source stays untouched.
(() => {
  const bar = [...document.querySelectorAll("span")].find((s) => s.textContent === "local fork");
  if (bar) bar.parentElement.style.display = "none";
  if (!document.getElementById("khide")) {
    const s = document.createElement("style");
    s.id = "khide";
    s.textContent = "nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important; }";
    document.head.appendChild(s);
  }
  return Boolean(bar);
})()
