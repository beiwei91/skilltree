import { test, expect } from "vitest";
import { createWorkspace } from "../data/empty";
import { item, find, active, state, validate } from "../models";
import { availableSkills, skillTaskType } from "../services/study";
import { exportPlan, propose } from "../services/plan";
import { reshape } from "../services/reshape";
import { review, makePrompt, defaultsFor } from "../services/advice";
import { simulate } from "../components/ai/Preview";

const date = "2030-01-07",
  opts = { ...defaultsFor("adjust", date), route: "r" };
function fixture() {
  const d = createWorkspace();
  d.items = [
    item("路线", "主线", { id: "r" }),
    item("节点", "起点", {
      id: "a",
      route: "r",
      minutes: 31,
      progress: 40,
      status: "学习中",
    }),
    item("节点", "实践", { id: "b", route: "r", deps: ["a"] }),
    item("节点", "后续", { id: "c", route: "r", deps: ["b"] }),
    item("任务", "待办", { date, node: "b", route: "r", type: skillTaskType }),
    item("任务", "完成", { date, node: "b", route: "r", done: true }),
    item("笔记", "旧笔记", { node: "b" }),
    item("记录", "旧记录", { node: "b", date }),
    item("路线", "其他内容", { id: "s" }),
  ];
  return validate(d);
}
test("旧版无目标工作区和备份保持不变，归入子树后可导出", () => {
  const d = fixture();
  expect(validate(JSON.parse(JSON.stringify(d)))).toEqual(d);
  expect(find(d, "r")?.goalId).toBeUndefined();
  d.items.push(item("目标", "验收", { id: "g" }));
  find(d, "r")!.goalId = "g";
  const rows = propose(createWorkspace(), exportPlan(d, true));
  expect(rows.find((i) => i.id === "r")?.goalId).toBe("g");
  expect(rows.find((i) => i.id === "a")?.progress).toBe(40);
});
test("前置子树为空或未学完时不解锁，拒绝循环和跨目标", () => {
  const d = fixture(),
    r = find(d, "r")!,
    s = find(d, "s")!,
    a = find(d, "a")!;
  d.items.push(item("目标", "测试", { id: "g" }));
  r.goalId = "g";
  r.deps = ["s"];
  expect(() => validate(d)).toThrow();
  s.goalId = "g";
  expect(state(d, a)).toBe("锁定");
  expect(availableSkills(d)).not.toContain(a);
  const n = item("节点", "前置", { route: "s" });
  d.items.push(n);
  expect(state(d, a)).toBe("锁定");
  n.status = "已掌握";
  expect(availableSkills(d)).toContain(a);
  s.deps = ["r"];
  expect(() => validate(d)).toThrow("循环");
});
test("拆分预览不写库，保留耗时、进度与下游关系", () => {
  const d = fixture(),
    before = structuredClone(d);
  const op = {
    action: "split",
    id: "a",
    version: 1,
    titles: ["甲", "乙", "丙"],
  };
  const { rows } = review(d, op, opts);
  const after = simulate(d, rows, 1).after;
  expect(d).toEqual(before);
  const nodes = active(after, "节点");
  expect(nodes.reduce((sum, i) => sum + i.minutes, 0)).toBe(91);
  expect(find(after, "a")?.progress).toBe(40);
  expect(find(after, "b")?.deps).toEqual([nodes.at(-1)?.id]);
  expect(nodes.at(-1)?.deps).toEqual([nodes.at(-2)?.id]);
  expect(() => review(d, { ...op, version: 2 }, opts)).toThrow();
});
test("合并仅转移待办，历史、时间和笔记不变，拒绝引入环", () => {
  const d = fixture();
  const op = {
    action: "merge" as const,
    id: "a",
    version: 1,
    other: { id: "b", version: 1 },
    title: "整合",
  };
  const after = simulate(d, reshape(d, "r", op), 1).after;
  expect(find(after, "b")?.deleted).toBe(true);
  expect(find(after, "c")?.deps).toEqual(["a"]);
  expect(after.items[4]).toMatchObject({
    node: "a",
    date,
    minutes: 30,
    type: "合并前练习",
  });
  expect(after.items.slice(5)).toEqual(d.items.slice(5));
  expect(() =>
    reshape(d, "r", { ...op, other: { id: "c", version: 1 } }),
  ).toThrow("循环");
});
test("限定路线时拒绝越界、编造进度或修改已掌握技能", () => {
  const d = fixture();
  const prompt = makePrompt(d, "简化", opts);
  expect(prompt).not.toContain("其他内容");
  expect(prompt).not.toContain("旧笔记");
  const apply = (p: object) =>
    review(
      d,
      {
        schemaVersion: 1,
        items: [{ kind: "节点", version: 1, id: "a", title: "改名", ...p }],
      },
      opts,
    );
  expect(() => apply({ route: "s" })).toThrow();
  expect(() => apply({ progress: 100 })).toThrow();
  find(d, "a")!.status = "已掌握";
  expect(() => apply({})).toThrow();
  expect(() =>
    review(
      d,
      { action: "split", id: "a", version: 1, titles: ["甲", "乙"] },
      opts,
    ),
  ).toThrow();
});
test("AI 一次创建目标和多条路线，校验关联", () => {
  const d = createWorkspace();
  const packet = {
    schemaVersion: 1,
    items: [
      { kind: "目标", id: "g", title: "目标" },
      { kind: "路线", id: "one", title: "初级", goalId: "g" },
      { kind: "路线", id: "two", title: "进阶", goalId: "g", deps: ["one"] },
      { kind: "节点", id: "n", title: "练习", route: "one" },
      { kind: "节点", id: "m", title: "实践", route: "two" },
    ],
  };
  const o = { ...defaultsFor("create", date), goalMode: true };
  expect(review(d, packet, o).rows).toHaveLength(5);
  packet.items[2].goalId = "";
  expect(() => review(d, packet, o)).toThrow();
});
test("单节点提示不含相邻节点或任务，禁止越界、修改进度和过期回复", () => {
  const d = fixture(),
    o = { ...opts, node: "a" };
  const a = find(d, "a")!;
  a.details = "要优化的内容";
  a.status = "已掌握";
  a.progress = 100;
  const prompt = makePrompt(d, "丰富练习", o);
  expect(prompt).toContain(a.details);
  for (const s of ["实践", "待办", "旧笔记", "其他内容"])
    expect(prompt).not.toContain(s);
  const p = { kind: "节点", id: "a", version: 1, details: "新内容" };
  const check = (items: unknown[]) => review(d, { schemaVersion: 1, items }, o);
  for (const bad of [
    { id: "b" },
    { version: 2 },
    { progress: 10 },
    { deps: [] },
    { route: "s" },
    { kind: "任务" },
  ])
    expect(() => check([{ ...p, ...bad }])).toThrow();
  expect(() => check([p, { ...p, id: "b" }])).toThrow();
  const { rows } = check([p]);
  const after = simulate(d, rows, 3, [], true).after;
  expect(after.items).toEqual(
    d.items.map((i) => (i.id === "a" ? { ...i, details: "新内容" } : i)),
  );
  expect(after.pet).toEqual(d.pet);
});
