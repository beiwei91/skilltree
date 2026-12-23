import { z } from "zod";
import {
  active,
  canPlan,
  find,
  state,
  today,
  type Data,
  type Item,
} from "../models";
import { operation, reshape, reshapeSummary } from "./reshape";
import { inspectPlan, schema, plan } from "./plan";
import { capacity, parts, paused, shift } from "./scheduler";

export type Intent = "create" | "schedule" | "adjust";
export type Options = {
  intent: Intent;
  route: string;
  start: string;
  days: number;
  task: string;
  onlyNew: boolean;
  node?: string;
  goalMode?: boolean;
  goalId?: string;
};
export const defaultsFor = (intent: Intent, date: string): Options => ({
  intent,
  route: "",
  start: date,
  days: 7,
  task: "",
  onlyNew: intent !== "adjust",
});
export function readReply(text: string) {
  if (text.length > 8_000_000) throw Error("回复太大，请分批处理。");
  const blocks = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  if (blocks.length > 1)
    throw Error("回复里有多段内容，请让 AI 合成一份建议。");
  try {
    return JSON.parse((blocks[0]?.[1] ?? text).trim());
  } catch {
    throw Error(
      "没有识别到完整的建议。请复制 AI 返回的完整代码块，或重新生成。",
    );
  }
}

export const fieldNames: Record<string, string> = {
  id: "标识",
  kind: "类型",
  title: "名称",
  description: "说明",
  category: "分类",
  tags: "标签",
  goalId: "所属目标",
  deleted: "移入回收站",
  route: "路线",
  stage: "阶段",
  node: "关联技能",
  project: "项目",
  task: "父任务",
  deps: "前置条件",
  priority: "优先级",
  minutes: "预计时间",
  date: "计划日期",
  due: "截止日期",
  start: "开始日期",
  finished: "完成日期",
  done: "已完成",
  fixed: "固定日期",
  split: "允许拆分",
  roll: "允许顺延",
  weight: "权重",
  paused: "暂停",
  goal: "学习目标",
  details: "详细内容",
  difficulty: "难度",
  icon: "图标",
  progress: "掌握程度",
  status: "学习状态",
  skip: "跳过前置",
  x: "水平位置",
  y: "垂直位置",
  collapsed: "折叠",
  url: "链接",
  favorite: "收藏",
  archive: "归档",
  type: "类别",
  rating: "评价",
  parts: "分日安排",
  schemaVersion: "计划格式版本",
  items: "建议列表",
  version: "条目版本",
};
export function adviceError(err: unknown) {
  if (err instanceof z.ZodError) {
    const path = err.issues[0].path;
    const label = fieldNames[String(path.at(-1))] || "内容";
    return (
      (typeof path[1] === "number"
        ? "第 " + (path[1] + 1) + " 项的"
        : "建议的") +
      label +
      "格式不正确。请把这条提示发给 AI，要求按原格式重新生成。"
    );
  }
  return err instanceof Error ? err.message : "无法读取建议，请重试。";
}

function indexDays(d: Data) {
  const days = new Map<string, { task: Item; minutes: number }[]>();
  for (const task of active(d, "任务")) {
    if (!task.done && paused(d, task)) continue;
    for (const part of parts(task)) {
      const list = days.get(part.date) ?? [];
      list.push({ task, minutes: part.minutes });
      days.set(part.date, list);
    }
  }
  return days;
}
export const total = (list: { minutes: number }[]) =>
  list.reduce((n, i) => n + i.minutes, 0);
export function dayChanges(before: Data, after: Data, changed: Set<string>) {
  const left = indexDays(before),
    right = indexDays(after);
  return [...new Set([...left.keys(), ...right.keys()])]
    .sort()
    .flatMap((date) => {
      const old = left.get(date) ?? [],
        next = right.get(date) ?? [];
      if (
        old.length === next.length &&
        !old.some(
          (x, i) =>
            changed.has(x.task.id) ||
            x.task.id !== next[i].task.id ||
            x.minutes !== next[i].minutes,
        )
      )
        return [];
      return [{ date, old, next, limit: capacity(after, date) }];
    });
}

