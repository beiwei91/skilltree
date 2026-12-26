import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

// Mock Tauri IPC, including storage, so no real desktop profile or installer is used.
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || "msedge",
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    assert.equal(url.origin, "https://desktop.test");
    return route.fulfill({ path: "desktop-dist" + url.pathname });
  });
  await page.addInitScript(() => {
    window.calls = [];
    window.__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      invoke: async (cmd, args) => {
        window.calls.push([cmd, args?.label]);
        switch (cmd) {
          case "read_workspace":
            return null;
          case "write_workspace":
            return;
          case "history":
            return [];
          case "plugin:app|version":
            return "2.1.4";
          case "check_update":
            return { version: "2.10.0", notes: "模拟更新" };
          case "install_update":
            throw Error("模拟安装中断");
          default:
            throw Error(cmd);
        }
      },
    };
  });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.goto("https://desktop.test/index.html");
  await click("稍后再说");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await click("设置");
  assert.equal(
    await page.evaluate(
      () => window.calls.filter(([cmd]) => cmd === "check_update").length,
    ),
    1,
  );
  await click("检查更新");
  page.once("dialog", (d) => d.dismiss());
  await click("下载并安装 2.10.0");
  assert.equal(
    await page.evaluate(() =>
      window.calls.some(
        ([cmd]) => cmd === "write_workspace" || cmd === "install_update",
      ),
    ),
    false,
  );
  page.once("dialog", (d) => d.accept());
  await click("下载并安装 2.10.0");
  await page.getByRole("alert").waitFor();
  assert.deepEqual(
    await page.evaluate(() =>
      window.calls
        .filter(
          ([cmd]) => cmd === "write_workspace" || cmd === "install_update",
        )
        .map(([cmd, label]) => label || cmd),
    ),
    ["桌面更新前", "install_update"],
  );
  await click("关闭");
  console.log(
    "Windows prompt, dismissal, retry, confirmation and snapshot order passed",
  );
} finally {
  await browser.close();
}
