import { test, expect } from "@playwright/test";
for (const mobile of [false, true])
  test(
    "目标与结构调整 " + (mobile ? "手机冒险" : "桌面专注"),
    async ({ page }, info) => {
      // 自选任务与后续调整共用一个有容量的学习日。
      await page.clock.install({ time: new Date("2026-12-23T10:00:00+08:00") });
      await page.setViewportSize(
        mobile ? { width: 360, height: 740 } : { width: 1280, height: 820 },
      );
      await page.goto("/");
      const btn = (name: string) =>
        page.getByRole("button", { name, exact: true }).first();
      if (mobile) await btn("专注模式").click();
      await btn("将多条路线组合成一个学习目标").click();
      await btn("新建目标").click();
      await page.getByLabel("目标名称").fill("独立完成一套摄影作品");
      await btn("保存目标").click();
      await btn("新建子树").click();
      await page.getByLabel("名称", { exact: true }).fill("摄影基础");
      await btn("保存").click();
      await btn("为目标规划子树").click();
      const goal = (await page.getByLabel("规划内容").inputValue()).slice(2);
      expect(goal).toBeTruthy();
      await btn("已有 AI 回复").click();
      await page.getByLabel("AI 回复", { exact: true }).fill(
        JSON.stringify({
          schemaVersion: 1,
          items: [
            { kind: "路线", title: "光影练习", id: "r", goalId: goal },
            { kind: "节点", title: "光影基础", id: "a", route: "r" },
            {
              kind: "节点",
              title: "逆光实拍",
              id: "b",
              route: "r",
              deps: ["a"],
            },
          ],
        }),
      );
      await btn("校验并预览").click();
      await btn("确认导入 3 项").click();
      await btn("查看学习目标").click();
      await expect(
        page.getByRole("article").getByText("光影练习", { exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.screenshot({
        path: info.outputPath("goals.png"),
        animations: "disabled",
      });
      await btn("安排学习任务").click();
      await btn("选择目标中的技能").click();
      await expect(page.getByLabel(/可学习节点/).locator("option")).toHaveCount(
        2,
      );
      await page.getByLabel(/可学习节点/).selectOption("a");
      await page.getByRole("button", { name: /加入 .*完成后点亮/ }).click();
      await btn("安排学习任务").click();
      await page
        .getByRole("article")
        .filter({ hasText: "光影练习" })
        .getByText("进入子树")
        .click();
      await expect(page.getByLabel("学习路线", { exact: true })).toHaveValue(
        "r",
      );
      const dialog = page.getByRole("dialog");
      await btn("AI 修改节点 光影基础").click();
      await expect(dialog).toContainText("AI 修改节点 · 光影基础");
      await dialog.getByLabel("描述需求").fill("增加步骤");
      const reply = dialog.getByLabel("AI 回复", { exact: true });
      const update = (id: string) =>
        JSON.stringify({
          schemaVersion: 1,
          items: [{ kind: "节点", id, version: 1, details: "练习观察明暗" }],
        });
      await reply.fill(update("b"));
      await btn("校验并预览").click();
      await expect(dialog.getByRole("alert")).toContainText(
        "只能修改选中的节点",
      );
      await reply.fill(update("a"));
      await btn("校验并预览").click();
      await expect(dialog.getByText("确认变更")).toBeVisible();
      await expect(dialog.locator(".ai-detail")).toContainText("练习观察明暗");
      await expect(dialog.locator(".ai-detail > div").first()).toBeVisible();
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
      await btn("返回修改").click();
      await expect(reply).toHaveValue(update("a"));
      await btn("校验并预览").click();
      await btn("确认导入 1 项").click();
      await expect(dialog).toHaveCount(0);
      await btn("AI 优化路线").click();
      await expect(page.getByRole("dialog")).toContainText(
        "AI 优化整棵树 · 光影练习",
      );
      await page.getByLabel("AI 回复", { exact: true }).fill(
        JSON.stringify({
          schemaVersion: 1,
          items: [
            { kind: "节点", title: "理解光线", id: "a", version: 2 },
            { kind: "节点", title: "室外实践", id: "b", version: 1 },
          ],
        }),
      );
      await btn("校验并预览").click();
      await page.getByRole("checkbox", { name: /室外实践/ }).uncheck();
      await btn("确认导入 1 项").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const open = async (title: string) => {
        await page.getByPlaceholder("搜索并定位节点").fill(title);
        await page.getByPlaceholder("搜索并定位节点").press("Enter");
        await page.getByText("拆分或合并节点").click();
      };
      await open("理解光线");
      await page.getByLabel(/每行一个技能/).fill("光源分类\n光线方向");
      await btn("预览节点调整").click();
      await btn("确认调整节点").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await open("光源分类");
      await btn("合并节点").click();
      await page.getByLabel("合并对象").selectOption({ label: "光线方向" });
      await page.getByLabel("合并后的名称").fill("光源与方向");
      await btn("预览节点调整").click();
      await btn("确认调整节点").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await page.reload();
      await page.getByRole("button", { name: /独立完成一套摄影作品/ }).click();
      await expect(page.getByText(/已掌握 0 \/ 2 个技能/)).toBeVisible();
      await page
        .getByRole("article")
        .filter({ hasText: "光影练习" })
        .getByText("进入子树")
        .click();
      await open("光源与方向");
      await expect(page.getByLabel("名称", { exact: true })).toHaveValue(
        "光源与方向",
      );
    },
  );
