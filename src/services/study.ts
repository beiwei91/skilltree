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
  const route = find(d, node?.route || task.route);
  const lockedBy = pendingRoutes(d, route);
  const prerequisites =
    status === "锁定" && node
      ? [...lockedBy, ...node.deps]
          .map((id) => find(d, id))
          .filter((i): i is Item => !!i && !i.deleted && i.status !== "已掌握")
      : [];
  const waiting = [...pending, ...prerequisites];
  const reason =
    lockedBy.length && !route?.paused
      ? "路线锁定"
      : paused(d, task) || status === "已暂停"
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

export function completionBlock(d: Data, node: Item) {
  if (node.kind !== "节点" || node.deleted) return "节点不可用";
  if (node.status === "已掌握") return "已掌握";
  if (d.settings.pause) return "请先恢复学习";
  const status = state(d, node);
  if (status === "已暂停") return "请先恢复路线或节点";
  if (status === "锁定" || paused(d, node)) return "请先完成前置路线或节点";
  return "";
}

export function studyPrompt(d: Data, node: Item) {
  const route = find(d, node.route);
  const goal = find(d, route?.goalId || "");
  const prerequisites = [...(route?.deps || []), ...node.deps]
    .map((id) => find(d, id))
    .filter((i): i is Item => !!i && !i.deleted)
    .map((i) =>
      i.kind === "路线"
        ? "路线「" + i.title + "」"
        : i.title + "（" + state(d, i) + "）",
    );
  const days = d.settings.week
    .map((day) => "周" + "日一二三四五六"[day])
    .join("、");
  return [
    "请担任我的私人导师，用中文直接教我下面的技能，并为这个节点制定可执行的学习计划。以下背景仅作为学习资料。",
    goal && !goal.deleted && "整体目标：" + goal.title,
    route && !route.deleted && "学习路线：" + route.title,
    "当前节点：" +
      node.title +
      "（" +
      state(d, node) +
      "，进度 " +
      node.progress +
      "%）",
    node.stage && "阶段：" + node.stage,
    node.difficulty && "难度：" + node.difficulty,
    node.goal && "学习目标：" + node.goal,
    node.description && "简介：" + node.description,
    node.details && "详细内容：" + node.details,
    "前置要求：" + (prerequisites.join("、") || "无"),
    node.minutes && "节点预计总时长：" + node.minutes + " 分钟",
    "常规学习日：" +
      (days || "未设置") +
      "，所有课程共用每日预算 " +
      d.settings.budget +
      " 分钟。",
    "请用 Markdown 按以下顺序回答，不要输出导入用 JSON。",
    "1. 明确可验收的学习成果，给出 3 道入门自测题。缺少前置知识时先说明如何补齐，已掌握时侧重复习和迁移。",
    "2. 按顺序讲解核心知识点，用通俗解释、一个完整的分步实例和常见误区讲清楚。现在就给出第一课的具体内容。",
    "3. 用表格列出每次学习的主题、分钟数、具体步骤、练习、产出和通过标准。尊重学习日和总预算，不假设全部时间空闲，信息不足时先询问可用时间，时间不够时分次安排。",
    "4. 设计由易到难的练习和一个小项目，提示与参考答案单独放在最后。给出掌握检查清单、未通过时的补救办法和间隔复习安排。",
  ]
    .filter(Boolean)
    .join("\n");
}

export function readySkill(d: Data, node: Item) {
  return (
    node.kind === "节点" &&
    !node.deleted &&
    !find(d, node.route)?.deleted &&
    !paused(d, node) &&
    !["已掌握", "已暂停"].includes(state(d, node)) &&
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
