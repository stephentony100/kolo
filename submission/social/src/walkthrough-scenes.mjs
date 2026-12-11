// The scenes of app-walkthrough-16x9.mp4, run by screencast.mjs against the real app.
// home / goal / circle: the local demo stack (web :3100 on a Base mainnet fork), signed in as dev 0.
// mainnet: the first goal on the live app, kolo-lake.vercel.app/g/1.
const FORK = "Shown on a Base mainnet fork";
const q = (s) => JSON.stringify(s);
// click the first visible element of `sel` whose text is exactly `text`
const click = (sel, text) =>
  `(() => { const el = [...document.querySelectorAll(${q(sel)})].find(e => e.innerText.trim() === ${q(text)}); if (!el) return false; el.click(); return true; })()`;
const cap = (text, label = FORK, disc = true) => `__cap(${q(text)}, ${q(label)}); __disc(${disc})`;
const has = (text) => `document.body.innerText.includes(${q(text)})`;
// scroll the page, or the app shell's own scrolling column if the window itself does not scroll
const scroll = (y) =>
  `(() => { const c = [document.scrollingElement, ...document.querySelectorAll("main, div")].find(e => e.scrollHeight > e.clientHeight + 40 && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY))); (c || document.scrollingElement).scrollTo({ top: ${y}, behavior: "smooth" }); return true; })()`;

export const SCENES = {
  home: {
    async before({ js, waitFor, sleep }) {
      await waitFor(has("Your circles"));
      await js(scroll(0));
      await js(cap("Home: your balance, your circles, and what you pay next."));
      await sleep(800);
    },
    async run({ js, sleep }) {
      await sleep(4200);
      await js(cap("Between payouts, goals save into stocks on your own."));
      await sleep(4000);
    },
  },
  goal: {
    async before({ js, waitFor, sleep }) {
      await js(scroll(0));
      await js(`document.querySelector('a[href="/goals/new"]').click(); true`);
      await waitFor(has("Start a goal"));
      await waitFor(`!${has("Checking the latest price")}`, 90000);
      await js(cap("Start a goal: pick a stock and a target."));
      await sleep(800);
    },
    async run({ js, sleep, waitFor }) {
      await sleep(2600);
      await js(click("button", "0.1"));
      await sleep(2200);
      await js(scroll(560));
      await js(cap("Add money now, and let autosave buy every week."));
      await sleep(3400);
      await js(click("button", "Review goal"));
      await waitFor(has("Check your goal"));
      await js(scroll(0));
      await js(cap("Check it. One Face ID confirmation creates it."));
      await sleep(4200);
    },
  },
  circle: {
    async before({ js, waitFor, sleep }) {
      await js(`document.querySelector('a[href="/circles/new"]').click(); true`);
      await waitFor(has("Each person puts in"));
      await sleep(1500);
      await js(cap("Or start a circle. Friends see this invite and join in two taps.", FORK, false));
      await sleep(600);
    },
    async run({ js, sleep, typeText }) {
      await sleep(1800);
      await js(`document.querySelector("input[placeholder*='Office ajo']").focus(); true`);
      for (const ch of "Lekki Girls Ajo") {
        await typeText(ch);
        await sleep(90);
      }
      await sleep(1400);
      await js(click("button", "$10"));
      await sleep(1600);
      await js(click("button", "$5"));
      await sleep(2400);
    },
  },
  mainnet: {
    async before({ goto, waitFor, js, sleep }) {
      await goto("https://kolo-lake.vercel.app/g/1");
      await waitFor(has("0.008 of 0.1 NVDA"), 90000);
      await sleep(1500);
      await js(cap("And on Base mainnet: the first goal. $1 bought 0.008 NVDA.", "Live on Base mainnet"));
      await sleep(600);
    },
    async run({ sleep }) {
      await sleep(5500);
    },
  },
};
