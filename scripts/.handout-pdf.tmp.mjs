// Scratch: print the claim handout to PDF, after proving its QR code reads back
// as exactly the student site's address (decoded with jsQR in the same page).
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const html = resolve("docs/handouts/claim-your-account.html");
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(pathToFileURL(html).href, { waitUntil: "networkidle" });
await page.addScriptTag({ url: "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js" });
const decoded = await page.evaluate(async () => {
  const svg = document.querySelector("#qr svg");
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" });
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  await img.decode();
  const c = document.createElement("canvas");
  c.width = c.height = 400;
  const g = c.getContext("2d");
  g.fillStyle = "white";
  g.fillRect(0, 0, 400, 400);
  g.drawImage(img, 0, 0, 400, 400);
  const d = g.getImageData(0, 0, 400, 400);
  // @ts-ignore jsQR is a global from the script tag
  const r = jsQR(d.data, 400, 400);
  return { read: r ? r.data : null, expected: window.__qrUrl };
});
console.log("QR reads:", decoded.read);
if (decoded.read !== decoded.expected) {
  console.log("QR does not match", decoded.expected);
  process.exit(1);
}
await page.pdf({ path: "docs/handouts/claim-your-account.pdf", format: "A4", printBackground: true, preferCSSPageSize: true });
await page.setViewportSize({ width: 820, height: 1160 });
await page.screenshot({ path: "docs/handouts/claim/_page-preview.png", fullPage: true });
await browser.close();
console.log("pdf written");
