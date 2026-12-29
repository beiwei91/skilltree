import { deviceSettings } from "../services/device";
import { android } from "../services/files";
import { useEffect, useState } from "react";
import { Play, Pause, Square, Plus } from "lucide-react";
import { active, find, item, metadata, today, type Data } from "../models";
import { useApp, change, put, start, toast, set, add, get } from "../stores";
import { StudyGuide } from "../components/StudyGuide";
export function elapsed(t: NonNullable<Data["timer"]>) {
  return t.elapsed + (t.since ? Math.max(0, Date.now() - t.since) : 0);
}
export function useAlarm() {
  const {
    ready,
    d: { timer, settings },
  } = useApp();
  const alarm =
    !settings.notify || !timer?.limit
      ? 0
      : timer.since
        ? timer.since + timer.limit - timer.elapsed
        : timer.elapsed >= timer.limit
          ? -1
          : 0;
  useEffect(() => {
    if (ready) deviceSettings(settings.dark, alarm);
  }, [ready, settings.dark, alarm]);
  useEffect(() => {
    if (!timer?.limit || !timer.since) return;
    const id = setInterval(async () => {
      if (elapsed(timer) < timer.limit) return;
      clearInterval(id);
      const ok = await change((d) => {
        const t = d.timer;
        if (!t || t.id !== timer.id || !t.since) throw Error("计时状态已变化");
        t.elapsed = t.limit;
        t.since = 0;
      });
      if (ok) {
        toast("计时结束，请在专注学习页确认");
        if (
          !android &&
          get().d.settings.notify &&
          "Notification" in window &&
          Notification.permission === "granted"
        )
          try {
            new Notification("技能树 · 计时结束");
          } catch {
            toast("计时结束 · 系统通知不可用");
          }
      }
    }, 500);
    return () => clearInterval(id);
  }, [timer]);
}
export function TimerPage() {
  const d = useApp((s) => s.d),
    t = d.timer;
  const task = t && !t.break && t.task ? find(d, t.task) : undefined;
  const [mode, m] = useState("25 + 5"),
    [limit, l] = useState(25),
    [rest, r] = useState(5),
    [summary, s] = useState(""),
    [links, a] = useState({ node: "", project: "", task: "" }),
    [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const ms = t ? elapsed(t) : 0,
    finished = t && t.limit > 0 && ms >= t.limit;
  const seconds = Math.max(
    0,
    Math.ceil((t ? (t.limit ? t.limit - ms : ms) : limit * 60000) / 1000),
  );
  const label = [
    Math.floor(seconds / 3600),
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  function finish() {
    change((d) => {
      const timer = d.timer;
      if (!timer || timer.id !== t?.id) throw Error("计时已结束");
      const ms = Math.min(timer.limit || Infinity, elapsed(timer));
      if (!timer.break && ms >= 30000)
        put(
          d,
          item("记录", summary || find(d, timer.task)?.title || "专注学习", {
            task: timer.task,
            project: timer.project,
            node: timer.node,
            date: today(d.settings.zone),
            minutes: Math.round(ms / 60000),
          }),
        );
      d.timer =
        !timer.break && timer.rest && ms >= timer.limit
          ? {
              ...timer,
              ...metadata(),
              since: Date.now(),
              elapsed: 0,
              limit: timer.rest,
              rest: 0,
              break: true,
            }
          : null;
    }).then((ok) => {
      if (ok) {
        s("");
        toast(
          t?.break
            ? "休息结束"
            : ms < 30000
              ? "不足 30 秒，未计入学习记录"
              : "专注已记录",
        );
      }
    });
  }
  return (
    <div className="stack">
      <h1>专注学习</h1>
      <section className="card center stack">
        {!t ? (
          <>
            <div className="row wrap">
              {["25 + 5", "50 + 10", "自定义", "正计时"].map((n, i) => (
                <button
                  className={mode === n ? "soft" : ""}
                  key={n}
                  onClick={() => {
                    m(n);
                    l([25, 50, 30, 0][i]);
                    r([5, 10, 0, 0][i]);
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            {mode === "自定义" && (
              <div className="duo">
                <label>
                  专注分钟
                  <input
                    type="number"
                    value={limit}
                    onChange={(e) => l(+e.target.value)}
                  />
                </label>
                <label>
                  休息分钟
                  <input
                    type="number"
                    value={rest}
                    onChange={(e) => r(+e.target.value)}
                  />
                </label>
              </div>
            )}
            <div className="row wrap toolbar">
              {(["task", "node", "project"] as const).map((key, j) => {
                const kind = (["任务", "节点", "项目"] as const)[j];
                return (
                  <select
                    aria-label={kind}
                    key={key}
                    value={links[key]}
                    onChange={(e) => {
                      const i = find(d, e.target.value);
                      a({
                        ...links,
                        [key]: e.target.value,
                        ...(i && j === 0
                          ? { node: i.node, project: i.project }
                          : i && j === 1
                            ? { project: i.project }
                            : {}),
                      });
                    }}
                  >
                    <option value="">关联{kind}</option>
                    {active(d, kind)
                      .filter((i) => !i.done)
                      .map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.title}
                        </option>
                      ))}
                  </select>
                );
              })}
            </div>
          </>
        ) : (
          <h2>
            {t.break
              ? "休息一下"
              : find(d, t.task || t.node || t.project)?.title || "自由专注"}
          </h2>
        )}
        <div className="clock">{label}</div>
        {finished && <h2>时间到了！</h2>}
        {t && !t.break && (
          <input
            placeholder="结束前写下简短学习总结"
            maxLength={240}
            value={summary}
            onChange={(e) => s(e.target.value)}
          />
        )}
        <div className="row">
          {t ? (
            <>
              {!finished && (
                <button
                  onClick={() =>
                    change((d) => {
                      if (d.timer) {
                        d.timer.elapsed = elapsed(d.timer);
                        d.timer.since = d.timer.since ? 0 : Date.now();
                      }
                    })
                  }
                >
                  {t.since ? <Pause /> : <Play />}
                  {t.since ? "暂停" : "继续"}
                </button>
              )}
              <button className="primary" onClick={finish}>
                <Square />
                结束{!t.break && "并记录"}
              </button>
            </>
          ) : (
            <button
              className="primary"
              disabled={limit < 0 || rest < 0 || limit > 1440 || rest > 1440}
              onClick={() => start(undefined, limit, rest, links)}
            >
              <Play />
              开始专注
            </button>
          )}
        </div>
        <small>
          按分钟四舍五入，少于 30 秒不计入。系统挂起页面时提醒可能延迟。
        </small>
      </section>
      {task && !task.deleted && <StudyGuide task={task} />}
      <section className="card">
        <div className="row between">
          <h2>学习记录</h2>
          <button onClick={() => add("记录")}>
            <Plus />
            手动补录
          </button>
        </div>
        {active(d, "记录")
          .reverse()
          .map((i) => (
            <button
              className="line"
              key={i.id}
              onClick={() => set({ edit: i })}
            >
              {i.date} · {i.title}
              <b>{i.minutes} 分钟</b>
            </button>
          ))}
      </section>
    </div>
  );
}
