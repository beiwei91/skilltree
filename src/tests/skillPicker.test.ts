import { test, expect } from "vitest";
import { createWorkspace } from "../data/empty";
import { item, validate } from "../models";
import { availableSkills, skillTaskType } from "../services/study";
import { saveItem } from "../stores";

test("自选节点按依赖解锁，普通练习与撤销不改掌握记录", () => {
  const d = createWorkspace();
  const root = item("节点", "起点");
  const next = item("节点", "下一步", { deps: [root.id], skip: true });
  const task = item("任务", "练习", { date: "2030-01-07", node: root.id });
  d.items = [
    root,
    next,
    task,
    item("节点", "暂停", { paused: true }),
    item("节点", "删除", { deleted: true }),
  ];
  saveItem(d, { ...task, done: true });
  expect(availableSkills(d)).toEqual([root]);
  const selected = item("任务", "自选", {
    date: task.date,
    node: root.id,
    type: skillTaskType,
  });
  d.items.push(selected);
  expect(availableSkills(d)).toEqual([]);
  saveItem(d, { ...selected, done: true });
  expect(root.progress).toBe(100);
  expect(root.finished).toBeTruthy();
  saveItem(d, { ...selected, done: false });
  expect(root.status).toBe("已掌握");
  expect(availableSkills(validate(d))).toEqual([next]);
});
