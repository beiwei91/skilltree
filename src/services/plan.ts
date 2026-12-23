import { z } from "zod";
import {
  fields,
  item,
  find,
  validate,
  type Data,
  type Item,
  active,
} from "../models";
import { capacity, parts, paused } from "./scheduler";
const patch = fields
  .omit({
    created: true,
    updated: true,
    deleted: true,
    reward: true,
    finished: true,
  })
  .partial()
  .extend({
    id: fields.shape.id,
    kind: z.enum(["目标", "路线", "节点", "任务", "项目", "里程碑"]),
  });
export const plan = z.strictObject({
  schemaVersion: z.literal(1),
  items: z.array(patch).max(3000),
});
export const schema = z.toJSONSchema(plan);
export const example = {
  schemaVersion: 1,
  items: [
    { kind: "路线", id: "intro", title: "新学习路线" },
    {
      kind: "节点",
      route: "intro",
      id: "intro-1",
      title: "建立练习仓库",
      minutes: 30,
    },
  ],
};
export function exportPlan(d: Data, tree = false) {
  const keys = Object.keys(patch.shape);
  return plan.parse({
    schemaVersion: 1,
    items: d.items
      .filter(
        (i) =>
          !i.deleted &&
          (tree
            ? ["目标", "路线", "节点"]
            : ["目标", "任务", "路线", "节点", "项目", "里程碑"]
          ).includes(i.kind),
      )
      .map((i) =>
        Object.fromEntries(
          Object.entries(i).filter(
            ([k]) => keys.includes(k) && !(tree && k === "project"),
          ),
        ),
      ),
  });
}
export function propose(d: Data, input: unknown, scope = "", create = false) {
  const { rows, conflicts } = inspectPlan(d, input, scope, create);
  if (conflicts.length) throw Error(conflicts[0]);
  return rows;
}
// 结构错误直接拒绝。时间冲突保留模拟结果用于解释，不能写入。
export function inspectPlan(
  d: Data,
  input: unknown,
  scope = "",
  create = false,
) {
  const conflicts: string[] = [];
  const data = structuredClone(d),
    seen = new Set<string>(),
    rows: Item[] = [];
  for (const p of plan.parse(input).items) {
    if (seen.has(p.id))
      throw Error("有重复条目，请让 AI 为每个新条目分配不同的标识。");
    seen.add(p.id);
    if (scope && p.id !== scope) throw Error("只能修改指定任务");
    const old = find(data, p.id);
    if (
      old &&
      (create ||
        old.deleted ||
        old.kind !== p.kind ||
        (p.version !== undefined && old.version !== p.version))
    )
      throw Error(
        (create
          ? "仅新增模式不能修改已有条目。请切换到调整现有计划或重新生成。"
          : "条目类型或版本已变化，请重新获取建议。") + old.title,
      );
    const next = item(p.kind, "", { ...old, ...p });
    if (!next.title.trim()) throw Error("有新增条目缺少名称，请补充后重试。");
    next.title = next.title.trim();
    if (old && JSON.stringify(next) === JSON.stringify(old)) continue;
    if (
      old &&
      !p.parts &&
      (next.minutes !== old.minutes || next.date !== old.date)
    )
      next.parts = [];
    if (
      old?.done ||
      (old?.fixed &&
        (next.date !== old.date ||
          !next.fixed ||
          JSON.stringify(next.parts) !== JSON.stringify(old.parts)))
    )
      throw Error("已完成或已锁定：" + old.title);
    if (next.kind === "任务") {
      if (!next.date || !next.minutes) throw Error("任务缺少日期或耗时");
      if (next.done && next.deps.some((id) => !find(data, id)?.done))
        throw Error("请先完成前置任务");
      if (
        next.parts.length &&
        (next.parts[0].date !== next.date ||
          (!next.split && next.parts.length > 1) ||
          next.parts.some(
            (part, j) => j > 0 && part.date <= next.parts[j - 1].date,
          ))
      )
        throw Error("拆分日期冲突");
    }
    if (next.kind === "节点" && !next.route)
      throw Error(next.title + " 缺少所属路线，请让 AI 补全路线关联。");
    if (old) Object.assign(old, next);
    else data.items.push(next);
    rows.push(next);
  }
  for (const row of rows)
    if (row.kind === "任务" && row.node) {
      row.route = find(data, row.node)?.route || "";
      find(data, row.id)!.route = row.route;
    }
  validate(data);
  const loads = new Map<string, number>();
  for (const i of active(data, "任务")) {
    if (!i.done && paused(data, i)) continue;
    if (
      !i.done &&
      i.deps.some((id) => {
        const p = find(data, id)!;
        return !p.done && (paused(data, p) || parts(p).at(-1)!.date > i.date);
      })
    )
      conflicts.push(i.title + " 的前置任务尚未排好，请调整先后顺序。");
    if (!i.done && i.due && parts(i).at(-1)!.date > i.due && seen.has(i.id))
      conflicts.push(i.title + " 计划完成时间晚于截止日 " + i.due + "。");
    for (const p of parts(i)) {
      const load = (loads.get(p.date) || 0) + p.minutes;
      loads.set(p.date, load);
    }
  }
  for (const [date, load] of loads) {
    const limit = capacity(data, date);
    if (load > limit)
      conflicts.push(
        date +
          " 超出容量 " +
          (load - limit) +
          " 分钟" +
          (limit === 0 ? "（休息日）" : "") +
          "。",
      );
  }
  return { rows, conflicts };
}
