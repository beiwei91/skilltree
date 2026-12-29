import { addDays, format, parseISO } from "date-fns";
import {
  active,
  actual,
  canPlan,
  find,
  today,
  type Data,
  type Item,
} from "../models";
export const shift = (date: string, n: number) =>
  format(addDays(parseISO(date), n), "yyyy-MM-dd");
export function capacity(d: Data, date: string) {
  const s = d.settings;
  return (
    s.overrides[date] ??
    (s.week.includes(parseISO(date).getDay()) ? s.budget : 0)
  );
}
export const paused = (d: Data, i: Item) => d.settings.pause || !canPlan(d, i);
export const parts = (i: Item) =>
  i.parts.length ? i.parts : [{ date: i.date, minutes: i.minutes }];
export const onDay = (d: Data, date: string) =>
  active(d, "任务").filter(
    (i) => parts(i).some((p) => p.date === date) && (i.done || !paused(d, i)),
  );
export const minutes = (i: Item, date: string) =>
  parts(i).find((p) => p.date === date)?.minutes || 0;
export function dailyLoad(d: Data, date: string) {
  const logged = new Map<string, number>();
  let used = 0;
  for (const r of active(d, "记录"))
    if (r.date === date) {
      used += r.minutes;
      logged.set(r.task, (logged.get(r.task) ?? 0) + r.minutes);
    }
  for (const t of onDay(d, date))
    used += Math.max(0, minutes(t, date) - (logged.get(t.id) ?? 0));
  return { used, left: capacity(d, date) - used, logged };
}

export function schedule(d: Data, from = today(d.settings.zone)) {
  const tasks = active(d, "任务"),
    free = new Map<string, number>(),
    warnings: string[] = [],
    end = new Map<string, string>(),
    updates: Item[] = [];
  const left = (day: string) => free.get(day) ?? capacity(d, day);
  const reserve = (day: string, n: number) => free.set(day, left(day) - n);
  const completed = tasks.filter((i) => i.done && actual(d, i) && i.minutes);
  const speed = completed.length
    ? Math.max(
        0.5,
        Math.min(
          2,
          completed.reduce((a, i) => a + actual(d, i), 0) /
            completed.reduce((a, i) => a + i.minutes, 0),
        ),
      )
    : 1;
  // 已记录的时间仍占用当天容量。固定任务只补足未被记录覆盖的部分。
  const logged = new Map<string, number>();
  for (const record of active(d, "记录")) {
    if (record.date < from) continue;
    const key = record.task + "@" + record.date;
    logged.set(key, (logged.get(key) || 0) + record.minutes);
    reserve(record.date, record.minutes);
  }
  // 固定和已完成任务先占位，禁止调度器改写历史。
  for (const t of tasks) {
    if (paused(d, t) && !t.done) continue;
    if (t.fixed || !t.roll || t.done) {
      for (const p of parts(t))
        if (p.date >= from) {
          reserve(
            p.date,
            Math.max(0, p.minutes - (logged.get(t.id + "@" + p.date) || 0)),
          );
          if (left(p.date) < 0)
            warnings.push(p.date + " 固定安排超出 " + -left(p.date) + " 分钟");
        }
      end.set(t.id, t.done ? from : parts(t).at(-1)!.date);
      if (!t.done && t.due && end.get(t.id)! > t.due)
        warnings.push(t.title + " 固定日期晚于截止日");
    }
  }
  for (const [day, remaining] of free)
    if (remaining < 0 && !warnings.some((w) => w.startsWith(day)))
      warnings.push(day + " 已记录时间超出容量 " + -remaining + " 分钟");
  const pending = tasks
    .filter((t) => !paused(d, t) && !end.has(t.id))
    .sort(
      (a, b) =>
        (a.due || "9999").localeCompare(b.due || "9999") ||
        b.priority - a.priority ||
        (find(d, b.route)?.priority || 0) - (find(d, a.route)?.priority || 0) ||
        a.date.localeCompare(b.date),
    );
  // 每次只取前置任务均已排定的任务，未能完整放入时回滚该任务的占位。
  while (pending.length) {
    const index = pending.findIndex((t) => t.deps.every((id) => end.has(id)));
    if (index < 0) {
      warnings.push(
        "依赖暂停或未排入：" + pending.map((i) => i.title).join("、"),
      );
      break;
    }
    const [t] = pending.splice(index, 1);
    let date = [from, ...t.deps.map((id) => end.get(id)!)].sort().at(-1)!;
    const required = Math.max(1, Math.round(t.minutes * speed) - actual(d, t));
    let remaining = required,
      available = 0;
    const plan: Item["parts"] = [];
    for (let k = 0; k < 730 && remaining > 0; k++, date = shift(date, 1)) {
      const room = Math.max(0, left(date));
      if (!t.due || date <= t.due) available += room;
      if (!room || (!t.split && room < remaining)) continue;
      const n = Math.min(room, remaining);
      plan.push({ date, minutes: n });
      remaining -= n;
    }
    const last = plan.at(-1)?.date;
    if (remaining || !last || (t.due && last > t.due))
      warnings.push(
        t.title +
          " · " +
          (t.due || "两年内") +
          " 可用 " +
          available +
          " / 需要 " +
          required +
          " 分钟，缺少 " +
          Math.max(0, required - available) +
          " 分钟" +
          (!t.split ? "（需连续时段）" : ""),
      );
    if (remaining || !last) continue;
    plan.forEach((p) => reserve(p.date, p.minutes));
    end.set(t.id, last);
    updates.push({ ...t, date: plan[0].date, parts: plan });
  }
  for (const i of tasks)
    if (
      !i.done &&
      !paused(d, i) &&
      i.deps.some(
        (id) =>
          !end.has(id) ||
          end.get(id)! > (updates.find((x) => x.id === i.id) || i).date,
      )
    )
      warnings.push(i.title + " 前置任务时间冲突");
  return {
    updates,
    warnings,
    speed,
    blocked:
      tasks.some((i) => !i.done && !paused(d, i) && !end.has(i.id)) ||
      [...free.values()].some((n) => n < 0) ||
      warnings.some((w) => w.includes("前置任务时间冲突")),
  };
}
