import { chromium } from "playwright";
import { writeFileSync, readFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
for (const size of [192, 512]) {
  const url =
    "data:image/svg+xml;base64," +
    readFileSync("public/tree.svg").toString("base64");
  const data = await page.evaluate(
    async ({ size, url }) => {
      const im = new Image();
      im.src = url;
      await im.decode();
      const c = document.createElement("canvas");
      c.width = c.height = size;
      c.getContext("2d").drawImage(im, 0, 0, size, size);
      return c.toDataURL().split(",")[1];
    },
    { size, url },
  );
  writeFileSync("public/icon" + size + ".png", Buffer.from(data, "base64"));
}
await browser.close();
