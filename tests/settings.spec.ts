import { test, expect } from "@playwright/test";
test("设置保持精简，展开的偏好可保存，备份和表格仍可访问", async ({ page }) => {
  await page.goto("/");
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click("设置");
  await expect(page.getByLabel("时区")).toBeHidden();
  await expect(
    page.getByRole("button", { name: "完整 JSON 备份" }),
  ).toBeVisible();
  for (const width of [1280, 1060, 390, 320]) {
    await page.setViewportSize({ width, height: 760 });
    await expect(
      page.getByRole("button", { name: "保存设置" }),
    ).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await click("周六");
  await page.getByText("更多偏好").click();
  await page.getByLabel("个人背景").fill("示例背景");
  await page.getByText("更多偏好").click();
  await click("保存设置");
  await expect(page.getByText("设置已保存")).toBeVisible();
  await page.reload();
  await click("更多");
  await click("设置");
  await expect(page.getByRole("button", { name: "周六" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByText("更多偏好").click();
  await expect(page.getByLabel("个人背景")).toHaveValue("示例背景");
  await page.getByText("计划文件与 Excel").click();
  await expect(page.getByText("Excel 导出任务")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
