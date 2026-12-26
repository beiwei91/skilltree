import { test, expect, type Page } from "@playwright/test";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
const reply = (...items: unknown[]) =>
  JSON.stringify({ schemaVersion: 1, items });
async function preview(p: Page, raw: string) {
  await p.getByLabel("AI 回复", { exact: true }).fill(raw);
  await button(p, "校验并预览").click();
}
const tree = [
  { id: "r", kind: "路线", title: "摄影基础" },
  { id: "a", kind: "节点", title: "曝光入门", route: "r" },
  { id: "b", kind: "节点", title: "快门与运动", route: "r", deps: ["a"] },
];
test("对比技能和跨日计划，拒绝超额，确认前不写入", async ({
  page: p,
}, info) => {
  await p.goto("/");
  await button(p, "AI 规划助手").click();
  await p.screenshot({ path: info.outputPath("start.png") });
  await button(p, "调整现有计划").click();
  await button(p, "已有 AI 回复").click();
  await preview(
    p,
    reply(...tree, {
      id: "t",
      kind: "任务",
      title: "拍摄逆光照片",
      node: "a",
      date: "2030-01-07",
      minutes: 30,
    }),
  );
  await button(p, "确认导入 4 项").click();
  await button(p, "继续规划").click();
  await button(p, "调整现有计划").click();
  await button(p, "已有 AI 回复").click();
  await preview(p, reply({ id: "t", kind: "任务", minutes: 90 }));
  await expect(p.getByRole("alert")).toContainText("超出容量 30");
  await expect(button(p, "确认导入 1 项")).toBeDisabled();
  await button(p, "返回修改").click();
  const raw = reply(
    { id: "a", kind: "节点", status: "已掌握" },
    { id: "c", kind: "节点", title: "光圈与景深", route: "r", deps: ["a"] },
    { id: "t", kind: "任务", date: "2030-01-08", minutes: 45 },
  );
  await preview(p, "建议如下\n```json\n" + raw + "\n```");
  await expect(p.locator(".ai-node")).toHaveCount(5);
  await expect(p.getByRole("alert")).toContainText("进度变更");
  await expect(button(p, "确认导入 3 项")).toBeDisabled();
  await expect(p.locator(".ai-graph").last()).toContainText("光圈与景深");
  await expect(p.locator(".ai-graph").last()).toContainText("已掌握");
  await expect(p.locator(".ai-day")).toHaveCount(2);
  await expect(p.locator(".ai-day").first()).toContainText("30 分钟");
  await expect(p.locator(".ai-day").last()).toContainText("45 分钟");
  await p.screenshot({ path: info.outputPath("compare.png"), fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  await button(p, "专注模式").click();
  await button(p, "切换深浅色").click();
  await expect(button(p, "确认导入 3 项")).toBeDisabled();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await button(p, "返回修改").click();
  await button(p, "校验并预览").click();
  await p.screenshot({ path: info.outputPath("phone.png"), fullPage: true });
  await p.reload();
  await button(p, "技能树").click();
  await expect(p.getByText("快门与运动")).toBeVisible();
  await expect(p.getByText("光圈与景深")).toHaveCount(0);
});
test("模型设置与自动预览，只有点击发送才发出模拟请求", async ({ page: p }) => {
  let sent = 0;
  await p.route("https://mock.invalid/**", async (route) => {
    sent++;
    expect(route.request().headers().authorization).toBe("Bearer mock-test");
    await route.fulfill({
      json: { choices: [{ message: { content: reply(...tree) } }] },
    });
  });
  await p.goto("/");
  await button(p, "AI 规划助手").click();
  await button(p, "模型设置").click();
  await p
    .getByLabel("Base URL", { exact: false })
    .fill("https://mock.invalid/v1");
  await p.getByLabel("模型名称").fill("模型测试");
  await p.getByLabel("会话密钥").fill("mock-test");
  await button(p, "保存模型配置").click();
  await expect(p.getByRole("status")).toContainText("已保存");
  await button(p, "AI 规划助手").click();
  await button(p, "填入示例").click();
  await button(p, "下一步，获取建议").click();
  expect(sent).toBe(0);
  await button(p, "直接发送至 模型测试").click();
  await expect(p.locator(".ai-node")).toHaveCount(2);
  expect(sent).toBe(1);
  await button(p, "确认导入 3 项").click();
  await expect(p.getByText("已应用 3 项变化")).toBeVisible();
});

test("生成学习计划只在选定时间内安排任务", async ({ page: p }) => {
  await p.goto("/");
  await button(p, "AI 规划助手").click();
  await button(p, "生成学习计划").click();
  await p.getByLabel("开始日期").fill("2030-01-07");
  await p.getByLabel("计划天数").selectOption("1");
  await button(p, "已有 AI 回复").click();
  const task = { id: "exercise", kind: "任务", title: "一次练习", minutes: 20 };
  await preview(p, reply({ ...task, date: "2030-01-08" }));
  await expect(p.getByText(/超出所选日期范围/)).toBeVisible();
  await preview(p, reply({ ...task, date: "2030-01-07" }));
  await expect(p.locator(".ai-day")).toContainText("一次练习");
  await button(p, "确认导入 1 项").click();
  await expect(p.getByText("已应用 1 项变化")).toBeVisible();
});

for (const mobile of [false, true]) {
  test(
    "自选技能并点亮 · " + (mobile ? "手机冒险" : "桌面专注"),
    async ({ page: p }) => {
      await p.goto("/");
      await button(p, "AI 规划助手").click();
      await button(p, "调整现有计划").click();
      await button(p, "已有 AI 回复").click();
      await preview(p, reply(...tree));
      await button(p, "确认导入 3 项").click();
      await expect(p.getByRole("status")).toContainText("已导入");
      await button(p, "总览").click();
      if (mobile) {
        await p.setViewportSize({ width: 390, height: 844 });
        await button(p, "专注模式").click();
        await button(p, "学习计划").click();
      }
      await button(p, "从技能树选择").click();
      const picker = p.getByLabel(/可学习节点/);
      await expect(picker.locator("option")).toHaveCount(2);
      await picker.selectOption("a");
      await expect(
        p.getByRole("button", { name: /加入 .*完成后点亮/ }),
      ).toBeEnabled();
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await p.getByRole("button", { name: /加入 .*完成后点亮/ }).click();
      await expect(p.locator(".task").first()).toContainText("曝光入门");
      await p.locator(".task .check").first().click();
      await expect(p.locator(".task").first()).toContainText("已点亮");
      await p.reload();
      await button(p, "技能树").click();
      if (mobile) {
        await expect(button(p, "曝光入门 已掌握")).toBeVisible();
        await expect(button(p, "快门与运动 可以学习")).toBeVisible();
      } else {
        await expect(
          p.locator(".tile").filter({ hasText: "曝光入门" }),
        ).toHaveAttribute("data-status", "已掌握");
      }
      await button(p, "总览").click();
      await button(p, "从技能树选择").click();
      await expect(picker.locator("option").last()).toContainText("快门与运动");
    },
  );
}

for (const mobile of [false, true]) {
  test(
    "首页引导创建第一条路线 · " + (mobile ? "手机冒险" : "桌面专注"),
    async ({ page: p }) => {
      // 独立练习占用当天容量，固定在默认学习日，避免周末触发休息日冲突。
      await p.clock.install({ time: new Date("2026-12-23T10:00:00+08:00") });
      await p.goto("/");
      if (mobile) {
        await p.setViewportSize({ width: 360, height: 800 });
        await button(p, "专注模式").click();
      }
      const guide = button(p, "用 AI 创建路线");
      await expect(guide).toBeVisible();
      await button(p, "添加任务").click();
      await p.getByLabel("名称", { exact: true }).fill("独立练习");
      await button(p, "保存").click();
      await expect(p.locator(".task")).toContainText("独立练习");
      await expect(guide).toBeVisible();
      expect(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const goal = "我想从零开始学习摄影";
      await p.getByLabel("学习目标", { exact: true }).fill(goal);
      await guide.click();
      await expect(button(p, "创建学习路线")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(p.getByLabel("描述需求")).toHaveValue(goal);
      await button(p, "下一步，获取建议").click();
      await preview(p, reply(...tree));
      await button(p, "确认导入 3 项").click();
      await expect(p.getByRole("status")).toContainText("已导入");
      await button(p, "总览").click();
      await expect(guide).toHaveCount(0);
      await expect(p.locator(".task")).toContainText("独立练习");
      await button(p, "技能树").click();
      await p.getByTitle("编辑路线").click();
      p.once("dialog", (d) => d.accept());
      await button(p, "删除").click();
      await button(p, "总览").click();
      await expect(guide).toBeVisible();
      await guide.click();
      await expect(p.getByLabel("描述需求")).toHaveValue("");
    },
  );
}
