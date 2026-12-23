import { z } from "zod";
export const kinds = [
  "目标",
  "路线",
  "节点",
  "任务",
  "项目",
  "里程碑",
  "笔记",
  "资料",
  "记录",
] as const;
export type Kind = (typeof kinds)[number];
export const statuses = [
  "锁定",
  "可以学习",
  "学习中",
  "待复习",
  "已掌握",
  "已暂停",
] as const;
export const day = z.union([z.iso.date(), z.literal("")]);
const id = z.string().regex(/^[\w-]{1,100}$/);
const int = z.number().int().nonnegative();
const meta = { id, created: int, updated: int, version: int };
export const fields = z.strictObject({
  ...meta,
  kind: z.enum(kinds),
  title: z.string().trim().min(1).max(240),
  description: z.string(),
  category: z.string(),
  tags: z.string(),
  goalId: z.union([id, z.literal("")]).optional(),
  route: z.string(),
  stage: z.string(),
  node: z.string(),
  project: z.string(),
  task: z.string(),
  deps: z.array(id),
  priority: z.number().int().min(1).max(3),
  minutes: int.max(1000000),
  date: day,
  due: day,
  start: day,
  finished: day,
  done: z.boolean(),
  fixed: z.boolean(),
  split: z.boolean(),
  roll: z.boolean(),
  weight: z.number().positive().max(10000),
  deleted: z.boolean(),
  paused: z.boolean(),
  goal: z.string(),
  details: z.string(),
  difficulty: z.string(),
  icon: z.string(),
  progress: int.max(100),
  status: z.enum(statuses),
  skip: z.boolean(),
  x: z.number().nullable(),
  y: z.number().nullable(),
  collapsed: z.boolean(),
  url: z.union([z.literal(""), z.url({ protocol: /^https?$/ })]),
  favorite: z.boolean(),
  archive: z.boolean(),
  type: z.string(),
  rating: z.string(),
  reward: z.string(),
  parts: z.array(
    z.strictObject({ date: z.iso.date(), minutes: int.positive() }),
  ),
});
export type Item = z.infer<typeof fields>;
export function uid() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
}
export const metadata = () => ({
  id: uid(),
  created: Date.now(),
  updated: Date.now(),
  version: 1,
});
export function item(
  kind: Kind,
  title: string,
  opts: Partial<Item> = {},
): Item {
  return {
    ...metadata(),
    kind,
    title,
    description: "",
    category: "",
    tags: "",
    route: "",
    stage: "",
    node: "",
    project: "",
    task: "",
    deps: [],
    priority: 2,
    minutes: 30,
    date: "",
    due: "",
    start: "",
    finished: "",
    done: false,
    fixed: false,
    split: false,
    roll: true,
    weight: 1,
    deleted: false,
    paused: false,
    goal: "",
    details: "",
    difficulty: "入门",
    icon: "",
    progress: 0,
    status: "可以学习",
    skip: false,
    x: null,
    y: null,
    collapsed: false,
    url: "",
    favorite: false,
    archive: false,
    type: "网页",
    rating: "",
    reward: "",
    parts: [],
    ...opts,
  };
}
export const settings = z.strictObject({
  ...meta,
  name: z.string(),
  profile: z.string(),
  goal: z.string(),
  budget: int.max(1440),
  week: z.array(int.max(6)),
  overrides: z.record(z.iso.date(), int.max(1440)),
  slot: z.string(),
  zone: z.string().refine((v) => {
    try {
      new Intl.DateTimeFormat("zh", { timeZone: v });
      return true;
    } catch {
      return false;
    }
  }),
  dark: z.boolean(),
  game: z.boolean(),
  motion: z.boolean(),
  pause: z.boolean(),
  pet: z.boolean(),
  categories: z.string(),
  phases: z.string(),
  backup: int,
  notify: z.boolean(),
  endpoint: z.string(),
  model: z.string(),
  temperature: z.number().min(0).max(2),
});
export const timer = z.strictObject({
  ...meta,
  task: z.string(),
  node: z.string(),
  project: z.string(),
  since: int,
  elapsed: int,
  limit: int,
  rest: int,
  break: z.boolean(),
});
export const backup = z.strictObject({
  schemaVersion: z.literal(1),
  settings,
  items: z.array(fields).max(15000),
  timer: timer.nullable(),
  pet: z.strictObject({
    ...meta,
    name: z.string(),
    skin: z.string(),
    awards: z.record(z.string(), z.tuple([int, z.string()])),
  }),
});
export type Data = z.infer<typeof backup>;
export type Config = Data["settings"];
export const active = (d: Data, k: Kind) =>
  d.items.filter((i) => i.kind === k && !i.deleted);
