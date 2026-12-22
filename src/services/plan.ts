import { z } from "zod";
import {
  fields,
  item,
  find,
  validate,
  type Data,
  type Item,
  active,
  today,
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
    kind: z.enum(["路线", "节点", "任务", "项目", "里程碑"]),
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
            ? ["路线", "节点"]
            : ["任务", "路线", "节点", "项目", "里程碑"]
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
  const data = structuredClone(d),
    seen = new Set<string>(),
    rows: Item[] = [];
  for (const p of plan.parse(input).items) {
    if (seen.has(p.id)) throw Error("重复 ID " + p.id);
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
      throw Error("ID、类型或版本冲突：" + old.title);
    const next = item(p.kind, "", { ...old, ...p });
    if (old && JSON.stringify(next) === JSON.stringify(old)) continue;
    if (old?.done || (old?.fixed && next.date !== old.date))
      throw Error("已完成或已锁定：" + old.title);
    if (next.kind === "任务") {
      if (!next.date || !next.minutes) throw Error("任务缺少日期或耗时");
      if (!p.parts && (p.minutes !== undefined || p.date !== undefined))
        next.parts = [];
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
    if (next.kind === "节点" && !next.route) throw Error("请提供路线 ID");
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
      throw Error("依赖时间冲突：" + i.title);
    if (!i.done && i.due && parts(i).at(-1)!.date > i.due && seen.has(i.id))
      throw Error("截止日期冲突：" + i.title);
    for (const p of parts(i)) {
      const load = (loads.get(p.date) || 0) + p.minutes;
      if (load > capacity(data, p.date))
        throw Error(
          p.date + " 超出容量 " + (load - capacity(data, p.date)) + " 分钟",
        );
      loads.set(p.date, load);
    }
  }
  return rows;
}
export function prompt(d: Data, request: string) {
  const { goal, budget, week, overrides, zone, phases } = d.settings;
  return (
    "只返回 JSON 对象，items 仅含新增或变更项。更新沿用 id 和 version，新建使用英文数字短横线 ID。依赖使用 ID，学习日 0 为星期日，时间单位分钟。" +
    JSON.stringify({
      today: today(zone),
      zone,
      goal,
      budget,
      week,
      overrides,
      phases,
      request,
      current: exportPlan(d).items.map((i) => ({
        id: i.id,
        kind: i.kind,
        title: i.title,
        version: i.version,
        date: i.date,
        due: i.due,
        node: i.node,
        route: i.route,
        minutes: i.minutes,
        done: i.done,
        progress: i.progress,
        status: i.status,
        deps: i.deps,
        priority: i.priority,
        paused: i.paused,
        fixed: i.fixed,
      })),
      schema,
    })
  );
}
