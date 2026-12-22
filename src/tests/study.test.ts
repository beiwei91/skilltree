import { test, expect } from "vitest";
import { createWorkspace } from "../data/empty";
import { item } from "../models";
import {
  backlogFor,
  dueLabel,
  studyGuide,
  nextStudyTask,
} from "../services/study";
const date = "2030-01-07";
test("快速专注沿用手动顺序，跳过未完成的依赖、已完成与暂停项", () => {
  const d = createWorkspace();
  const route = item("路线", "暂停路线", { paused: true });
  const done = item("任务", "已完成", { done: true, date });
  const paused = item("任务", "暂停", { route: route.id, date });
  const first = item("任务", "前置", { date });
  const second = item("任务", "后续", { deps: [first.id], date });
  const list = [done, paused, second, first];
  d.items = [route, ...list];
  expect(nextStudyTask(d, list)).toBe(first);
  expect(studyGuide(d, second).waiting).toEqual([first]);
  first.done = true;
  expect(nextStudyTask(d, list)).toBe(second);
  d.settings.pause = true;
  expect(nextStudyTask(d, list)).toBeUndefined();
});
test("技能解锁、跳过与暂停会更新建议，不修改计划", () => {
  const d = createWorkspace();
  const pre = item("节点", "先修");
  const skill = item("节点", "目标", { deps: [pre.id] });
  const task = item("任务", "练习", { node: skill.id, date });
  d.items = [pre, skill, task];
  const copy = structuredClone(d);
  expect(nextStudyTask(d, [task])).toBeUndefined();
  expect(studyGuide(d, task).waiting).toEqual([pre]);
  expect(d).toEqual(copy);
  skill.skip = true;
  expect(nextStudyTask(d, [task])).toBe(task);
  skill.skip = false;
  pre.status = "已掌握";
  expect(nextStudyTask(d, [task])).toBe(task);
  skill.status = "已暂停";
  expect(nextStudyTask(d, [task])).toBeUndefined();
});
test("学习指引优先任务内容，仅带入有效的关联内容及最近记录", () => {
  const d = createWorkspace();
  const node = item("节点", "目标", { goal: "节点目标", details: "练习说明" });
  const task = item("任务", "任务", { node: node.id, goal: "任务目标", date });
  const note = item("笔记", "技能笔记", { node: node.id });
  const resource = item("资料", "任务资料", { task: task.id });
  const child = item("任务", "子任务", { task: task.id, date });
  const recent = item("记录", "新总结", { task: task.id, date, minutes: 10 });
  d.items = [
    task,
    node,
    note,
    resource,
    child,
    recent,
    item("资料", "已归档", { node: node.id, archive: true }),
    item("笔记", "其他任务的笔记", { task: child.id, node: node.id }),
    item("记录", "已删除", { task: task.id, date, deleted: true }),
    item("记录", "旧总结", { date: "2030-01-01", task: task.id, minutes: 20 }),
  ];
  expect(studyGuide(d, task)).toMatchObject({
    goal: "任务目标",
    instructions: "练习说明",
    children: [child],
    notes: [note],
    resources: [resource],
    recent,
    studied: 30,
  });
});
test("拆分任务最后一段过期后才提示顺延，暂停路线不提示", () => {
  const d = createWorkspace();
  const route = item("路线", "学习路线");
  const task = item("任务", "跨日练习", {
    date,
    route: route.id,
    split: true,
    parts: [
      { date, minutes: 10 },
      { date: "2030-01-10", minutes: 20 },
    ],
  });
  d.items = [route, task];
  expect(backlogFor(d, "2030-01-10")).toHaveLength(0);
  expect(backlogFor(d, "2030-01-11")).toEqual([task]);
  route.paused = true;
  expect(backlogFor(d, "2030-01-11")).toHaveLength(0);
});
test("截止标签按本地日历跨年计算", () => {
  expect(dueLabel("2030-12-31", "2031-01-01")).toBe("已逾期 1 天");
  expect(dueLabel(date, date)).toBe("今天截止");
  expect(dueLabel("2030-01-08", date)).toBe("明天截止");
});
