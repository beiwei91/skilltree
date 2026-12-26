import {
  CalendarDays,
  ArrowUpRight,
  Play,
  Plus,
  Pause,
  ChartNoAxesColumn,
  Flag,
  GitFork,
  ListChecks,
  ChevronRight,
  Timer,
  Target,
  CircleCheckBig,
  CalendarClock,
  Sparkles,
} from "lucide-react";
import { format, parseISO } from "date-fns";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
} from "recharts";
import { useState } from "react";
import { useApp, set, go, change, add, start } from "../stores";
import { active, find, today, state } from "../models";
import { GoalSummary } from "./Goals";
import { SkillPicker } from "../components/SkillPicker";
import { Task } from "../components/Tasks";
import { Landscape } from "../components/Landscape";
import { Expedition } from "../components/Expedition";
import { onDay, shift, minutes, capacity } from "../services/scheduler";
import { createWorkspace } from "../data/empty";
import { backlogFor, dueLabel, nextStudyTask } from "../services/study";

export const weekdays = "日一二三四五六";
export function Home() {
  const { d, first } = useApp(),
    s = d.settings,
    date = today(s.zone),
    dt = parseISO(date);
  const [filter, f] = useState("全部");
  const tasks = onDay(d, date),
    done = tasks.filter((i) => i.done).length,
    total = tasks.reduce((n, i) => n + minutes(i, date), 0);
  const stats = Array.from({ length: 7 }, (_, i) => {
    const day = shift(date, i - 6);
    return {
      day: "周" + weekdays[parseISO(day).getDay()],
      分钟: active(d, "记录")
        .filter((r) => r.date === day)
        .reduce((n, r) => n + r.minutes, 0),
    };
  });
  const overdue = backlogFor(d, date);
  const suggested = nextStudyTask(d, tasks);
  const visible = tasks.filter(
    (i) => filter === "全部" || i.done === (filter === "已完成"),
  );
  const available = capacity(d, date);
  const goals = active(d, "目标");
  const mission = s.game && !s.goal && goals.length === 1 ? goals[0].title : "";
  const learned = stats[6].分钟;
  const current = active(d, "节点").filter((i) => state(d, i) === "学习中");
  const next = [...new Set(tasks.filter((i) => !i.done).map((i) => i.node))]
    .map((id) => find(d, id))
    .filter((i) => !!i)
    .filter((i) => !i.deleted && state(d, i) !== "已掌握");
  const deadlines = d.items
    .filter((i) => !i.deleted && i.due && !i.done && i.status !== "已掌握")
    .sort((a, b) => a.due.localeCompare(b.due))
    .slice(0, 3);
  const m = active(d, "里程碑")
    .filter((i) => !i.done && !find(d, i.project)?.deleted)
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"))[0];
  return (
    <div className="stack overview">
      <div className="row between">
        <h1>学习总览</h1>
        <span className="muted row">
          <CalendarDays />
          {format(dt, "yyyy年M月d日")} · 星期{weekdays[dt.getDay()]}
        </span>
      </div>
      <div className={s.pet ? "hero with-pet" : "hero"}>
        {s.game ? (
          <Expedition />
        ) : (
          <>
            <Landscape pet={s.pet} />
            <div className="daily-ring">
              <svg viewBox="0 0 132 132" aria-hidden="true">
                <circle
                  cx="66"
                  cy="66"
                  r="58"
                  fill="none"
                  stroke="currentColor"
                  opacity=".12"
                  strokeWidth="7"
                />
                <circle
                  cx="66"
                  cy="66"
                  r="58"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="7"
                  strokeLinecap="round"
                  pathLength="100"
                  strokeDasharray={
                    tasks.length && done
                      ? (done / tasks.length) * 100 + " 100"
                      : "0 100"
                  }
                  transform="rotate(-90 66 66)"
                />
              </svg>
              <strong>
                {tasks.length ? Math.round((done / tasks.length) * 100) : 0}%
              </strong>
              <span>今日完成率</span>
            </div>
          </>
        )}
        <div className="relative">
          <div className="row kicker">
            <Target />{" "}
            {s.game ? (mission ? "主线使命" : "今日主线") : "今日目标"}
          </div>
          <h2>
            {s.pause ? "计划已暂停" : s.goal || mission || "从一个小目标开始"}
          </h2>
          <div className="row metrics">
            {[
              ["计划学习", total, Timer],
              ["已专注", learned, Clock],
              ["完成任务", done, CircleCheckBig],
            ].map(([label, n, Icon], j) => {
              const Symbol = Icon as typeof Timer;
              return (
                <div key={j}>
                  <small>
                    <Symbol />
                    {String(label)}
                  </small>
                  <strong>{Number(n)}</strong>
                  {j === 2 ? " / " + tasks.length + " 项" : " 分钟"}
                </div>
              );
            })}
          </div>
          <div className="row">
            <button
              className="primary"
              title={d.timer ? "返回当前计时" : suggested?.title || "自由专注"}
              onClick={() => start(suggested)}
            >
              <Play fill="currentColor" />
              {d.timer
                ? "返回专注"
                : !suggested && tasks.length > done
                  ? "自由专注"
                  : "开始专注"}
            </button>
            <button
              className="plain"
              onClick={() =>
                change((x) => {
                  x.settings.pause = !s.pause;
                })
              }
            >
              {s.pause ? <Play /> : <Pause />}
              {s.pause ? "恢复计划" : "暂停计划"}
            </button>
          </div>
        </div>
      </div>
      <GoalSummary />
      {first && d.items.length > 0 && (
        <section className="card setup row wrap">
          <div className="grow">
            <b>本地计划预览</b>
            <small>首次编辑或启用后保存到此浏览器，原文件保持不变。</small>
          </div>
          <button className="primary" onClick={() => change(() => {})}>
            启用计划
          </button>
          <button
            onClick={() => change((d) => Object.assign(d, createWorkspace()))}
          >
            空白开始
          </button>
        </section>
      )}
      {!active(d, "路线").length && (
        <section
          className="card route-guide"
          aria-labelledby="route-guide-title"
        >
          <h2 id="route-guide-title">
            <Sparkles />
            想学什么？让 AI 帮你规划第一条路线
          </h2>
          <p>
            写下目标和目前的基础，AI
            规划助手会帮你列出要学的技能和先后顺序。预览满意后，再把路线加入技能树。
          </p>
          <form
            className="row wrap"
            onSubmit={(event) => {
              event.preventDefault();
              const goal = new FormData(event.currentTarget).get("goal");
              go(8, "", String(goal ?? "").trim());
            }}
          >
            <input
              name="goal"
              aria-label="学习目标"
              placeholder="例如：我没学过摄影，想用手机拍好夜景"
            />
            <button type="submit" className="primary">
              用 AI 创建路线 <ChevronRight />
            </button>
          </form>
          <div className="row wrap">
            <small>下一步可修改目标，不会自动发送。</small>
            <button className="plain" onClick={() => add("路线")}>
              新建路线
            </button>
            <button className="plain" onClick={() => go(9, "plan-files")}>
              导入备份
            </button>
          </div>
        </section>
      )}
      <div className="columns">
        <div className="stack">
          <section
            className={
              tasks.length ? "card today-tasks" : "card today-tasks empty-day"
            }
          >
            <div className="row between">
              <h2>
                <ListChecks />
                今日任务{" "}
                <span className="badge">
                  {done}/{tasks.length}
                </span>
              </h2>
              <button className="soft" onClick={() => add("任务")}>
                <Plus />
                添加任务
              </button>
            </div>
            <div className="track">
              <div
                style={{ width: (100 * done) / (tasks.length || 1) + "%" }}
              />
            </div>
            <div className="row between wrap task-filters">
              <div className="row">
                {["全部", "待完成", "已完成"].map((l) => (
                  <button
                    key={l}
                    aria-pressed={filter === l}
                    className={filter === l ? "soft" : "plain"}
                    onClick={() => f(l)}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <small className={total > available ? "danger" : ""}>
                {total > available
                  ? "比可用时间多 " + (total - available) + " 分钟"
                  : "今天可用 " + available + " 分钟"}
              </small>
            </div>
            <SkillPicker date={date} onAdded={() => f("全部")} />
            {visible.map((i) => (
              <Task
                i={i}
                key={i.id}
                date={date}
                suggested={!d.timer && suggested?.id === i.id}
              />
            ))}
            {tasks.length > 0 && !visible.length && (
              <p>
                {filter === "待完成"
                  ? "今日任务已全部完成。"
                  : "今天还没有完成的任务。"}
              </p>
            )}
            {overdue.length > 0 && (
              <button className="line" onClick={() => go(2)}>
                {overdue.length} 项未按时完成 · 查看安排 <ChevronRight />
              </button>
            )}
            {!tasks.length && (
              <p className="empty-message">
                {s.pause ? "恢复后继续学习" : "今天没有安排，享受一点空闲吧。"}
              </p>
            )}
            <button className="plain centerLink" onClick={() => go(2)}>
              查看学习计划
              <ChevronRight />
            </button>
          </section>
          <section className="card">
            <h2>
              <Flag />
              项目里程碑
            </h2>
            {m ? (
              <button className="line" onClick={() => set({ edit: m })}>
                <span>
                  {find(d, m.project)?.title}
                  <small>
                    {m.title}
                    {m.due && " · " + dueLabel(m.due, date)}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ) : (
              <p>暂无待完成里程碑</p>
            )}
          </section>
        </div>
        <div className="stack">
          <section className="card">
            <div className="row between">
              <h2>
                <ChartNoAxesColumn />
                学习趋势
              </h2>
              <small>最近 7 天</small>
            </div>
            <p>
              累计 <b>{stats.reduce((a, v) => a + v.分钟, 0)}</b> 分钟
            </p>
            <ResponsiveContainer width="100%" height={145}>
              <BarChart data={stats} margin={{ left: -24, top: 5 }}>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--line)"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="day"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 11 }}
                />
                <YAxis
                  domain={[0, (max: number) => Math.max(60, max)]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: "#12967711" }}
                  contentStyle={{ background: "var(--card)" }}
                />
                <Bar
                  dataKey="分钟"
                  radius={[5, 5, 2, 2]}
                  fill={s.game ? (s.dark ? "#67e1e6" : "#7051df") : "#27aa90"}
                  background={{ fill: "#63b79f14", radius: 5 }}
                  barSize={19}
                />
              </BarChart>
            </ResponsiveContainer>
          </section>
          <section className="card">
            <div className="row between">
              <h2>
                <GitFork />
                {current.length ? "正在学习" : "待学技能"}
              </h2>
              <button className="plain" title="技能树" onClick={() => go(1)}>
                <ArrowUpRight />
              </button>
            </div>
            {(current.length ? current : next).slice(0, 3).map((i, k) => (
              <button className="line" key={k} onClick={() => go(1, i.id)}>
                <span>
                  {i.title}
                  <small>
                    {i.stage} · {state(d, i)}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
            {!current.length && !next.length && <p>暂未开始学习</p>}
          </section>
          <section className="card">
            <h2>
              <CalendarClock />
              近期截止
            </h2>
            {deadlines.map((i) => (
              <button
                className="line"
                key={i.id}
                onClick={() => set({ edit: i })}
              >
                <span>
                  {i.title}
                  <small>
                    {i.due} {i.description}
                  </small>
                </span>
                <b className={i.due < date ? "late" : ""}>
                  {dueLabel(i.due, date)}
                </b>
              </button>
            ))}
            {!deadlines.length && <p>暂无截止日期</p>}
          </section>
        </div>
      </div>
    </div>
  );
}
const Clock = CalendarClock;
