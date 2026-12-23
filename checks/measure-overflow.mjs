// checks/measure-overflow.mjs — no page may overflow its viewport sideways.
// Ran by verify_live after the browsers, with SHIPSITE_URL set.
import { chromium } from "playwright";

const base = (process.env.SHIPSITE_URL || "http://localhost:4173").replace(/\/+$/, "");
const routes = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"];
const widths = [390, 320];
let ok = true;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setViewportSize({ width: 390, height: 844 });

for (const w of widths) {
  await page.setViewportSize({ width: w, height: 844 });
  for (const r of routes) {
    await page.goto(base + r, { waitUntil: "load" });
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const sw = document.documentElement.scrollWidth;
      let worst = null;
      if (sw > vw + 1) {
        for (const el of document.querySelectorAll("body *")) {
          const b = el.getBoundingClientRect();
          if (b.right > vw + 1 && b.width > 0 && !worst) {
            worst = {
              tag: el.tagName.toLowerCase(),
              cls: String(el.className).slice(0, 60),
              right: Math.round(b.right),
            };
          }
        }
      }
      return { vw, sw, worst };
    });
    const pass = m.sw <= m.vw + 1;
    if (!pass) ok = false;
    console.log(
      "MEASURE " +
        JSON.stringify({
          name: `overflow ${r} @${w}`,
          ok: pass,
          value: m.sw,
          unit: "px",
          detail:
            `viewport ${m.vw}` +
            (m.worst ? `, widest ${m.worst.tag}.${m.worst.cls} right=${m.worst.right}` : ""),
        })
    );
  }
}

await browser.close();
process.exit(ok ? 0 : 1);
