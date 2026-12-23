import { test, expect } from "@playwright/test";

test("独立路线加入目标后可以从快照还原合并前的子树", async ({ page: p }) => {
  const click = (name: string) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await p.goto("/");
  await click("AI 规划助手");
  await click("已有 AI 回复");
  await p.getByPlaceholder("粘贴 JSON 建议").fill(
    JSON.stringify({
      schemaVersion: 1,
      items: [
        { kind: "路线", id: "r", title: "原路线" },
        { kind: "节点", id: "n", route: "r", title: "原节点" },
        { kind: "节点", id: "m", route: "r", title: "后续技能", deps: ["n"] },
      ],
    }),
  );
  await click("校验并预览");
  await click("确认导入 3 项");
  await click("学习目标");
  await click("新建目标");
  await p.getByLabel("目标名称").fill("原路线归组");
  await click("保存目标");
  await click("加入当前目标");
  await click("保存");
  await click("进入子树");
  await click("AI 优化路线");
  await click("已有 AI 回复");
  await p
    .getByPlaceholder("粘贴 JSON 建议")
    .fill(
      JSON.stringify({
        action: "merge",
        id: "n",
        version: 1,
        other: { id: "m", version: 1 },
        title: "合并技能",
      }),
    );
  await click("校验并预览");
  await expect(p.getByText(/历史记录和笔记仍关联原节点/)).toBeVisible();
  await click("确认导入 2 项");
  await click("学习目标");
  await expect(p.getByText(/已掌握 0 \/ 1 个技能/)).toBeVisible();
  await click("设置");
  await p.getByText(/历史版本与撤销/).click();
  p.once("dialog", (d) => d.accept());
  await click("恢复计划");
  await expect(p.getByRole("status")).toContainText("已恢复");
  await p.reload();
  await click("学习目标");
  await expect(p.getByText(/已掌握 0 \/ 2 个技能/)).toBeVisible();
  await click("进入子树");
  await click("列表");
  await expect(
    p.locator(".line").filter({ hasText: "后续技能" }),
  ).toContainText("锁定");
});
