import { differenceInCalendarDays, parseISO } from "date-fns";
import {
  active,
  find,
  pendingRoutes,
  state,
  type Data,
  type Item,
} from "../models";
import { parts, paused } from "./scheduler";

// 拆分任务只有最后一段也过去了才需要顺延；不修改原计划。
export function backlogFor(d: Data, date: string) {
  return active(d, "任务").filter(
    (t) => !t.done && !paused(d, t) && parts(t).every((p) => p.date < date),
  );
}

export function dueLabel(due: string, date: string) {
  const days = differenceInCalendarDays(parseISO(due), parseISO(date));
  if (days < 0) return `已逾期 ${-days} 天`;
  if (!days) return "今天截止";
  if (days === 1) return "明天截止";
  return `还有 ${days} 天`;
}

export function studyRequirements(d: Data, task: Item) {
  const skill = find(d, task.node);
  const node = skill && !skill.deleted ? skill : undefined;
  const status = node && state(d, node);
  const pending = task.deps
    .map((id) => find(d, id))
    .filter((i): i is Item => !!i && !i.deleted && !i.done);
  const prerequisites =
    status === "锁定" && node
      ? [...pendingRoutes(d, find(d, node.route)), ...node.deps]
          .map((id) => find(d, id))
          .filter((i): i is Item => !!i && !i.deleted && i.status !== "已掌握")
      : [];
  const waiting = [...pending, ...prerequisites];
  const reason =
    paused(d, task) || status === "已暂停"
      ? "学习已暂停"
      : pending.length
        ? "等待前置任务"
        : status === "锁定"
          ? "技能未解锁"
          : "";
  return { node, waiting, reason };
}

// 沿用用户的手动排序。前置条件只约束快速开始，仍允许手动提前练习。
export function nextStudyTask(d: Data, tasks: Item[]) {
  return tasks.find((t) => !t.done && !studyRequirements(d, t).reason);
}

export function studyGuide(d: Data, task: Item) {
  const { node, waiting, reason } = studyRequirements(d, task);
  const related = (i: Item) =>
    i.task === task.id || (!!node && i.node === node.id && !i.task);
  const records = active(d, "记录")
    .filter((i) => i.task === task.id)
    .sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  return {
    node,
    waiting,
    reason,
    goal: task.goal.trim() || node?.goal.trim(),
    instructions: task.description.trim() || node?.details.trim(),
    children: active(d, "任务").filter((i) => i.task === task.id),
    notes: active(d, "笔记").filter(related),
    resources: active(d, "资料").filter((i) => !i.archive && related(i)),
    recent: records[0],
    studied: records.reduce((sum, i) => sum + i.minutes, 0),
  };
}

export const skillTaskType = "技能学习";

export function readySkill(d: Data, node: Item) {
  return (
    node.kind === "节点" &&
    !node.deleted &&
    !find(d, node.route)?.deleted &&
    !paused(d, node) &&
    !["已掌握", "已暂停"].includes(state(d, node)) &&
    !pendingRoutes(d, find(d, node.route)).length &&
    node.deps.every((id) => find(d, id)?.status === "已掌握")
  );
}

export function availableSkills(d: Data) {
  const planned = new Set(
    active(d, "任务")
      .filter((t) => !t.done && t.type === skillTaskType)
      .map((t) => t.node),
  );
  return active(d, "节点").filter(
    (n) => !planned.has(n.id) && readySkill(d, n),
  );
}
