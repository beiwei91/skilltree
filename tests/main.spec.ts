import { test, expect, type Page } from "@playwright/test";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
async function init(p: Page) {
  await p.goto("/");
  await btn(p, "AI 规划助手").click();
  await btn(p, "已有 AI 回复").click();
  await p.getByPlaceholder("粘贴 JSON 建议").fill(
    JSON.stringify({
      schemaVersion: 1,
      items: [
        { kind: "路线", id: "r", title: "测试路线" },
        { kind: "节点", id: "a", route: "r", title: "节点 A" },
        { kind: "节点", id: "b", route: "r", title: "节点 B", deps: ["a"] },
      ],
    }),
  );
  await btn(p, "校验并预览").click();
  await btn(p, "确认导入 3 项").click();
  await expect(p.getByRole("status")).toContainText("已导入");
}
test("首页、初始化、刷新与布局", async ({ page: p }) => {
  p.on("pageerror", (e) => console.log(e));
  await p.goto("/");
  await expect(btn(p, "新建路线")).toBeVisible();
  await expect(p.locator(".task")).toHaveCount(0);
  await btn(p, "新建路线").click();
  await p.getByLabel("名称", { exact: true }).fill("测试路线");
  await btn(p, "保存").click();
  await expect(btn(p, "新建路线")).toHaveCount(0);
  await p.reload();
  await expect(p.getByText("学习总览")).toBeVisible();
  await expect(btn(p, "新建路线")).toHaveCount(0);
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [390, 844],
    [360, 800],
  ]) {
    await p.setViewportSize({ width, height });
    if (width === 390) {
      await btn(p, "总览").click();
      await p.screenshot({ path: "screen-mobile.png" });
    }
    for (const name of [
      "总览",
      "技能树",
      "学习计划",
      "项目",
      "专注学习",
      "学习笔记",
      "资料收藏",
      "学习伙伴",
      "AI 规划助手",
      "设置",
    ]) {
      if (
        width < 800 &&
        !["总览", "技能树", "学习计划", "专注学习"].includes(name)
      )
        await btn(p, "更多").click();
      await btn(p, name).click();
      await expect(p.locator("h1,.center h2").first()).toBeVisible();
      expect(
        await p.evaluate(() => document.documentElement.scrollWidth),
        name + width,
      ).toBeLessThanOrEqual(width);
    }
  }
});
test("节点添加、编辑、解锁、拒绝环、位置持久化", async ({ page: p }) => {
  await init(p);
  await btn(p, "技能树").click();
  const root = p.locator(".tile").filter({ hasText: "节点 A" });
  await expect(root).toBeVisible();
  await p.waitForTimeout(500);
  await p.screenshot({ path: "screen-tree.png" });
  const original = await root.locator("..").getAttribute("style");
  const pos = await root.boundingBox();
  if (!pos) throw Error();
  await p.mouse.move(pos.x + 48, pos.y + 24);
  await p.mouse.down();
  await p.mouse.move(pos.x + 105, pos.y + 55, { steps: 10 });
  await p.mouse.up();
  await p.waitForTimeout(400);
  const transform = await root.locator("..").getAttribute("style");
  expect(transform).not.toBe(original);
  await p.reload();
  await btn(p, "技能树").click();
  await expect(root.locator("..")).toHaveAttribute("style", transform!);
  await root.click();
  await p.locator("summary").first().click();
  await p.getByLabel("节点 B", { exact: true }).check();
  await btn(p, "保存").click();
  await expect(p.getByRole("status")).toContainText("循环");
  await p.getByLabel("节点 B", { exact: true }).uncheck();
  await p
    .getByLabel("学习状态（掌握所有前置技能后解锁）")
    .selectOption("已掌握");
  await btn(p, "保存").click();
  await expect(p.locator(".tile").filter({ hasText: "节点 B" })).toContainText(
    "可以学习",
  );
  await btn(p, "添加节点").click();
  await p.getByLabel("名称", { exact: true }).fill("我的节点");
  await btn(p, "保存").click();
  await btn(p, "列表").click();
  await p.locator(".line").filter({ hasText: "我的节点" }).click();
  await p.getByLabel("名称", { exact: true }).fill("新名字");
  await btn(p, "保存").click();
  await expect(p.getByText("新名字")).toBeVisible();
});

test("两种外观共用学习数据和导航", async ({ page }, info) => {
  await page.goto("/");
  await expect(page.locator(".daily-ring")).toContainText("0%");
  await page.screenshot({ path: info.outputPath("focus.png") });
  await btn(page, "专注模式").click();
  await expect(page.locator(".expedition")).toContainText("0 成长值");
  await expect(page.locator(".daily-ring")).toHaveCount(0);
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("adventure.png"),
  });
  await page.reload();
  await expect(btn(page, "冒险模式")).toBeVisible();
  await btn(page, "冒险模式").click();
  await expect(page.locator(".daily-ring")).toBeVisible();
});
