// Phone-layout app screens rebuilt from the live UI (web/src/app/c/[id]: TurnOrder, WhoPaid, PayCard), filled with
// the local demo's seed data. Injected into any element with data-screen="circle".
window.SCREENS = window.SCREENS || {};

SCREENS.circle = `
<div class="cs">
  <div class="cs-top">
    <svg class="back" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="#0f1330" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <span class="acct"><span class="orb"></span><span class="mono">0xf39F…2266</span></span>
  </div>
  <h2 class="cs-title">Yaba Girls Ajo</h2>
  <div class="cs-meta">
    <span class="chip">Round 1 of 4</span>
    <span class="meta-t">$5 weekly · 4 members</span>
  </div>
  <div class="cs-basket">
    <span class="bchip"><span data-mark="NVDA" data-size="20"></span>50% NVDA</span>
    <span class="bchip"><span data-mark="AAPL" data-size="20"></span>50% AAPL</span>
  </div>

  <div class="panel turn">
    <div class="ph"><b>Turn order</b></div>
    <ol>
      <li class="you"><span class="bub">1</span><div><p class="who">You</p><p class="note">Round 1 · Mon 14 Dec</p></div></li>
      <li><span class="bub">2</span><div><p class="who mono">0x3C44…93BC</p><p class="note">Round 2 · Mon 21 Dec</p></div></li>
      <li><span class="bub">3</span><div><p class="who mono">0x90F7…b906</p><p class="note">Round 3 · Mon 28 Dec</p></div></li>
      <li><span class="bub">4</span><div><p class="who mono">0x15d3…6A65</p><p class="note">Round 4 · Mon 4 Jan</p></div></li>
    </ol>
  </div>

  <div class="panel pay">
    <p class="pay-h">Pay $5 to Yaba Girls Ajo</p>
    <p class="pay-s">Round 1 due Mon 14 Dec · 2 of 4 have paid</p>
    <div class="btn">Pay $5.00</div>
    <p class="pay-f">One Face ID confirmation.</p>
  </div>

  <div class="panel paid">
    <div class="ph"><b>Who's paid</b><span>Round 1</span></div>
    <div class="pg">
      <p><span>You</span><em>Not yet</em></p>
      <p><span class="mono">0x3C44…93BC</span><em class="ok">Paid</em></p>
      <p><span class="mono">0x90F7…b906</span><em class="ok">Paid</em></p>
      <p><span class="mono">0x15d3…6A65</span><em>Not yet</em></p>
    </div>
  </div>
</div>`;

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("[data-screen]").forEach((el) => { el.innerHTML = SCREENS[el.dataset.screen]; });
});
