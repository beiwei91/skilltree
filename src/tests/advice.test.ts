import { test, expect } from "vitest";
import { createWorkspace } from "../data/empty";
import { item } from "../models";
import {
  defaultsFor,
  makePrompt,
  readReply,
  review,
  dayChanges,
  total,
} from "../services/advice";
import { simulate } from "../components/ai/Preview";
import { endpointUrl, sessionKey, setSession } from "../services/model";
const date = "2030-01-07",
  tomorrow = "2030-01-08";
const packet = (...items: unknown[]) => ({ schemaVersion: 1, items });
function fixture() {
  const d = createWorkspace();
  d.settings.goal = "目标仅全局可见";
  d.items.push(
    item("路线", "路线一", { id: "r" }),
    item("节点", "入门", { id: "n", route: "r" }),
    item("任务", "蓝色练习", { id: "a", date, route: "r", node: "n" }),
    item("任务", "绿色练习", { id: "b", date: tomorrow }),
    item("笔记", "私密笔记"),
    item("项目", "无关项目"),
  );
  return d;
}
test("新建不附带计划，指定范围不附带无关条目", () => {
  const d = fixture();
  const create = makePrompt(d, "测试", defaultsFor("create", date));
  expect(create).not.toContain("蓝色练习");
  expect(create).not.toContain(d.settings.goal);
  expect(makePrompt(d, "测试", defaultsFor("schedule", date))).not.toContain(
    "无关项目",
  );
  for (const o of [
    { ...defaultsFor("adjust", date), task: "a" },
    { ...defaultsFor("schedule", date), route: "r" },
  ]) {
    const text = makePrompt(d, "测试", o);
    expect(text).toContain("蓝色练习");
    expect(text).not.toContain("绿色练习");
    expect(text).not.toContain("私密笔记");
    expect(text).not.toContain(d.settings.goal);
  }
});
test("读入带说明的代码块，拒绝多段回复与无效内容", () => {
  const block = "```json\n" + JSON.stringify(packet()) + "\n```";
  expect(readReply("建议如下\n" + block)).toEqual(packet());
  expect(() => readReply(block + block)).toThrow();
  expect(() => readReply("普通文字")).toThrow();
});
test("入口限制新增、日期、路线和单任务范围", () => {
  const d = fixture();
  const t = { kind: "任务", title: "新练习", id: "t", date, minutes: 10 };
  expect(() => review(d, packet(t), defaultsFor("create", date))).toThrow(
    "路线",
  );
  const opts = { ...defaultsFor("schedule", date), route: "r", days: 1 };
  expect(() => review(d, packet(t), opts)).toThrow("所选路线");
  expect(() =>
    review(d, packet({ ...t, node: "n", date: tomorrow }), opts),
  ).toThrow("日期范围");
  expect(review(d, packet({ ...t, node: "n" }), opts).rows[0].route).toBe("r");
  expect(() =>
    review(d, packet(t), { ...defaultsFor("adjust", date), task: "a" }),
  ).toThrow("指定任务");
});
test("同样的总时长也能显示交换任务，预览无副作用", () => {
  const d = fixture(),
    copy = structuredClone(d);
  const { rows } = review(
    d,
    packet(
      { kind: "任务", id: "a", date: tomorrow },
      { kind: "任务", id: "b", date },
    ),
    defaultsFor("adjust", date),
  );
  const { after } = simulate(d, rows, 1);
  const days = dayChanges(d, after, new Set(["a", "b"]));
  expect(days).toHaveLength(2);
  expect(total(days[0].old)).toBe(total(days[0].next));
  expect(days[0].next[0].task.id).toBe("b");
  expect(d).toEqual(copy);
});
test("暂停路线会移除计划占用，拆分任务显示所有受影响日期", () => {
  const d = fixture();
  d.items[2].parts = [
    { date, minutes: 15 },
    { date: tomorrow, minutes: 15 },
  ];
  d.items[2].split = true;
  const { rows } = review(
    d,
    packet({ kind: "路线", id: "r", paused: true }),
    defaultsFor("adjust", date),
  );
  const { after } = simulate(d, rows, 1);
  const days = dayChanges(d, after, new Set(["r"]));
  expect(days.map((day) => total(day.next))).toEqual([0, 30]);
});
test("固定日期、版本和循环均受保护，超额返回阻断原因", () => {
  const d = fixture(),
    opts = defaultsFor("adjust", date);
  d.items[2].fixed = true;
  expect(() =>
    review(d, packet({ id: "a", kind: "任务", date: tomorrow }), opts),
  ).toThrow("锁定");
  expect(() =>
    review(d, packet({ id: "a", kind: "任务", version: 9 }), opts),
  ).toThrow("版本");
  expect(() =>
    review(d, packet({ id: "n", kind: "节点", deps: ["n"] }), opts),
  ).toThrow("循环");
  expect(
    review(d, packet({ id: "a", kind: "任务", minutes: 75 }), opts)
      .conflicts[0],
  ).toContain("超出容量 15");
});
test("会话密钥绑定服务地址，地址不可携带凭据", () => {
  setSession("https://one.invalid/v1", "mock-value");
  expect(sessionKey("https://another.invalid/v1")).toBe("");
  expect(() => endpointUrl("https://one.invalid/v1?token=fake")).toThrow();
  setSession("", "");
});
