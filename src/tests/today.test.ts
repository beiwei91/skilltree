import { expect, test } from "vitest";
import { createWorkspace } from "../data/empty";
import { item } from "../models";
import { todayOptions } from "../services/today";
import { dailyLoad } from "../services/scheduler";

test("按当天真实剩余时间推荐，跳过锁定、固定、拆分和已安排的内容", () => {
  const d = createWorkspace(),
    date = "2026-01-05",
    past = "2026-01-02";
  const t = item("任务", "今日", { date }),
    a = item("节点", "可选", { minutes: 20 }),
    b = item("节点", "已安排");
  const old = item("任务", "可顺延", { date: past, minutes: 15 });
  d.items.push(
    t,
    a,
    b,
    old,
    item("记录", "今日记录", { date, minutes: 12, task: t.id }),
    item("记录", "自由记录", { date, minutes: 10 }),
    item("任务", "固定", { date: past, fixed: true, minutes: 10 }),
    item("任务", "已拆分", {
      date: past,
      minutes: 15,
      parts: [{ date: past, minutes: 15 }],
    }),
    item("任务", "明天", { date: "2026-01-06", node: b.id }),
    item("节点", "锁定", { minutes: 5, deps: [a.id] }),
    item("节点", "过长", { minutes: 21 }),
  );
  expect(dailyLoad(d, date).left).toBe(20);
  expect(todayOptions(d, date)).toEqual([old, a]);
  expect(old.date).toBe(past);
  d.settings.pause = true;
  expect(todayOptions(d, date)).toEqual([]);
});
