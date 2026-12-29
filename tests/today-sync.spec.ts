import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
test("手机推荐预览取消、确认、定位节点及创建复习草稿", async ({
  page: p,
}, info) => {
  await p.clock.install({ time: new Date("2026-12-23T10:00:00+08:00") });
  await p.setViewportSize({ width: 360, height: 800 });
  await p.goto("/");
  await button(p, "新建路线").click();
  await p.getByLabel("名称", { exact: true }).fill("练习路线");
  await button(p, "保存").click();
  await p.locator("footer").getByText("技能树").click();
  await button(p, "添加节点").click();
  await p.getByLabel("名称", { exact: true }).fill("画速写");
  await button(p, "追加练习与验收模板").click();
  await button(p, "已学，待复习").click();
  await button(p, "保存").click();
  await button(p, "定位下一项").click();
  const row = p.locator(".study-entry[aria-current=true]");
  await expect(row).toContainText("待复习");
  await row.locator(".line").click();
  await button(p, "安排复习").click();
  await expect(p.getByLabel("名称", { exact: true })).toHaveValue(
    "复习 · 画速写",
  );
  await expect(p.getByLabel("日期", { exact: true })).toHaveValue("2026-12-30");
  await button(p, "取消").click();
  await p.locator("footer").getByText("总览").click();
  await button(p, "推荐安排").click();
  await expect(p.getByRole("dialog")).toContainText("画速写");
  await button(p, "取消").click();
  await expect(p.locator(".task")).toHaveCount(0);
  await button(p, "推荐安排").click();
  await button(p, "确认安排 30 分钟").click();
  await expect(p.locator(".hero h2")).toContainText("画速写 · 30 分钟");
  await expect(p.locator(".task")).toHaveCount(1);
  await p.screenshot({ path: info.outputPath("today.png") });
});

test("两份独立工作区手动同步，预览只读，冲突选择后有快照", async ({
  browser,
}, info) => {
  let file: Buffer | undefined;
  let writes = 0;
  const url = "https://dav.example.org/test.stsync";
  async function device() {
    const p = await browser.newPage({ serviceWorkers: "block" });
    await p.route(url, async (route) => {
      const req = route.request(),
        headers = {
          "access-control-allow-origin": "*",
          "access-control-expose-headers": "ETag",
          "access-control-allow-headers":
            "Authorization, Content-Type, If-None-Match, If-Match",
          "access-control-allow-methods": "GET, PUT",
        };
      if (req.method() === "OPTIONS")
        return route.fulfill({ status: 204, headers });
      if (req.method() === "GET")
        return route.fulfill({
          status: file ? 200 : 404,
          headers: { ...headers, etag: '"one"' },
          body: file,
        });
      expect(req.headers()["if-none-match"]).toBe("*");
      writes++;
      file = req.postDataBuffer()!;
      return route.fulfill({ status: 201, headers });
    });
    await p.goto("/");
    return p;
  }
  async function preview(p: Page) {
    await button(p, "设置").click();
    await p.getByText("跨端同步 · WebDAV").click();
    const panel = p.locator(".sync-panel");
    await panel.getByLabel("WebDAV 文件地址").fill(url);
    await panel.getByLabel("账号").fill("example");
    await panel.getByLabel("应用密码").fill("test-app");
    await panel.getByLabel("加密口令").fill("example-for-tests-only");
    await button(p, "预览同步").click();
    await expect(button(p, "确认同步")).toBeVisible();
  }
  const one = await device(),
    two = await device();
  await button(one, "添加任务").click();
  await one.getByLabel("名称", { exact: true }).fill("练习示例");
  await button(one, "保存").click();
  await preview(one);
  expect(writes).toBe(0);
  await button(one, "确认同步").click();
  await expect(one.getByText("同步完成。")).toBeVisible();
  expect(file?.toString()).not.toContain("练习示例");
  await preview(two);
  await button(two, "确认同步").click();
  await expect(two.getByText("同步完成。")).toBeVisible();
  await button(two, "总览").click();
  await button(two, "练习示例").click();
  await two.getByLabel("名称", { exact: true }).fill("第二端修改");
  await button(two, "保存").click();
  await preview(two);
  await expect(button(two, "确认同步")).toBeDisabled();
  await two.setViewportSize({ width: 320, height: 720 });
  await two.getByText("对比不同字段").click();
  await two.getByText("保留远端", { exact: false }).click();
  await button(two, "确认同步").click();
  await expect(two.getByText("同步完成。")).toBeVisible();
  await two.getByText("历史版本与撤销", { exact: false }).click();
  await expect(two.getByText(/跨端同步前/).first()).toBeVisible();
  expect(
    await two.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await two.locator("footer").getByText("总览").click();
  await expect(button(two, "练习示例")).toBeVisible();
  expect(writes).toBe(1);
  await two.screenshot({ path: info.outputPath("received.png") });
  await one.close();
  await two.close();
});