export const find = (d: Data, id: string) => d.items.find((i) => i.id === id);
export const actual = (d: Data, i: Item) =>
  active(d, "记录")
    .filter(
      (r) =>
        r[
          i.kind === "节点" ? "node" : i.kind === "项目" ? "project" : "task"
        ] === i.id,
    )
    .reduce((a, b) => a + b.minutes, 0);
export function today(zone = "Asia/Shanghai") {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(
    new Date(),
  );
}
export function pendingRoutes(d: Data, route?: Item) {
  if (!route?.goalId || !route.deps.length) return [];
  const routes = new Map(active(d, "路线").map((r) => [r.id, r]));
  const nodes = active(d, "节点");
  const owners = new Map(nodes.map((n) => [n.id, n.route]));
  const populated = new Set(nodes.map((n) => n.route));
  const pending = new Set(
    nodes.filter((n) => n.status !== "已掌握").map((n) => n.route),
  );
  for (const t of active(d, "任务")) {
    const key = owners.get(t.node) || t.route;
    if (key) populated.add(key);
    if (!t.done) pending.add(key);
  }
  const visited = new Set<string>();
  function unfinished(id: string): boolean {
    if (!populated.has(id) || pending.has(id)) return true;
    if (visited.has(id)) return false;
    visited.add(id);
    if (routes.get(id)?.deps.some(unfinished)) {
      pending.add(id);
      return true;
    }
    return false;
  }
  return route.deps.filter(unfinished);
}
export function routeState(d: Data, route: Item) {
  if (route.paused) return "暂停";
  return pendingRoutes(d, route).length ? "锁定" : "激活";
}
export function canPlan(d: Data, i: Item) {
  const id =
    i.kind === "路线"
      ? i.id
      : (i.kind === "任务" && i.node ? find(d, i.node)?.route : "") || i.route;
  if (!id) return true;
  const route = find(d, id);
  return (
    !!route &&
    !route.deleted &&
    route.kind === "路线" &&
    routeState(d, route) === "激活"
  );
}
export function state(d: Data, i: Item) {
  if (i.paused || find(d, i.route)?.paused || i.status === "已暂停")
    return "已暂停";
  if (i.status === "已掌握") return i.status;
  if (
    pendingRoutes(d, find(d, i.route)).length ||
    (!i.skip && i.deps.some((key) => find(d, key)?.status !== "已掌握"))
  )
    return "锁定";
  return i.status === "锁定" ? "可以学习" : i.status;
}
export function downstream(items: Item[], id: string) {
  const set = new Set([id]);
  for (let n = 0; n < items.length; n++) {
    const size = set.size;
    for (const i of items) if (i.deps.some((k) => set.has(k))) set.add(i.id);
    if (size === set.size) break;
  }
  return items.filter((i) => i.id !== id && set.has(i.id));
}
export function validate(data: Data) {
  const d = backup.parse(data),
    map = new Map(d.items.map((i) => [i.id, i]));
  if (map.size !== d.items.length) throw Error("存在重复 ID");
  const seen = new Set<string>(),
    path = new Set<string>();
  function visit(i: Item) {
    if (path.has(i.id)) throw Error("不允许循环依赖");
    if (seen.has(i.id) || i.deleted) return;
    if (
      i.goalId &&
      (i.kind !== "路线" ||
        map.get(i.goalId)?.kind !== "目标" ||
        map.get(i.goalId)?.deleted)
    )
      throw Error(i.title + " 的整体目标无效");
    path.add(i.id);
    for (const key of i.deps) {
      const p = map.get(key);
      if (
        !p ||
        p.deleted ||
        i.kind !== p.kind ||
        (i.kind === "路线" &&
          (i.goalId || p.goalId) &&
          i.goalId !== p.goalId) ||
        (i.kind === "节点" && i.route !== p.route)
      )
        throw Error(i.title + " 的依赖无效");
      visit(p);
    }
    for (const [key, kind] of [
      ["node", "节点"],
      ["route", "路线"],
      ["task", "任务"],
      ["project", "项目"],
    ] as const)
      if (i[key] && map.get(i[key])?.kind !== kind)
        throw Error(i.title + " 的关联无效");
    if (i.kind === "任务" && (!i.date || !i.minutes))
      throw Error("任务日期与预计耗时不能为空");
    if (i.kind === "记录" && (!i.date || !i.minutes))
      throw Error("记录需要日期与正整数分钟");
    if (i.kind === "任务" && i.task) {
      const parent = map.get(i.task)!;
      if (parent.task || parent === i) throw Error("子任务只能关联一级任务");
    }
    path.delete(i.id);
    seen.add(i.id);
  }
  d.items.forEach(visit);
  return d;
}
