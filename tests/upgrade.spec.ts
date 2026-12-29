import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const ExcelJS: typeof import("exceljs") = createRequire(import.meta.url)(
  "exceljs/dist/exceljs.min.js",
);
test("替换离线缓存后保留数据", async ({ page: p }) => {
  let version = 1;
  const server = createServer(async (req, res) => {
    const path = req.url || "/";
    if (path === "/sw.js") {
      const code = readFileSync("dist/sw.js", "utf8").replace(
        /(url:"index.html",revision:")[^"]+/,
        "$1version-" + version,
      );
      res.writeHead(200, {
        "Content-Type": "text/javascript",
        "Cache-Control": "no-store",
      });
      res.end(code + "\n// version " + version);
    } else {
      const response = await fetch("http://127.0.0.1:4181" + path);
      res.writeHead(response.status, {
        "Content-Type": response.headers.get("content-type") || "text/plain",
      });
      res.end(Buffer.from(await response.arrayBuffer()));
    }
  });
  await new Promise<void>((r) => server.listen(4193, "127.0.0.1", r));
  try {
    await p.goto("http://127.0.0.1:4193/");

    await p.getByText("添加任务").click();
    await p.getByLabel("名称", { exact: true }).fill("跨版本任务");
    await p.getByText("保存", { exact: true }).click();
    await expect(
      p.getByRole("button", { name: "跨版本任务", exact: true }),
    ).toBeVisible();
    await p.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await p.reload();
    version++;
    await p.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      await new Promise<void>((resolve, reject) => {
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          () => resolve(),
          { once: true },
        );
        reg.update().catch(reject);
      });
    });
    await p.reload();
    await expect(
      p.getByRole("button", { name: "跨版本任务", exact: true }),
    ).toBeVisible();
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
test("Excel 导出、编辑与合并", async ({ page: p }, info) => {
  // 在默认学习日导入当天的任务。
  await p.clock.install({ time: new Date("2026-12-23T10:00:00+08:00") });
  await p.goto("/");
  await p.getByText("添加任务").click();
  await p.getByLabel("名称", { exact: true }).fill("表格任务");
  await p.getByText("保存", { exact: true }).click();
  await expect(
    p.getByRole("button", { name: "表格任务", exact: true }),
  ).toBeVisible();
  await p.getByText("设置").first().click();
  const wait = p.waitForEvent("download");
  await p.getByText("计划文件与 Excel").click();
  await p.getByText("Excel 导出任务").click();
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(
    Uint8Array.from(readFileSync(await (await wait).path())).buffer,
  );
  const sheet = book.worksheets[0];
  expect(sheet.rowCount).toBe(2);
  sheet.getCell("B2").value = "更新后的实践";
  const dest = info.outputPath("tasks.xlsx");
  writeFileSync(dest, Buffer.from(await book.xlsx.writeBuffer()));
  await p.locator('input[accept=".xlsx"]').setInputFiles(dest);
  await p.getByText("确认导入 1 项").click({ timeout: 5000 });
  await expect(p.getByRole("status")).toContainText("已导入");
});
