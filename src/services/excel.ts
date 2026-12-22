import { type Item, uid } from "../models";
import { download } from "./files";
import { Workbook } from "exceljs";
const keys = [
  "id",
  "title",
  "date",
  "minutes",
  "category",
  "priority",
  "due",
  "description",
  "node",
  "project",
  "task",
  "done",
  "fixed",
  "split",
  "roll",
  "weight",
  "deps",
  "route",
  "version",
] as const;
const labels = [
  "ID",
  "标题",
  "日期",
  "分钟",
  "分类",
  "优先级",
  "截止日期",
  "描述",
  "节点ID",
  "项目ID",
  "任务ID",
  "完成",
  "锁定",
  "拆分",
  "顺延",
  "权重",
  "依赖ID",
  "路线ID",
  "版本",
];
export function safe(v: unknown) {
  return typeof v === "string" && /^\s*[=+@-]/.test(v) ? "'" + v : v;
}
export async function excel(rows: Item[], name: string) {
  const book = new Workbook(),
    sheet = book.addWorksheet(name);
  sheet.addRow(labels);
  for (const row of rows)
    sheet.addRow(
      keys.map((k) => safe(Array.isArray(row[k]) ? row[k].join(",") : row[k])),
    );
  sheet.columns.forEach((col) => (col.width = 22));
  sheet.getRow(1).font = { bold: true };
  download(name + ".xlsx", new Blob([await book.xlsx.writeBuffer()]));
}
export async function readExcel(file: File) {
  if (file.size > 3000000) throw Error("Excel 不能超过 3 MB");
  const book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet = book.worksheets[0];
  if (
    !sheet ||
    sheet.rowCount > 3001 ||
    sheet.columnCount > keys.length ||
    sheet.getCell("B1").text !== "标题"
  )
    throw Error("请使用导出模板，最多 3000 行任务");
  const items: Record<string, unknown>[] = [];
  sheet.eachRow((row, j) => {
    if (j === 1) return;
    const entry: Record<string, unknown> = { id: uid(), kind: "任务" };
    row.eachCell((cell, n) => {
      if (
        cell.formula ||
        (typeof cell.value === "object" && !(cell.value instanceof Date))
      )
        throw Error("只接受普通单元格");
      const key = keys[n - 1],
        v =
          cell.value instanceof Date
            ? cell.value.toISOString().slice(0, 10)
            : cell.text;
      if (!v) return;
      entry[key] = ["minutes", "weight", "priority", "version"].includes(key)
        ? Number(v)
        : ["done", "fixed", "split", "roll"].includes(key)
          ? /^(true|是|1)$/i.test(v)
          : key === "deps"
            ? v.split(",")
            : v;
    });
    items.push(entry);
  });
  return { schemaVersion: 1, items };
}
