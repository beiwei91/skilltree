import { test, expect } from "@playwright/test";
for (const mode of ["桌面专注", "手机冒险", "桌面冒险"])
  test("路线总图 " + mode, async ({ page }, info) => {
    const mobile = mode === "手机冒险";
    await page.setViewportSize(
      mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
    );
    const btn = (name: string) =>
      page.getByRole("button", { name, exact: true }).first();
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value: string) => {
            if (document.body.dataset.prompt) throw Error("denied");
            document.body.dataset.prompt = value;
          },
        },
      }),
    );
    await page.goto("/");
    if (mode !== "桌面专注") await btn("专注模式").click();
    if (mode === "桌面冒险") await page.getByTitle("切换深浅色").click();
    await btn("将多条路线组合成一个学习目标").click();
    await btn("AI 拆解目标").click();
    await btn("已有 AI 回复").click();
    const routes: [string, string, string[], string[]][] = [
      [
        "gis",
        "GIS 空间分析",
        [],
        ["认识空间数据", "坐标与投影", "缓冲区分析", "空间叠加"],
      ],
      ["web", "前端开发", [], ["HTML 与 CSS", "JavaScript 交互"]],
      ["data", "空间数据库", ["gis"], ["空间查询"]],
      ["map", "交互地图", ["gis", "web"], ["地图图层"]],
      ["app", "综合项目", ["data", "map"], ["发布地图"]],
    ];
    const items = [
      {
        kind: "目标",
        id: "goal",
        title: "独立开发 WebGIS 应用",
        description: "从空间数据处理到交互地图，完成一个可以公开演示的作品。",
      },
      ...routes.flatMap(([id, title, deps, nodes]) => [
        {
          kind: "路线",
          id,
          title,
          deps,
          goalId: "goal",
          paused: id === "web",
        },
        ...nodes.map((title, j) => ({
          kind: "节点",
          id: id + j,
          route: id,
          title,
          deps: j ? [id + (j === 3 ? 1 : j - 1)] : [],
        })),
      ]),
    ];
    await page
      .getByLabel("AI 回复", { exact: true })
      .fill(JSON.stringify({ schemaVersion: 1, items }));
    await btn("校验并预览").click();
    await btn("确认导入 " + items.length + " 项").click();
    if (mode !== "桌面专注") {
      await btn("总览").click();
      await expect(page.locator(".expedition")).toBeVisible();
      await expect(page.locator(".expedition")).toHaveCSS(
        "background-image",
        /skyline/,
      );
      await btn("从技能树选择").click();
      await page.getByLabel(/可学习节点/).selectOption("gis0");
      await page.getByRole("button", { name: /加入 .*完成后点亮/ }).click();
      await expect(page.getByRole("status")).toContainText("已加入学习计划");
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.getByRole("status")).toHaveCount(0, { timeout: 6000 });
      await expect(page.locator(".hero h2")).toContainText("认识空间数据");
      await expect(page.locator(".goal-entry")).toContainText(
        "独立开发 WebGIS 应用",
      );
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.waitForTimeout(400);
      await page.screenshot({
        path: info.outputPath("home.png"),
        animations: "disabled",
      });
      await page.getByRole("button", { name: /独立开发 WebGIS 应用/ }).click();
    } else await btn("查看学习目标").click();
    const graph = page.locator(".route-map");
    await expect(graph.locator(".map-branch")).toHaveCount(5);
    await expect(
      graph.locator('[data-route-state="锁定"].map-branch'),
    ).toHaveCount(3);
    await expect(graph.locator(".map-window path[marker-end]")).toHaveCount(7);
    await expect(btn("进入子树 前端开发 · 暂停")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 0));
    if (mobile)
      await graph.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(480);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath("map.png"),
      animations: "disabled",
    });
    await graph.screenshot({
      path: info.outputPath("graph.png"),
      animations: "disabled",
    });
    await btn("进入子树 GIS 空间分析 · 激活").click();
    await expect(page.getByLabel("学习路线", { exact: true })).toHaveValue(
      "gis",
    );
    await expect(page.locator(".tree-context .route-status")).toHaveText(
      "激活",
    );
    await page.waitForTimeout(520);
    await page.screenshot({
      path: info.outputPath("tree.png"),
      animations: "disabled",
    });
    await expect(btn("完成节点 坐标与投影")).toBeDisabled();
    await btn("复制学习提示词 认识空间数据").click();
    await expect(page.locator("body")).toHaveAttribute(
      "data-prompt",
      /独立开发 WebGIS 应用[\s\S]*认识空间数据/,
    );
    await btn("复制学习提示词 坐标与投影").click();
    await expect(page.getByRole("textbox", { name: "学习提示词" })).toHaveValue(
      /前置要求：认识空间数据/,
    );
    await page.getByRole("dialog").getByText("关闭", { exact: true }).click();
    await btn("完成节点 认识空间数据").click();
    await expect(btn("完成节点 认识空间数据")).toHaveText("已掌握");
    await expect(btn("完成节点 坐标与投影")).toBeEnabled();
    await page.screenshot({
      path: info.outputPath("completed.png"),
      animations: "disabled",
    });
    await page
      .locator(".tree-context")
      .getByText("暂停", { exact: true })
      .click();
    await expect(page.locator(".tree-context .route-status")).toHaveText(
      "暂停",
    );
    await expect(btn("完成节点 坐标与投影")).toBeDisabled();
    await btn("独立开发 WebGIS 应用").click();
    await expect(btn("进入子树 GIS 空间分析 · 暂停")).toBeVisible();
    const card = page
      .getByRole("article")
      .filter({ hasText: "空间数据库" })
      .first();
    await card.getByRole("button", { name: "暂停", exact: true }).click();
    await expect(btn("进入子树 空间数据库 · 暂停")).toBeVisible();
    await card.getByRole("button", { name: "恢复", exact: true }).click();
    await expect(btn("进入子树 空间数据库 · 锁定")).toBeVisible();
    await btn("安排学习任务").click();
    await btn("选择目标中的技能").click();
    await expect(page.getByText(/暂无可选技能/)).toBeVisible();
  });
