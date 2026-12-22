import { test, expect } from "vitest";
import { createWorkspace } from "../data/empty";
import { item, active, validate, state, find, type Data } from "../models";
import { award } from "../stores";
import { capacity, onDay, schedule, parts } from "../services/scheduler";
import { propose, example, exportPlan } from "../services/plan";
import { safe } from "../services/excel";
const from = "2030-01-07";
function fixture() {
  const d = createWorkspace();
  d.settings.budget = 240;
  const route = item("路线", "测试路线");
  const root = item("节点", "节点 A", { route: route.id });
  d.items.push(
    route,
    root,
    item("节点", "节点 B", { route: route.id, deps: [root.id] }),
    item("任务", "测试任务", { date: from, route: route.id, minutes: 240 }),
  );
  return d;
}
test("新工作区为空并独立于已有工作区", () => {
  const d = validate(createWorkspace());
  expect(d.items).toEqual([]);
  expect(
    d.settings.profile +
      d.settings.goal +
      d.settings.phases +
      d.settings.categories,
  ).toBe("");
  expect(d.pet.awards).toEqual({});
  d.settings.week.length = 0;
  expect(createWorkspace().settings.week).toHaveLength(5);
  expect(propose(d, exportPlan(d))).toHaveLength(0);
});
test("解锁与循环保护", () => {
  const d = fixture(),
    [a, b] = active(d, "节点");
  expect(state(d, b)).toBe("锁定");
  a.status = "已掌握";
  expect(state(d, b)).toBe("可以学习");
  a.deps = [b.id];
  expect(() => validate(d)).toThrow("循环");
});
test("成长账本幂等", () => {
  const d = fixture(),
    t = active(d, "任务")[0];
  for (const done of [true, false, true]) {
    t.done = done;
    award(d, t);
  }
  expect(Object.values(d.pet.awards)).toEqual([[5, ""]]);
});
function check(d: Data) {
  const r = schedule(d, from);
  expect(r.blocked).toBe(false);
  for (const i of r.updates) Object.assign(find(d, i.id)!, i);
  const days = new Set(
    active(d, "任务").flatMap((i) => parts(i).map((p) => p.date)),
  );
  for (const day of days) {
    const list = onDay(d, day);
    const n = list
      .flatMap(parts)
      .filter((p) => p.date === day)
      .reduce((a, i) => a + i.minutes, 0);
    expect(n).toBeLessThanOrEqual(capacity(d, day));
    expect([0, 6]).not.toContain(new Date(day).getUTCDay());
  }
}
test("修改容量、固定、拆分、依赖和休息日", () => {
  const d = createWorkspace();
  d.settings.budget = 240;
  const a = item("任务", "a", { date: from, minutes: 400, split: true });
  const b = item("任务", "b", { date: from, minutes: 75, deps: [a.id] });
  const c = item("任务", "c", { date: from, minutes: 60, fixed: true });
  d.settings.budget = 90;
  d.items = [b, c, a];
  check(d);
  expect(c.date).toBe(from);
  expect(b.date >= a.parts.at(-1)!.date).toBe(true);
  expect(a.parts.reduce((n, p) => n + p.minutes, 0)).toBe(400);
});
test("截止日缺口和不可拆分", () => {
  const d = createWorkspace();
  d.settings.budget = 240;
  const t = item("任务", "a", { minutes: 300, date: from, due: from });
  d.items.push(t);
  expect(schedule(d, from).warnings.join()).toContain("缺少 60");
  expect(schedule(d, from).blocked).toBe(true);
  t.split = true;
  t.due = "2030-01-08";
  expect(schedule(d, from).warnings).toHaveLength(0);
});
test("暂停不影响学习记录和完成历史", () => {
  const d = fixture(),
    t = active(d, "任务")[0];
  t.done = true;
  d.items.push(item("记录", "历史", { task: t.id, minutes: 21 }));
  find(d, t.route)!.paused = true;
  const copy = structuredClone(d);
  expect(schedule(d, from).updates.some((i) => i.route === t.route)).toBe(
    false,
  );
  expect(d).toEqual(copy);
});
test("备份恢复与无效输入隔离", () => {
  const d = fixture();
  expect(validate(JSON.parse(JSON.stringify(d)))).toEqual(d);
  expect(() =>
    validate({ ...d, schemaVersion: 2 } as unknown as Data),
  ).toThrow();
  expect(() => propose(d, { ...example, settings: {} })).toThrow();
  expect(() =>
    propose(d, {
      schemaVersion: 1,
      items: [{ id: "new", kind: "任务", date: from, title: "过量" }],
    }),
  ).toThrow("容量");
  expect(propose(d, example)).toHaveLength(2);
  expect(find(d, "intro")).toBeUndefined();
});
test("已专注时间占用容量且不重复扣减", () => {
  const d = createWorkspace();
  d.settings.budget = 240;
  const t = item("任务", "A", { date: from, minutes: 120, fixed: true });
  const u = item("任务", "B", { date: from, minutes: 90 });
  d.items = [
    t,
    u,
    item("记录", "A", { date: from, task: t.id, minutes: 60 }),
    item("记录", "独立", { date: from, minutes: 30 }),
  ];
  expect(schedule(d, from).updates[0].date).toBe(from);
  d.items.push(item("记录", "独立", { date: from, minutes: 1 }));
  expect(schedule(d, from).updates[0].date).not.toBe(from);
});
test("表格危险前缀转文本", () => expect(safe(" =SUM(A1)")).toBe("' =SUM(A1)"));
