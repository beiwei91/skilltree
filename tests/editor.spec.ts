import { test, expect } from "@playwright/test";

for (const mobile of [false, true]) {
  test(
    "编辑器分组和固定操作栏 · " + (mobile ? "手机冒险" : "桌面专注"),
    async ({ page }, info) => {
      await page.setViewportSize(
        mobile ? { width: 360, height: 720 } : { width: 1200, height: 760 },
      );
      await page.goto("/");
      const btn = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      const panel = page.getByRole("dialog");
      const input = (name: string) => panel.getByLabel(name, { exact: true });
      const save = async () => {
        await panel.getByRole("button", { name: "保存", exact: true }).click();
        await expect(panel).toHaveCount(0);
      };
      async function checkLayout() {
        expect(
          await panel.evaluate((el) => {
            const body = el.querySelector(".editor-body")!;
            const foot = el.querySelector(".editor-actions")!;
            const head = el.querySelector(".editor-head")!;
            return (
              body.scrollWidth <= body.clientWidth &&
              el.scrollWidth <= el.clientWidth &&
              body.getBoundingClientRect().bottom <=
                foot.getBoundingClientRect().top + 1 &&
              head.getBoundingClientRect().bottom <=
                body.getBoundingClientRect().top + 1 &&
              foot.getBoundingClientRect().bottom <= innerHeight + 1
            );
          }),
        ).toBe(true);
      }
      if (mobile) await btn("专注模式").click();
      await btn("新建路线").click();
      await input("名称").fill("测试路线".repeat(15));
      await save();
      await btn("技能树").click();
      await btn("添加节点").click();
      await input("名称").fill("理解曝光");
      await input("预计分钟").fill("35");
      await page.screenshot({
        path: info.outputPath("node.png"),
        animations: "disabled",
      });
      await checkLayout();
      await panel.getByText(/更多设置/).click();
      await input("学习阶段").fill("第一阶段");
      await checkLayout();
      await save();
      await btn("学习计划").click();
      await page.screenshot({
        path: info.outputPath("plan.png"),
        animations: "disabled",
      });
      await btn("添加任务").click();
      await input("名称").fill("练习曝光");
      await input("技能节点").selectOption({ label: "理解曝光" });
      await expect(input("预计分钟")).toHaveValue("30");
      await page.screenshot({
        path: info.outputPath("task.png"),
        animations: "disabled",
      });
      await checkLayout();
      await input("允许分几天完成").check();
      await panel.getByText(/更多设置/).click();
      await input("标签").fill("测试");
      await checkLayout();
      await save();
      await btn("练习曝光").click();
      await expect(input("允许分几天完成")).toBeChecked();
      await panel.getByText(/更多设置/).click();
      await expect(input("标签")).toHaveValue("测试");
      await panel.getByRole("button", { name: "取消" }).click();
      await expect(panel).toHaveCount(0);
    },
  );
}
