const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const OUT = path.join(__dirname, "figures");
fs.mkdirSync(OUT, { recursive: true });

const files = process.argv.slice(2);

(async () => {
  const browser = await chromium.launch();
  for (const file of files) {
    const src = path.resolve(__dirname, "diagrams", file);
    const png = path.join(OUT, file.replace(/\.html$/, ".png"));
    const page = await browser.newPage({
      viewport: { width: 1600, height: 1100 },
      deviceScaleFactor: 2,
    });
    await page.goto("file:///" + src.replace(/\\/g, "/"), {
      waitUntil: "networkidle",
    });
    await page.waitForTimeout(400);
    const el = await page.$("#canvas");
    if (!el) throw new Error("no #canvas in " + file);
    await el.screenshot({ path: png });
    console.log("rendered", png);
    await page.close();
  }
  await browser.close();
})();
