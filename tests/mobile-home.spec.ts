import { test, expect } from "@playwright/test";

test("手机总览的伙伴、长目标、任务筛选和导航", async ({ page }, info) => {
  await page.setViewportSize({ width: 384, height: 810 });
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("将多条路线组合成一个学习目标");
  await click("新建目标");
  await page
    .getByLabel("目标名称")
    .fill("自然观察计划｜从认识常见植物到完成四季图鉴");
  await click("保存目标");
  await click("新建子树");
  await page.getByLabel("名称", { exact: true }).fill("春季观察");
  await click("保存");
  await page.locator("footer").getByText("总览").click();
  const hero = page.locator(".hero");
  const filters = page.locator(".task-filters button");
  await expect(filters.first()).toBeHidden();
  for (const width of [384, 320, 360, 430]) {
    await page.setViewportSize({ width, height: 810 });
    await expect(hero.locator(".robot")).toBeInViewport({ ratio: 1 });
    expect(
      await hero.evaluate((el) => {
        const robot = el.querySelector(".robot")!.getBoundingClientRect();
        const title = el.querySelector("h2")!.getBoundingClientRect();
        return (
          robot.left >= title.right &&
          document.documentElement.scrollWidth <= innerWidth
        );
      }),
    ).toBe(true);
    if (width === 384 || width === 320)
      await page.screenshot({
        animations: "disabled",
        path: info.outputPath("focus-" + width + ".png"),
      });
  }
  await page.setViewportSize({ width: 360, height: 810 });
  await click("添加任务");
  await page.getByLabel("名称", { exact: true }).fill("画一张叶片速写");
  await click("保存");
  await expect(filters.first()).toBeVisible();
  await click("已完成");
  await expect(filters.last()).toHaveAttribute("aria-pressed", "true");
  await click("全部");
  await expect(page.locator(".task")).toContainText("画一张叶片速写");
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("task.png"),
  });
  await click("开始专注");
  await page.locator("footer").getByText("总览").click();
  await page.setViewportSize({ width: 320, height: 810 });
  await expect(page.locator("header .soft")).toBeVisible();
  expect(
    await page
      .locator("header")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await page.setViewportSize({ width: 384, height: 810 });
  await click("专注模式");
  await page.getByTitle("切换深浅色").click();
  await expect(hero.locator(".robot")).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".app.game.dark")).toBeVisible();
  await page.screenshot({
    animations: "disabled",
    path: info.outputPath("game.png"),
  });
});