const contentKeys = [
  "title",
  "description",
  "goal",
  "details",
  "minutes",
  "stage",
  "difficulty",
  "category",
  "tags",
] as const;
function selectedSkill(d: Data, o: Options) {
  const n = find(d, o.node || "");
  if (
    o.intent !== "adjust" ||
    !o.route ||
    !n ||
    n.deleted ||
    n.kind !== "节点" ||
    n.route !== o.route ||
    find(d, o.route)?.deleted
  )
    throw Error("节点已变更，请重新选择。");
  return n;
}

export function review(d: Data, input: unknown, opts: Options) {
  if (opts.node) {
    const n = selectedSkill(d, opts);
    const { items } = plan.parse(input);
    const p = items[0];
    if (
      items.length !== 1 ||
      p.kind !== "节点" ||
      p.id !== n.id ||
      p.version !== n.version ||
      (p.route !== undefined && p.route !== n.route)
    )
      throw Error("只能修改选中的节点。请检查节点 ID 和版本，或重新复制需求。");
    const allowed = new Set<string>([
      "id",
      "kind",
      "version",
      "route",
      ...contentKeys,
    ]);
    if (Object.keys(p).some((k) => !allowed.has(k)))
      throw Error(
        "单节点模式只允许修改学习内容、名称、分类、阶段、难度、标签和预计分钟。请移除其他字段。",
      );
    if (p.minutes === 0) throw Error("预计分钟需要大于零。");
    if (!contentKeys.some((k) => p[k] !== undefined && p[k] !== n[k]))
      throw Error("这份建议没有修改节点内容。");
    return {
      rows: [{ ...n, ...p }],
      conflicts: [],
      summary: "只更新当前节点，保留原有进度、连线与任务。",
    };
  }
  const scoped = opts.intent === "adjust" && !!opts.route;
  if (scoped && !active(d, "路线").some((r) => r.id === opts.route))
    throw Error("所选路线已变化。");
  if (
    scoped &&
    !opts.onlyNew &&
    typeof input === "object" &&
    input &&
    "action" in input
  ) {
    const op = operation.parse(input);
    const rows = reshape(d, opts.route, op);
    if (
      rows.some((n) => n.kind === "节点" && find(d, n.id)?.status === "已掌握")
    )
      throw Error("不可调整已掌握技能，请改为手动操作。");
    return { rows, conflicts: [], summary: reshapeSummary(rows) };
  }
  const packet = plan.parse(input);
  let progressConflict = false;
  for (const p of packet.items) {
    const old = find(d, p.id);
    if (old?.status === "已掌握" && old.kind === "节点")
      throw Error("请保留已掌握的技能。");
    if (
      (p.status !== undefined && p.status !== (old?.status ?? "可以学习")) ||
      (p.progress !== undefined && p.progress !== (old?.progress ?? 0)) ||
      (p.done !== undefined && p.done !== (old?.done ?? false))
    ) {
      if (scoped) throw Error("AI 不能代替你更新学习进度。");
      progressConflict = true;
    }
    if (scoped) {
      if (p.node && p.kind !== "任务")
        throw Error("节点不能引用其他路线的内容。");
      if (
        !["节点", "任务"].includes(p.kind) ||
        (old && (old.route !== opts.route || p.version !== old.version)) ||
        (p.route !== undefined && p.route !== opts.route)
      )
        throw Error("仅允许调整所选路线的节点和任务，修改时请保留版本号。");
      if (
        (p.project !== undefined && p.project !== (old?.project || "")) ||
        (p.task !== undefined && p.task !== (old?.task || "")) ||
        p.deps?.some((id) => {
          const dep = find(d, id);
          return dep && dep.route !== opts.route && !old?.deps.includes(id);
        })
      )
        throw Error("不能跨路线调整关联。");
    }
  }
  const { rows, conflicts } = inspectPlan(d, input, opts.task, opts.onlyNew);
  const proposed = new Map(d.items.map((i) => [i.id, i]));
  for (const row of rows) proposed.set(row.id, row);
  const next = { ...d, items: [...proposed.values()] };
  for (const row of rows) {
    const old = find(d, row.id);
    if (
      row.kind === "任务" &&
      ((old && !canPlan(d, old)) ||
        !canPlan(next, row) ||
        (!canPlan(d, row) && find(d, row.route)))
    )
      throw Error("暂停或锁定的路线不能安排任务，请先恢复路线或完成前置要求。");
    if (old?.kind === "路线" && old.paused && !row.paused)
      throw Error("请手动恢复暂停的路线。");
  }
  if (progressConflict)
    conflicts.push(
      "AI 建议包含学习进度变更。请移除进度变更后再导入，实际掌握状态由你确认。",
    );
  if (scoped && rows.some((r) => r.route !== opts.route))
    throw Error("建议超出所选路线。");
  if (opts.intent === "create" && opts.goalMode) {
    const goals = rows.filter((i) => i.kind === "目标"),
      routes = rows.filter((i) => i.kind === "路线");
    const id = opts.goalId || goals[0]?.id;
    if (
      (opts.goalId ? goals.length !== 0 : goals.length !== 1) ||
      !id ||
      !routes.length ||
      routes.some((r) => r.goalId !== id) ||
      rows.some(
        (i) => i.kind === "节点" && !routes.some((r) => r.id === i.route),
      )
    )
      throw Error(
        "请为一个目标建立子树，每条新路线填写相同的 goalId，节点归入新路线。",
      );
  }
  if (
    opts.intent === "create" &&
    rows.some(
      (i) =>
        !(opts.goalMode && i.kind === "目标") &&
        i.kind !== "路线" &&
        i.kind !== "节点",
    )
  )
    throw Error(
      "创建路线只接收路线和节点。含每日任务或项目时，请选择「调整现有计划」。",
    );
  if (!rows.length)
    throw Error("没有需要应用的变化。请检查是否已导入过这份建议。");
  if (opts.intent === "schedule") {
    const end = shift(opts.start, opts.days - 1);
    for (const i of rows) {
      if (i.kind !== "任务" || find(d, i.id))
        throw Error(
          "生成学习计划只接受新任务。修改已有内容请使用「调整现有计划」。",
        );
      if (opts.route && i.route !== opts.route)
        throw Error(i.title + " 不属于所选路线。");
      if (parts(i).some((p) => p.date < opts.start || p.date > end))
        throw Error(i.title + " 超出所选日期范围。请调整开始日期或天数。");
    }
  }
  return { rows, conflicts, summary: "" };
}

