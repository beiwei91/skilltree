import { test, expect, type Page } from "@playwright/test";
const btn = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
test.beforeEach(async ({ page: p }) => {
  await p.goto("/");
  await expect(btn(p, "新建路线")).toBeVisible();
});
test("主题、容量、任务、备份、拒绝坏文件、完整恢复", async ({ page: p }) => {
  await btn(p, "设置").click();
  await expect(p.getByText(/快照.*不会导出文件/)).toBeVisible();
  await p.getByLabel("每日可用分钟").fill("150");
  await btn(p, "保存设置").click();
  await expect(p.getByText("设置已保存")).toBeVisible();
  await btn(p, "总览").click();
  await btn(p, "添加任务").click();
  await p.getByLabel("名称", { exact: true }).fill("验收任务");
  await btn(p, "保存").click();
  await btn(p, "专注模式").click();
  await btn(p, "切换深浅色").click();
  await expect(p.locator(".app")).toHaveClass(/dark/);
  await expect(
    p.getByRole("button", { name: "验收任务", exact: true }),
  ).toBeVisible();
  await btn(p, "设置").click();
  await expect(p.getByLabel("每日可用分钟")).toHaveValue("150");
  const download = p.waitForEvent("download");
  await btn(p, "完整 JSON 备份").click();
  const path = await (await download).path();
  const input = p
    .locator("label")
    .filter({ hasText: "完整恢复" })
    .locator("input");
  await input.setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"schemaVersion":1}'),
  });
  await expect(p.getByRole("status")).toContainText("无效备份");
  await btn(p, "总览").click();
  await p.getByRole("button", { name: "验收任务", exact: true }).click();
  p.on("dialog", (dialog) => dialog.accept());
  await btn(p, "删除").click();
  await expect(
    p.getByRole("button", { name: "验收任务", exact: true }),
  ).toHaveCount(0);
  await btn(p, "设置").click();
  await input.setInputFiles(path);
  await expect(p.getByRole("status")).toContainText("已恢复");
  await p.reload();
  await expect(
    p.getByRole("button", { name: "验收任务", exact: true }),
  ).toBeVisible();
});
test("专注刷新恢复、暂停继续、标签页同步", async ({ page: p, context }) => {
  await btn(p, "开始专注").click();
  await expect(btn(p, "暂停")).toBeVisible();
  await p.reload();
  await btn(p, "专注学习").click();
  await btn(p, "暂停").click();
  await expect(btn(p, "继续")).toBeVisible();
  const p2 = await context.newPage();
  await p2.goto("/");
  await btn(p2, "专注学习").click();
  await btn(p2, "继续").click();
  await expect(btn(p, "暂停")).toBeVisible();
  await btn(p, "结束并记录").click();
  await expect(btn(p2, "开始专注")).toBeVisible();
});
test("PWA 更新检查与离线重载", async ({ page: p, context }) => {
  await p.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    await reg.update();
  });
  await p.reload();
  await expect(p.getByText("学习总览")).toBeVisible();
  await context.setOffline(true);
  await p.reload();
  await expect(p.getByText("学习总览")).toBeVisible();
  await expect(btn(p, "新建路线")).toBeVisible();
  await btn(p, "技能树").click();
  await expect(btn(p, "路线")).toBeVisible();
});
test("无密钥预览与撤销、笔记自动保存", async ({ page: p }) => {
  await btn(p, "AI 规划助手").click();
  await btn(p, "已有 AI 回复").click();
  await p.locator("input[type=file]").setInputFiles("public/plan.example.json");
  await btn(p, "确认导入 2 项").click();
  await expect(p.getByRole("status")).toContainText("已导入");
  await btn(p, "学习笔记").click();
  await btn(p, "新建笔记").click();
  await p.getByLabel("名称", { exact: true }).fill("保留的笔记");
  await p.getByPlaceholder("输入 Markdown…").fill("# 学习记录");
  await expect(p.getByText("已保存", { exact: true })).toBeVisible();
  await btn(p, "关闭").click();
  await btn(p, "设置").click();
  await p.getByText("历史版本与撤销", { exact: false }).click();
  p.on("dialog", (d) => d.accept());
  await btn(p, "恢复计划").click();
  await expect(p.getByRole("status")).toContainText("已恢复");
  await btn(p, "学习笔记").click();
  await expect(p.getByText("保留的笔记")).toBeVisible();
  await btn(p, "技能树").click();
  await expect(btn(p, "添加节点")).toBeDisabled();
});
