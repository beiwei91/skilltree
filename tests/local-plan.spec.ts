import { test, expect } from "@playwright/test";
import { createWorkspace } from "../src/data/empty";
import { item } from "../src/models";

test.use({ serviceWorkers: "block" });
test("本地计划只在无数据时预览，已有工作区优先", async ({ page }) => {
  const data = createWorkspace();
  data.items.push(item("路线", "临时测试路线"));
  data.settings.goal = "本地初始目标";
  let calls = 0;
  // 临时浏览器拦截全部请求，使用合成数据，不访问日常服务。
  await page.route("http://localhost:4173/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/__skilltree/initial-plan") {
      calls++;
      expect(route.request().method()).toBe("POST");
      expect(route.request().headers()["x-skilltree-init"]).toBe("1");
      await route.fulfill({ json: data });
    } else {
      await route.fulfill({
        response: await route.fetch({
          url: "http://127.0.0.1:4181" + url.pathname + url.search,
        }),
      });
    }
  });
  await page.goto("http://localhost:4173/");
  await expect(page.getByText("本地初始目标")).toBeVisible();
  await page.getByText("启用计划", { exact: true }).click();
  await expect(page.getByText("本地计划预览")).toHaveCount(0);
  await page.getByRole("button", { name: "设置", exact: true }).first().click();
  await page.getByLabel("今日目标").fill("最新目标");
  await page.getByText("保存设置").click();
  await expect(page.getByText("设置已保存")).toBeVisible();
  await page.reload();
  await expect(page.getByText("最新目标")).toBeVisible();
  expect(calls).toBe(1);
});