const instructions = {
  create:
    "创建一条新学习路线及技能树。仅新增路线、节点，不修改已有数据。每个节点设置路线 route、阶段 stage、前置节点 deps、目标 goal、步骤 details、预计分钟 minutes。合理分支，默认不要排每日任务。",
  schedule:
    "仅在指定日期范围和路线内新增任务，不修改已有条目。按每天剩余可用分钟分配，跳过休息日。用 node 关联已有技能，任务写具体步骤和验收标准，不重复已有任务。",
  adjust:
    "按用户要求增量调整路线、节点、任务、项目或里程碑。只返回有变化的条目，更新沿用原 id 和 version。不改已完成条目、锁定日期或用户设置。",
};
export function makePrompt(d: Data, request: string, o: Options) {
  if (o.node) {
    const n = selectedSkill(d, o);
    const ref = { kind: n.kind, id: n.id, version: n.version };
    return (
      "请按需求修改这一个技能节点。只返回一个 JSON 对象，保留 id、version、kind，只增加有变化的字段。minutes 为正整数分钟，其他字段为字符串，title 最长 240 字。不要返回进度、任务、依赖或其他节点。" +
      JSON.stringify({
        request,
        current: {
          ...ref,
          ...Object.fromEntries(contentKeys.map((k) => [k, n[k]])),
        },
        format: {
          schemaVersion: 1,
          items: [{ ...ref, details: "修改后的学习步骤" }],
        },
      })
    );
  }
  const { budget, week, overrides, zone, goal, phases } = d.settings;
  const schedule = o.intent === "schedule";
  const scoped = o.intent === "adjust" && !!o.route;
  if (
    schedule &&
    o.route &&
    !active(d, "路线").some((r) => r.id === o.route && canPlan(d, r))
  )
    throw Error("仅能为激活路线排期。");
  const guide =
    o.intent === "create" && o.goalMode
      ? (o.goalId
          ? "沿用已有目标，不返回目标条目。目标 ID 为 " + o.goalId
          : "新增一个 kind 为目标的条目。") +
        "将目标拆成多条路线，每条路线的 goalId 必须是目标 ID。路线可用 deps 指定前置路线。每条路线都创建节点，节点 route 为路线 ID，deps 只能指向同路线节点，写明 minutes、goal、details。不要安排任务。"
      : scoped
        ? "canSchedule 为 false 时只可编辑技能内容，不可安排任务。仅优化指定路线的节点和任务，保留已掌握、已完成和固定日期，禁止改进度。更新沿用 id 和 version。未变化的条目及字段省略。" +
          (o.onlyNew
            ? ""
            : '如要拆分或合并请单独返回一个操作，替代下述计划对象。例如 {"action":"split","id":"a","version":1,"titles":["基础","实践"]} 或 {"action":"merge","id":"a","version":1,"other":{"id":"b","version":1},"title":"综合练习"}。使用实际 ID 和版本。')
        : instructions[o.intent];
  const loads = schedule || scoped ? indexDays(d) : null;
  const selected = active(d, "任务").find((i) => i.id === o.task);
  if (o.task && (!selected || !canPlan(d, selected)))
    throw Error("选中的任务已变化，请重新选择。");
  // 新建路线不携带既有学习内容。按任务或路线限定上下文时，不发送其他条目的标题。
  const context =
    o.intent === "create"
      ? {}
      : {
          ...(scoped
            ? {
                route: o.route,
                days: Array.from({ length: 14 }, (_, n) => {
                  const date = shift(today(zone), n);
                  return {
                    date,
                    available: Math.max(
                      0,
                      capacity(d, date) - total(loads?.get(date) ?? []),
                    ),
                  };
                }),
              }
            : selected
              ? {}
              : schedule
                ? {
                    route: o.route || "不限",
                    days: Array.from({ length: o.days }, (_, n) => {
                      const date = shift(o.start, n);
                      return {
                        date,
                        available: Math.max(
                          0,
                          capacity(d, date) - total(loads?.get(date) ?? []),
                        ),
                      };
                    }),
                  }
                : { goal, phases, overrides }),
          budget,
          week,
          current: d.items
            .filter(
              (i) =>
                !i.deleted &&
                ((scoped && i.kind !== "任务") || canPlan(d, i)) &&
                (schedule || scoped
                  ? ["路线", "节点", "任务"]
                  : ["路线", "节点", "任务", "项目", "里程碑"]
                ).includes(i.kind),
            )
            .filter((i) =>
              selected
                ? i.id === selected.id
                : !o.route || i.route === o.route || i.id === o.route,
            )
            .map((i) => ({
              id: i.id,
              kind: i.kind,
              title: i.title,
              version: i.version,
              date: i.date,
              due: i.due,
              route: i.route,
              node: i.node,
              ...(scoped ? { goal: i.goal, stage: i.stage } : {}),
              project: i.project,
              task: i.task,
              minutes: i.minutes,
              parts: i.parts,
              done: i.done,
              progress: i.progress,
              status: i.kind === "节点" ? state(d, i) : undefined,
              deps: i.deps,
              priority: i.priority,
              paused: i.paused,
              ...(scoped ? { canSchedule: canPlan(d, i) } : {}),
              fixed: i.fixed,
            })),
        };
  return (
    guide +
    (o.task ? "只修改指定的这一项。" : "") +
    (o.onlyNew ? "只新增。" : "") +
    (scoped && !o.onlyNew ? "除单独的拆分或合并操作外，" : "") +
    '只返回一个 JSON 对象 {"schemaVersion":1,"items":[...]}。新建须包含 kind、唯一英文数字短横线 id 和 title。依赖使用同类条目 ID，任务必填 date 和 minutes，日期 YYYY-MM-DD，周日为 0，时间单位分钟。不要返回备份、脚本、笔记或密钥。' +
    JSON.stringify({ today: today(zone), zone, ...context, request, schema })
  );
}
