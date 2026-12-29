import { type Data, type Item, active, item } from "../models";
import { dailyLoad } from "./scheduler";
import {
  availableSkills,
  backlogFor,
  skillTaskType,
  studyRequirements,
} from "./study";

export function skillTask(node: Item, date: string) {
  return item("任务", node.title, {
    type: skillTaskType,
    node: node.id,
    route: node.route,
    date,
    category: node.category,
    minutes: node.minutes || 30,
  });
}

export function todayOptions(d: Data, date: string) {
  const left = dailyLoad(d, date).left;
  if (d.settings.pause || d.timer || left <= 0) return [];
  const pending = new Set(
    active(d, "任务")
      .filter((t) => !t.done)
      .map((t) => t.node),
  );
  const order = (a: Item, b: Item) =>
    (a.due || "9999").localeCompare(b.due || "9999") || b.priority - a.priority;
  return [
    ...backlogFor(d, date)
      .filter(
        (t) =>
          t.roll &&
          !t.fixed &&
          !t.parts.length &&
          !studyRequirements(d, t).reason,
      )
      .sort(order),
    ...availableSkills(d)
      .filter((n) => !pending.has(n.id) && (!n.start || n.start <= date))
      .sort(order),
  ].filter((i) => (i.minutes || 30) <= left);
}
