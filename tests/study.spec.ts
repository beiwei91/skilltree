import { test, expect } from "@playwright/test";
import { today } from "../src/models";
for (const mobile of [false, true]) {
  test(
    "学习指引与快速专注 · " + (mobile ? "移动冒险深色" : "桌面专注浅色"),
    async ({ page: p }, info) => {
      const btn = (name: string) =>
        p.getByRole("button", { name, exact: true }).first();
      await p.goto("/");
      const date = today();
      const tasks = [
        {
          kind: "任务",
          id: "second",
          title: "对照结果完成复盘",
          date,
          minutes: 20,
          deps: ["first"],
        },
        {
          kind: "任务",
          id: "first",
          title: "验证样例并记录推导过程",
          date,
          minutes: 20,
          goal: "能独立说明每一步",
          description: "先手算一个样例，再运行程序。\n核对输出，记录差异。",
          category: "练习",
        },
      ];
      // 允许在周末测试，不依赖默认学习日。
      await btn("学习计划").click();
      const capacity = p.locator("input[type=number]").first();
      await capacity.fill("60");
      await capacity.blur();
      await expect(
        p.getByText("0/60 分钟", { exact: false }).first(),
      ).toBeVisible();
      await btn("AI 规划助手").click();
      await btn("生成学习计划").click();
      await btn("已有 AI 回复").click();
      await p
        .getByPlaceholder("粘贴 JSON 建议")
        .fill(JSON.stringify({ schemaVersion: 1, items: tasks }));
      await btn("校验并预览").click();
      await btn("确认导入 2 项").click();
      await expect(p.getByRole("status")).toContainText("已导入");
      await btn("总览").click();
      if (mobile) {
        await p.setViewportSize({ width: 390, height: 844 });
        await btn("专注模式").click();
        await btn("切换深浅色").click();
        await expect(p.locator(".app")).toHaveClass(/game dark/);
      }
      const row = p
        .locator(".task")
        .filter({ hasText: "验证样例并记录推导过程" });
      await expect(row).toContainText("下一项");
      await expect(p.getByText("等待前置任务")).toBeVisible();
      await row.getByText("学习指引", { exact: true }).click();
      await expect(row).toContainText("核对输出");
      await row.getByText("记笔记").click();
      await p.getByLabel("名称", { exact: true }).fill("推导过程笔记");
      await btn("保存").click();
      await row.locator("summary").click();
      await expect(row.getByText("推导过程笔记")).toBeVisible();
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await p.screenshot({
        path: info.outputPath("guide.png"),
        fullPage: true,
      });
      await btn("开始专注").click();
      await expect(
        p.getByRole("heading", { name: "验证样例并记录推导过程" }),
      ).toBeVisible();
      await expect(p.locator(".study-guide")).toContainText("能独立说明每一步");
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await btn("结束并记录").click();
      await expect(btn("开始专注")).toBeVisible();
      await btn("总览").click();
      await row.getByTitle("完成", { exact: true }).click();
      await expect(
        p.locator(".task").filter({ hasText: "对照结果完成复盘" }),
      ).toContainText("下一项");
    },
  );
}
