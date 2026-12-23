import { SkillPicker } from "../components/SkillPicker";
import { useState } from "react";
import {
  Target,
  Flag,
  Sparkles,
  Plus,
  ChevronRight,
  Lock,
  Check,
  Pencil,
  Compass,
} from "lucide-react";
import {
  active,
  item,
  find,
  pendingRoutes,
  today,
  type Data,
  type Item,
} from "../models";
import { go, useApp, save, change, add, set, get } from "../stores";

function progress(nodes: Item[]) {
  const count = nodes.filter((n) => n.status === "已掌握").length;
  const percent = nodes.length ? Math.floor((100 * count) / nodes.length) : 0;
  return { count, percent };
}
function branches(d: Data, goal?: Item) {
  const routes = active(d, "路线").filter((r) => goal && r.goalId === goal.id);
  const ids = new Set(routes.map((r) => r.id));
  const nodes = active(d, "节点").filter((n) => ids.has(n.route));
  return { routes, nodes, ...progress(nodes) };
}
export function GoalSummary() {
  const { d } = useApp();
  const goals = active(d, "目标");
  if (!goals.length)
    return (
      <button className="goal-entry" onClick={() => go(10)}>
        <Target />
        将多条路线组合成一个学习目标
        <ChevronRight />
      </button>
    );
  return (
    <section className="goal-grid">
      {goals.map((g) => {
        const { routes, percent } = branches(d, g);
        return (
          <button
            key={g.id}
            className="goal-entry"
            onClick={() => go(10, g.id)}
          >
            <Target />
            <span className="grow">
              {g.title}
              <small>{routes.length} 棵子技能树</small>
              <span className="track">
                <span style={{ width: percent + "%" }} />
              </span>
            </span>
            <b>{percent}%</b>
            <ChevronRight />
          </button>
        );
      })}
    </section>
  );
}
export function Goals() {
  const { d, rev, focusId } = useApp(),
    game = d.settings.game;
  const goals = active(d, "目标"),
    routes = active(d, "路线");
  const [draft, edit] = useState<Item>(),
    [id, select] = useState(focusId);
  const [planning, plan] = useState(""),
    [date, schedule] = useState(today(d.settings.zone));
  const goal = goals.find((g) => g.id === id) ?? goals[0];
  const { nodes, routes: trees, count, percent } = branches(d, goal);
  const free = routes.filter((i) => !i.goalId);
  const Icon = game ? Compass : Target;
  async function remove(g: Item) {
    if (
      !confirm(
        "移除目标「" +
          g.title +
          "」？所属路线将独立保留并解除子树之间的前置关系，节点、学习记录和任务不变。",
      )
    )
      return;
    if (
      await change((x) => {
        if (rev !== get().rev) throw Error("数据已更新，请重试");
        find(x, g.id)!.deleted = true;
        for (const r of active(x, "路线"))
          if (r.goalId === g.id) {
            r.goalId = "";
            r.deps = [];
          }
      }, "移除目标前")
    )
      edit(undefined);
  }
  return (
    <div className="stack goals">
      <div className="row wrap between">
        <h1>{game ? "主线使命" : "学习目标"}</h1>
        <div className="row wrap">
          <button onClick={() => go(8, "new-goal")}>
            <Sparkles />
            AI 拆解目标
          </button>
          <button className="primary" onClick={() => edit(item("目标", ""))}>
            <Plus />
            新建目标
          </button>
        </div>
      </div>
      {draft ? (
        <form
          className="card stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await save({ ...draft, title: draft.title.trim() })) {
              select(draft.id);
              edit(undefined);
            }
          }}
        >
          <label>
            目标名称
            <input
              required
              autoFocus
              maxLength={240}
              value={draft.title}
              placeholder="想独立完成什么？"
              onChange={(e) => edit({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            达成标准
            <textarea
              value={draft.description}
              placeholder="如何检验自己已经学会？"
              onChange={(e) => edit({ ...draft, description: e.target.value })}
            />
          </label>
          <label>
            目标日期（可选）
            <input
              type="date"
              value={draft.due}
              onChange={(e) => edit({ ...draft, due: e.target.value })}
            />
          </label>
          <div className="row wrap">
            {find(d, draft.id) && (
              <button
                type="button"
                className="danger"
                onClick={() => remove(draft)}
              >
                移除目标
              </button>
            )}
            <button type="button" onClick={() => edit(undefined)}>
              取消
            </button>
            <button className="primary" disabled={!draft.title.trim()}>
              保存目标
            </button>
          </div>
        </form>
      ) : !goal ? (
        <section className="card mission stack">
          <Icon />
          <h2>从一个想做到的事情开始</h2>
          <p>
            建立目标后，把已有路线加入进来，或让 AI
            拆成几棵子技能树。完成关联的技能学习任务，就能点亮节点、推进目标。
          </p>
        </section>
      ) : (
        <>
          {goals.length > 1 && (
            <select
              aria-label="切换目标"
              value={goal.id}
              onChange={(e) => select(e.target.value)}
            >
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </select>
          )}
          <section className="card mission stack">
            <div className="row between wrap">
              <h2>
                <Icon />
                {goal.title}
              </h2>
              <button onClick={() => edit(goal)}>
                <Pencil />
                编辑目标
              </button>
            </div>
            {goal.description && <p>{goal.description}</p>}
            <div className="row wrap between">
              <small>
                {goal.due && "目标日期 " + goal.due + " · "}已掌握 {count} /{" "}
                {nodes.length} 个技能
              </small>
              <strong>{percent}%</strong>
            </div>
            <div className="track">
              <div style={{ width: percent + "%" }} />
            </div>
            <div className="row wrap">
              <button
                className="primary"
                onClick={() => add("路线", { goalId: goal.id })}
              >
                <Plus />
                新建子树
              </button>
              <button
                onClick={() =>
                  go(8, goal.id, goal.title + " " + goal.description)
                }
              >
                <Sparkles />
                为目标规划子树
              </button>
              <button
                aria-expanded={planning === goal.id}
                onClick={() => plan(planning === goal.id ? "" : goal.id)}
              >
                安排学习任务
              </button>
            </div>
            {planning === goal.id && (
              <div className="stack">
                <label>
                  学习日期
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => schedule(e.target.value)}
                  />
                </label>
                {date && <SkillPicker goalId={goal.id} date={date} />}
                <button className="plain" onClick={() => go(2)}>
                  查看全部学习计划
                </button>
              </div>
            )}
          </section>
          <h2>
            {game ? "探索领域" : "子技能树"} · {trees.length}
          </h2>
          {!trees.length && <p>新建一条路线，或从下方选择独立路线加入目标。</p>}
          <div className="goal-grid">
            {trees.map((r, j) => {
              const list = nodes.filter((n) => n.route === r.id),
                p = progress(list),
                waiting = pendingRoutes(d, r);
              const Symbol =
                p.percent === 100 ? Check : waiting.length ? Lock : Flag;
              return (
                <article className="card stack" key={r.id}>
                  <div className="row between">
                    <span className="badge">
                      <Symbol />
                      {game ? "区域 " : "路线 "}
                      {j + 1}
                    </span>
                    <small>
                      {r.paused
                        ? "已暂停"
                        : p.percent === 100
                          ? "已完成"
                          : waiting.length
                            ? "待解锁"
                            : !list.length
                              ? "待添加节点"
                              : p.count
                                ? "学习中"
                                : "可学习"}
                    </small>
                  </div>
                  <h3>{r.title}</h3>
                  <div className="track">
                    <div style={{ width: p.percent + "%" }} />
                  </div>
                  <small>
                    已掌握 {p.count} / {list.length}
                    {waiting.length
                      ? " · 先完成 " +
                        waiting.map((k) => find(d, k)?.title).join("、")
                      : ""}
                  </small>
                  <div className="row wrap">
                    <button onClick={() => go(1, r.id)}>
                      进入子树
                      <ChevronRight />
                    </button>
                    {!r.paused && !!list.length && !waiting.length && (
                      <button
                        className="plain"
                        onClick={() => go(8, "schedule:" + r.id)}
                      >
                        AI 排期
                      </button>
                    )}
                    <button className="plain" onClick={() => set({ edit: r })}>
                      编辑路线
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
      {!draft && !!free.length && (
        <section className="card stack">
          <h2>独立路线</h2>
          {free.map((r) => (
            <div className="row wrap between" key={r.id}>
              <button className="plain" onClick={() => go(1, r.id)}>
                {r.title}
              </button>
              {goal && (
                <button
                  onClick={() => set({ edit: { ...r, goalId: goal.id } })}
                >
                  加入当前目标
                </button>
              )}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
