import { z } from "zod";
import {
  active,
  find,
  item,
  validate,
  fields,
  type Data,
  type Item,
} from "../models";
import { skillTaskType } from "./study";

const ref = z.strictObject({
  id: fields.shape.id,
  version: fields.shape.version,
});
export const operation = z.discriminatedUnion("action", [
  ref.extend({
    action: z.literal("split"),
    titles: z.array(fields.shape.title).min(2).max(12),
  }),
  ref.extend({
    action: z.literal("merge"),
    other: ref,
    title: fields.shape.title,
  }),
]);
export type Operation = z.infer<typeof operation>;
const unique = (ids: string[]) => [...new Set(ids)];
// Only change the live graph and pending work. Historical references retain their original IDs.
export function reshape(before: Data, route: string, op: Operation) {
  const d = structuredClone(before);
  function resolve(key: z.infer<typeof ref>) {
    const n = find(d, key.id);
    if (
      !n ||
      n.deleted ||
      n.kind !== "节点" ||
      n.route !== route ||
      key.version !== n.version ||
      !route ||
      find(d, route)?.deleted
    )
      throw Error("节点或所属路线已变化，请重新选择。");
    if (
      d.timer?.node === n.id ||
      (d.timer?.task && find(d, d.timer.task)?.node === n.id)
    )
      throw Error("请先结束这个节点的专注计时。");
    return n;
  }
  const first = resolve(op);
  const nodes = active(d, "节点").filter((n) => n.route === route);
  function redirect(from: string, to: string) {
    for (const n of nodes)
      if (!n.deleted && n.id !== to && n.deps.includes(from))
        n.deps = unique(n.deps.map((id) => (id === from ? to : id)));
  }
  if (op.action === "split") {
    const titles = op.titles.map((s) => s.trim());
    if (new Set(titles).size !== titles.length)
      throw Error("每一部分需要不同的名称。");
    const count = titles.length,
      total = first.minutes;
    const duration = (j: number) =>
      Math.floor(total / count) + (j < total % count ? 1 : 0);
    first.title = titles[0];
    first.minutes = duration(0);
    first.collapsed = false;
    let prev = first;
    for (const [j, title] of titles.entries()) {
      if (!j) continue;
      prev = item("节点", title, {
        route,
        project: first.project,
        category: first.category,
        stage: first.stage,
        difficulty: first.difficulty,
        minutes: duration(j),
        deps: [prev.id],
      });
      d.items.push(prev);
    }
    redirect(first.id, prev.id);
  } else {
    const other = resolve(op.other);
    if (other.id === first.id) throw Error("请选择另一个节点。");
    const [keep, drop] =
      first.status === "已掌握" && other.status !== "已掌握"
        ? [other, first]
        : [first, other];
    keep.deps = unique([...keep.deps, ...drop.deps]).filter(
      (id) => id !== keep.id && id !== drop.id,
    );
    keep.minutes += drop.minutes;
    if (keep.minutes > 1000000) throw Error("合计时长过大，请先调整预计时间。");
    for (const k of ["description", "goal", "details", "tags"] as const)
      keep[k] = [keep[k], drop[k]]
        .filter(Boolean)
        .join(k === "tags" ? "，" : "\n\n");
    keep.title = op.title;
    keep.collapsed = false;
    drop.deleted = true;
    redirect(drop.id, keep.id);
    for (const t of active(d, "任务")) {
      if (t.done || ![drop.id, keep.id].includes(t.node)) continue;
      t.node = keep.id;
      t.route = route;
      if (t.type === skillTaskType) t.type = "合并前练习";
    }
  }
  validate(d);
  const old = new Map(before.items.map((n) => [n.id, n]));
  return d.items.filter(
    (n) => JSON.stringify(old.get(n.id)) !== JSON.stringify(n),
  );
}
export function reshapeSummary(rows: Item[]) {
  const deleted = rows.find((i) => i.deleted);
  return deleted
    ? "「" +
        deleted.title +
        "」移入回收站，历史记录和笔记仍关联原节点。保留主节点进度，若只有一个未掌握则保留它。未完成任务转为普通练习，不会自动点亮合并节点。"
    : "第一部分保留原进度、内容和任务。其余部分从零开始，按顺序解锁，原后续节点接到最后一部分。";
}
