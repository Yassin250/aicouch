const { chromium } = require("playwright");
const path = require("path");
const LIBRE = process.env.LIBRE || "C:/Program Files/LibreOffice/program/soffice.exe";
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:8080/");
  console.log("html-viewer reachable");
  await browser.close();
})().catch(e => { console.error(e.message); process.exit(1); });
