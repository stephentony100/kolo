// Init script for recording the real app (app-walkthrough-16x9.mp4). Loaded with agent-browser --init-script, so the
// app source stays untouched. It hides the local-only chrome (the DevBar and Next's dev indicator) and adds a caption
// bar plus a provenance label, driven from the recorder with window.__cap(text, label).
(() => {
  const css = `
    /* DevBar (web/src/components/DevBar.tsx): the only element with this dark bar class */
    div.bg-\\[\\#0b0f2e\\].text-xs.py-1\\.5 { display: none !important; }
    nextjs-portal, [data-nextjs-toast], #__next-build-watcher { display: none !important; }
    #kcap { position: fixed; left: 56px; bottom: 52px; z-index: 2147483647; max-width: 1360px; padding: 22px 32px; border-radius: 22px;
      background: rgb(15 19 48 / 0.9); color: #fff; font: 600 46px/1.18 Geist, "Geist Fallback", system-ui, sans-serif; letter-spacing: -0.03em;
      box-shadow: 0 20px 60px -20px rgb(3 5 26 / 0.6); transition: opacity .35s ease, transform .35s ease; pointer-events: none; }
    #kcap.off { opacity: 0; transform: translateY(14px); }
    #klab { position: fixed; left: 50%; transform: translateX(-50%); top: 26px; z-index: 2147483647; display: inline-flex; align-items: center; gap: 10px; padding: 10px 18px;
      border-radius: 999px; background: rgb(15 19 48 / 0.88); color: #fff; font: 500 26px/1 Geist, system-ui, sans-serif; letter-spacing: -0.01em; pointer-events: none; }
    #klab i { width: 12px; height: 12px; border-radius: 50%; background: #8c97ff; }
    #klab.off { display: none; }
    #kdisc { position: fixed; right: 40px; bottom: 52px; z-index: 2147483647; width: 440px; padding: 14px 18px; border-radius: 14px; background: rgb(15 19 48 / 0.82); color: rgb(255 255 255 / 0.95); font: 400 21px/1.35 Geist, system-ui, sans-serif; pointer-events: none; }
    #kdisc.off { display: none; }
  `;
  const mount = () => {
    // React hydration can drop nodes it did not render, so each piece is (re)created on demand.
    const add = (tag, id, cls, text) => {
      if (document.getElementById(id)) return;
      const el = document.createElement(tag);
      el.id = id;
      if (cls) el.className = cls;
      if (text) el.textContent = text;
      (document.body || document.documentElement).appendChild(el);
    };
    add("style", "kstyle", "", css);
    add("div", "kcap", "off");
    add("div", "klab", "off");
    add("div", "kdisc", "off", "Tokenized stocks issued by Coinbase. Not available in the US. Prices can go down as well as up.");
  };
  window.__disc = (on) => { mount(); document.getElementById("kdisc").className = on ? "" : "off"; return true; };
  window.__cap = (text, label) => {
    mount();
    const c = document.getElementById("kcap");
    const l = document.getElementById("klab");
    if (text) { c.textContent = text; c.className = ""; } else c.className = "off";
    if (label) { l.innerHTML = "<i></i>" + label; l.className = ""; } else l.className = "off";
    return true;
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
