import { useState } from "react";
import {
  format,
  parseISO,
  startOfWeek,
  startOfMonth,
  addMonths,
} from "date-fns";
import { ChevronLeft, ChevronRight, Plus, CalendarSync } from "lucide-react";
import { RouteBadge, RouteToggle } from "../components/RouteMap";
import { active, canPlan, routeState, find, today, type Item } from "../models";
import { useApp, get, change, add, set, toast } from "../stores";
import {
  shift,
  onDay,
  dailyLoad,
  capacity,
  schedule,
  minutes,
  parts,
} from "../services/scheduler";
import { SkillPicker } from "../components/SkillPicker";
import { Task } from "../components/Tasks";
import { backlogFor } from "../services/study";
import { weekdays } from "./Home";
export function Plan() {
  const { d, rev } = useApp(),
    now = today(d.settings.zone);
  const [date, pick] = useState(now),
    [mode, m] = useState(0),
    [query, q] = useState(""),
    [selection, a] = useState<string[]>([]),
    [dest, to] = useState(date);
  const [preview, show] = useState<
    ReturnType<typeof schedule> & { rev: number }
  >();
  const loads = Array.from({ length: 7 }, (_, k) => shift(now, k)).map(
    (day) => ({ day, ...dailyLoad(d, day), cap: capacity(d, day) }),
  );
  const heavy = loads.filter((x) => x.left < 0);
  const dt = parseISO(date),
    start =
      mode === 0
        ? date
        : format(
            startOfWeek(mode === 1 ? dt : startOfMonth(dt), {
              weekStartsOn: 1,
            }),
            "yyyy-MM-dd",
          );
  function move(n: number) {
    pick(
      mode === 2
        ? format(addMonths(dt, n), "yyyy-MM-dd")
        : shift(date, mode === 0 ? n : n * 7),
    );
  }
  function drop(id: string, date: string, target?: string) {
    if (id === target) return;
    change((d) => {
      const t = find(d, id);
      if (t && !canPlan(d, t)) throw Error("请先激活任务所属路线");
      if (!t || t.fixed || t.done || t.kind !== "任务")
        throw Error("只有未完成且没有固定日期的任务可以移动");
      if (
        t.date !== date &&
        onDay(d, date).reduce(
          (n, i) => n + (i.id === id ? 0 : minutes(i, date)),
          0,
        ) +
          t.minutes >
          capacity(d, date)
      )
        throw Error("这一天剩下的学习时间不够，请换一天或增加可用时间");
      if (t.date !== date) {
        t.date = date;
        t.parts = [];
      }
      if (target) {
        d.items.splice(d.items.indexOf(t), 1);
        d.items.splice(
          d.items.findIndex((i) => i.id === target),
          0,
          t,
        );
      }
    }, "拖动前");
  }
  function row(i: Item, day: string) {
    return (
      <div
        key={i.id}
        draggable={!i.fixed && !i.done && canPlan(d, i)}
        onDragStart={(e) => e.dataTransfer.setData("text/plain", i.id)}
        onDrop={(e) => {
          e.stopPropagation();
          drop(e.dataTransfer.getData("text/plain"), day, i.id);
        }}
        onDragOver={(e) => e.preventDefault()}
      >
        {mode && !query ? (
          <button className="mini" onClick={() => set({ edit: i })}>
            {i.done ? "✓ " : ""}
            {i.title} · {minutes(i, day)}′
          </button>
        ) : (
          <div className="row">
            <input
              title="选择任务"
              disabled={!canPlan(d, i)}
              type="checkbox"
              checked={selection.includes(i.id)}
              onChange={(e) =>
                a(
                  e.target.checked
                    ? [...selection, i.id]
                    : selection.filter((id) => id !== i.id),
                )
              }
            />
            <div className="grow">
              {query && <small>{day}</small>}
              <Task i={i} date={day} />
            </div>
          </div>
        )}
      </div>
    );
  }
  const [skipped, skip] = useState<string[]>([]);
  const backlog = backlogFor(d, now);
  return (
    <div className="stack">
      <div className="row wrap between">
        <h1>学习计划</h1>
        <div className="row wrap">
          <button onClick={() => show({ ...schedule(d), rev })}>
            <CalendarSync />
            重新规划
          </button>
          <button className="primary" onClick={() => add("任务", { date })}>
            <Plus />
            添加任务
          </button>
        </div>
      </div>
      <SkillPicker
        date={date}
        onAdded={() => {
          m(0);
          q("");
        }}
      />
      {(heavy.length > 0 ||
        loads.some(
          (_, i) =>
            i >= 2 &&
            loads.slice(i - 2, i + 1).every((x) => x.cap > 0 && x.left <= 0),
        )) && (
        <small className="danger">
          {heavy.length
            ? heavy.map((x) => x.day + " 超出 " + -x.left + " 分钟").join(" · ")
            : "未来一周有连续三天排满，可预留休息时间。"}
        </small>
      )}
      {preview && (
        <section className="card stack">
          <h2>调整预览</h2>
          {rev !== preview.rev && <small>内容已变化，请重新预览。</small>}
          <small>
            根据过去的学习记录，按预计时长的 {Math.round(preview.speed * 100)}%
            安排任务。确认后才会改动计划。时间不够时，可以延后截止日、允许分几天完成，或增加当天的学习时间。
          </small>
          {preview.warnings.map((w, i) => (
            <div key={i} className="danger">
              {w}
            </div>
          ))}
          <div className="choices">
            {preview.updates.map((i) => {
              const old = find(d, i.id);
              if (!old) return <p key={i.id}>任务已变化，请重新预览</p>;
              return (
                <p key={i.id}>
                  {old.date < i.date
                    ? "延后 · "
                    : old.date !== i.date
                      ? "移动 · "
                      : ""}
                  {i.title} ·{" "}
                  {parts(old)
                    .map((p) => p.date + " " + p.minutes + "分")
                    .join("、")}{" "}
                  →{" "}
                  {i.parts
                    .map((p) => p.date + " " + p.minutes + "分")
                    .join("、")}
                </p>
              );
            })}
          </div>
          <div className="row">
            <button onClick={() => show(undefined)}>取消</button>
            <button
              disabled={preview.blocked || rev !== preview.rev}
              className="primary"
              onClick={() =>
                change((d) => {
                  if (get().rev !== preview.rev)
                    throw Error("计划已变化，请重新预览");
                  preview.updates.forEach((i) =>
                    Object.assign(find(d, i.id)!, i),
                  );
                }, "调整前").then((ok) => {
                  if (ok) {
                    show(undefined);
                    toast("已调整，可在设置中撤销");
                  }
                })
              }
            >
              确认调整
            </button>
          </div>
        </section>
      )}
      <section className="card stack">
        <div className="row wrap plan-navigation">
          <div className="row plan-range">
            {["日", "周", "月"].map((v, i) => (
              <button
                key={v}
                className={i === mode ? "soft" : ""}
                onClick={() => m(i)}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="row plan-date">
            <button aria-label="上一时段" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <input
              type="date"
              aria-label="查看日期"
              value={date}
              onChange={(e) => e.target.value && pick(e.target.value)}
            />
            <button aria-label="下一时段" onClick={() => move(1)}>
              <ChevronRight />
            </button>
            <button onClick={() => pick(now)}>今天</button>
          </div>
          <input
            className="grow"
            placeholder="搜索全部任务"
            value={query}
            onChange={(e) => q(e.target.value)}
          />
        </div>
        <div className="row wrap toolbar">
          <label className="row wrap day-budget">
            当天可用时间（分钟）
            <input
              min={0}
              key={date + capacity(d, date)}
              type="number"
              defaultValue={capacity(d, date)}
              onBlur={(e) => {
                const n = +e.target.value;
                change((d) => {
                  d.settings.overrides[date] = n;
                });
              }}
            />
          </label>
          <button
            onClick={() =>
              change((d) => {
                d.settings.overrides[date] = 0;
              })
            }
          >
            设为休息日
          </button>
          <button
            onClick={() =>
              change((d) => {
                delete d.settings.overrides[date];
              })
            }
          >
            恢复默认
          </button>
        </div>
        {selection.length > 0 && (
          <div className="row toolbar wrap">
            <input
              type="date"
              value={dest}
              onChange={(e) => to(e.target.value)}
            />
            <button
              disabled={!dest}
              onClick={() =>
                change((d) => {
                  for (const i of d.items)
                    if (
                      selection.includes(i.id) &&
                      !i.fixed &&
                      !i.done &&
                      canPlan(d, i)
                    ) {
                      i.date = dest;
                      i.parts = [];
                    }
                }, "批量前").then(() => a([]))
              }
            >
              批量移至此日（跳过固定或已完成）
            </button>
          </div>
        )}
        {query ? (
          active(d, "任务")
            .filter((i) => i.done || canPlan(d, i))
            .filter((i) =>
              [
                i.title,
                i.description,
                i.goal,
                i.category,
                i.tags,
                find(d, i.node)?.title,
              ]
                .join(" ")
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
            )
            .map((i) => row(i, i.date))
        ) : (
          <div className={mode ? "calendar" : ""}>
            {Array.from({ length: [1, 7, 42][mode] }, (_, k) => {
              const day = shift(start, k),
                tasks = onDay(d, day),
                n = tasks.reduce((a, i) => a + minutes(i, day), 0),
                cap = capacity(d, day);
              return (
                <div
                  key={day}
                  className={mode ? "day" : ""}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) =>
                    drop(e.dataTransfer.getData("text/plain"), day)
                  }
                >
                  <button
                    className={day === now ? "soft" : "plain"}
                    onClick={() => {
                      pick(day);
                      m(0);
                    }}
                  >
                    {day.slice(5)} 周{weekdays[parseISO(day).getDay()]}
                  </button>
                  <small className={n > cap ? "danger" : ""}>
                    {n}/{cap} 分钟 {!cap && "休息"}
                  </small>
                  {tasks.map((i) => row(i, day))}
                </div>
              );
            })}
          </div>
        )}
        {d.settings.slot && <small>学习时段 · {d.settings.slot}</small>}
        {backlog.length > 0 && (
          <details>
            <summary>
              有 {backlog.length}{" "}
              项任务已过计划日期但还没完成。点「重新规划」可先查看新的安排。
            </summary>
            <small>
              本次跳过只在这里暂时隐藏任务，原日期不变。分天任务建议用重新规划。
            </small>
            {backlog
              .filter((i) => !skipped.includes(i.id))
              .map((i) => (
                <div className="stack" key={i.id}>
                  <Task date={parts(i).at(-1)!.date} i={i} />
                  <button
                    className="plain"
                    onClick={() => skip([...skipped, i.id])}
                  >
                    本次跳过
                  </button>
                </div>
              ))}
            {skipped.length > 0 && (
              <button onClick={() => skip([])}>显示本次跳过的任务</button>
            )}
          </details>
        )}
      </section>
      <section className="card">
        <h2>学习路线</h2>
        {active(d, "路线").map((i) => (
          <div key={i.id} className="row route-entry">
            <button className="line" onClick={() => set({ edit: i })}>
              {i.title}
            </button>
            <RouteBadge status={routeState(d, i)} />
            <RouteToggle route={i} />
          </div>
        ))}
        <p className="whitespace-pre-line">{d.settings.phases}</p>
      </section>
    </div>
  );
}
