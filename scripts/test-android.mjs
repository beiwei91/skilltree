import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import JSZip from "jszip";

// Exercise the signed APK's own resources with no network and a simulated document picker.
const zip = await JSZip.loadAsync(readFileSync(process.argv[2]), {
  checkCRC32: true,
});
const origin = "https://appassets.androidplatform.net";
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => {
    throw error;
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    assert.equal(url.origin, origin);
    const file = zip.file("assets" + url.pathname);
    assert.ok(file, url.pathname);
    const contentType = {
      html: "text/html",
      js: "text/javascript",
      css: "text/css",
      svg: "image/svg+xml",
      png: "image/png",
    }[url.pathname.split(".").pop()];
    await route.fulfill({ contentType, body: await file.async("nodebuffer") });
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.goto(origin + "/index.html");
  await button("专注模式").click();
  await button("冒险模式").waitFor();
  await page.reload();
  await button("冒险模式").waitFor();
  await button("更多").click();
  await button("设置").click();
  await page.getByText(/数据只保存在本机应用内/).waitFor();
  await page.evaluate(() => {
    const { port1, port2 } = new MessageChannel();
    window.dispatchEvent(
      new MessageEvent("message", { data: "skilltree-files", ports: [port1] }),
    );
    const chunks = [];
    port2.onmessage = async ({ data }) => {
      if (!data) {
        window.backup = await new Blob(chunks).text();
        port2.postMessage("saved");
      } else {
        if (!data.endsWith(".json"))
          chunks.push(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
        port2.postMessage("next");
      }
    };
  });
  await button("完整 JSON 备份").click();
  await page.waitForFunction(() => window.backup);
  const backup = JSON.parse(await page.evaluate(() => window.backup));
  assert.deepEqual(backup.items, []);
  assert.equal(backup.settings.game, true);
  backup.settings.game = false;
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByText("完整恢复", { exact: true })
    .locator("input")
    .setInputFiles({
      name: "test.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });
  await button("专注模式").waitFor();
  console.log("APK assets, local persistence, export and restore passed");
} finally {
  await browser.close();
}
