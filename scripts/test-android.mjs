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
    isMobile: true,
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
  await page.route(
    "https://raw.githubusercontent.com/beiwei91/skilltree/main/android/latest.txt",
    (route) => route.fulfill({ status: 503, body: "" }),
  );
  let checks = 0;
  const url =
    "https://github.com/beiwei91/skilltree/releases/download/android-v9.8.7/SkillTree-9.8.7-android.apk";
  await page.route(
    "https://api.github.com/repos/beiwei91/skilltree/releases?**",
    (route) => {
      checks++;
      return route.fulfill({
        json: [
          {
            tag_name: "android-v9.8.7",
            draft: false,
            prerelease: false,
            body: "测试版本",
            assets: [{ state: "uploaded", browser_download_url: url }],
          },
        ],
      });
    },
  );
  await page.goto(origin + "/index.html");
  const later = button("稍后再说");
  await later.waitFor();
  assert.equal(
    await page.getByRole("link", { name: "下载 APK" }).getAttribute("href"),
    url,
  );
  await later.click();
  const cdp = await page.context().newCDPSession(page);
  async function pinch(target) {
    await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
    const box = await target.boundingBox();
    const x = box.x + box.width / 2,
      y = box.y + box.height / 2;
    for (let i = 0; i < 9; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: i ? "touchMove" : "touchStart",
        touchPoints: [-1, 1].map((sign, id) => ({
          id,
          x: x + sign * (24 + i * 7),
          y,
        })),
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    assert.equal(await page.evaluate(() => visualViewport.scale), 1);
  }
  await pinch(page.locator(".hero"));
  assert.equal(checks, 1);
  await button("专注模式").click();
  await button("冒险模式").waitFor();
  await page.reload();
  await later.click();
  await button("冒险模式").waitFor();
  await page.evaluate(() => {
    const { port1, port2 } = new MessageChannel();
    window.messages = [];
    port2.onmessage = ({ data }) => {
      window.messages.push(data);
      if (data === "permission") port2.postMessage("allowed");
    };
    window.dispatchEvent(
      new MessageEvent("message", { data: "skilltree-device", ports: [port1] }),
    );
  });
  const back = () => page.evaluate(() => window.skilltreeBack());
  await button("我的").click();
  await button("设置").waitFor();
  assert.equal(await back(), true);
  await button("设置").waitFor({ state: "hidden" });
  await button("我的").click();
  await button("设置").click();
  await page.getByText(/数据默认保存在本机应用内/).waitFor();
  // The controlled checkbox is only committed after the native permission reply.
  await page.getByLabel("系统通知").click();
  await page
    .locator(".preference-options label")
    .filter({ hasText: "系统通知" })
    .locator("input:checked")
    .waitFor();
  await page.waitForFunction(() => window.messages.includes("permission"));
  await button("保存设置").click();
  await page.getByText("设置已保存").waitFor();
  await button("检查更新").click();
  await later.click();
  assert.equal(checks, 3);
  await page.route(
    "https://raw.githubusercontent.com/beiwei91/skilltree/main/android/latest.txt",
    (route) =>
      route.fulfill({ body: "9.8.8\n清单测试", contentType: "text/plain" }),
  );
  await button("检查更新").click();
  await page.getByRole("dialog").getByText("清单测试").waitFor();
  assert.equal(await back(), true);
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  assert.equal(checks, 3);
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
  await page.locator("footer").getByText("首页").click();
  await button("将多条路线组合成一个学习目标").click();
  await button("新建目标").click();
  await page.getByLabel("目标名称").fill("手势测试目标");
  await button("保存目标").click();
  await button("新建子树").click();
  await page.getByLabel("名称", { exact: true }).fill("手势测试路线");
  await button("保存").click();
  const map = page.locator(".map-window");
  await map.waitFor();
  const before = await map.locator(":scope > div").boundingBox();
  await pinch(map);
  assert.ok(
    (await map.locator(":scope > div").boundingBox()).width > before.width,
    "map zoom",
  );
  await page.locator("footer").getByText("技能树").click();
  await button("画布").click();
  const canvas = page.locator(".react-flow__pane");
  await canvas.waitFor();
  const treeScale = () =>
    page
      .locator(".react-flow__viewport")
      .evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).a);
  const initial = await treeScale();
  await pinch(canvas);
  assert.ok((await treeScale()) > initial, "tree zoom");
  await page.locator("footer").getByText("首页").click();
  await button("添加任务").click();
  await page.getByRole("dialog").waitFor();
  assert.equal(await back(), true);
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await button("添加任务").click();
  await page.getByLabel("名称", { exact: true }).fill("画一张叶片速写");
  await button("保存").click();
  await page.locator(".task-main").dispatchEvent("contextmenu");
  await page.waitForFunction(() => window.messages.includes("haptic"));
  await page.getByRole("dialog", { name: "任务操作" }).waitFor();
  assert.equal(await back(), true);
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole("status").waitFor({ state: "hidden" });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({
      path: ".desktop-tools/apk-home-" + width + ".png",
      animations: "disabled",
    });
  }
  await button("专注模式").click();
  await page.getByTitle("切换深浅色").click();
  await page.waitForFunction(() => window.messages.includes("dark"));
  await page.screenshot({
    path: ".desktop-tools/apk-home-game.png",
    animations: "disabled",
  });
  await button("开始专注").click();
  await page.waitForFunction(() =>
    window.messages.some((x) => /^alarm:[1-9]/.test(x)),
  );
  await button("暂停").click();
  await page.waitForFunction(() => window.messages.at(-1) === "alarm:0");
  assert.equal(await back(), true);
  await button("返回专注").waitFor();
  assert.equal(await back(), false);
  console.log(
    "APK startup/manual updates, gestures, local persistence, export and restore passed",
  );
} finally {
  await browser.close();
}
