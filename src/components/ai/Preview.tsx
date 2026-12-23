import { CalendarDays, Check, ArrowRight, ListChecks } from "lucide-react";
import { find, type Data, type Item, validate } from "../../models";
import { change, get, put, toast } from "../../stores";
import { dayChanges, total, fieldNames } from "../../services/advice";
import { TreeCompare } from "./TreeCompare";

export type PreviewData = {
  contentOnly?: boolean;
  summary?: string;
  before: Data;
  after: Data;
  rows: Item[];
  rev: number;
  conflicts: string[];
};
// A content edit must not award XP or backfill a completion date.
function applyRow(d: Data, row: Item, contentOnly: boolean) {
  if (contentOnly) Object.assign(find(d, row.id)!, row);
  else put(d, row);
}
export function simulate(
  before: Data,
  rows: Item[],
  rev: number,
  conflicts: string[] = [],
  contentOnly = false,
): PreviewData {
  const after = structuredClone(before);
  for (const i of rows) applyRow(after, i, contentOnly);
  validate(after);
  return {
    contentOnly,
    before,
    after,
    rows: rows.map((i) => find(after, i.id)!),
    rev,
    conflicts,
  };
}

function value(d: Data, i: Item, key: keyof Item) {
  const v = i[key];
  if (typeof v === "boolean") return v ? "是" : "否";
  if (!v && v !== 0) return "未设置";
  if (["goalId", "node", "route", "project", "task"].includes(key))
    return find(d, String(v))?.title || "未关联";
  if (key === "deps")
    return i.deps.map((id) => find(d, id)?.title).join("、") || "无";
  if (key === "parts")
    return (
      i.parts.map((p) => p.date + " · " + p.minutes + " 分钟").join("，") ||
      "无"
    );
  if (key === "minutes") return v + " 分钟";
  if (key === "progress") return v + "%";
  if (key === "priority") return ["", "低", "中", "高"][i.priority];
  return String(v);
}
function Detail({
  i,
  before,
  after,
  expanded,
}: {
  i: Item;
  before: Data;
  after: Data;
  expanded?: boolean;
}) {
  const old = find(before, i.id);
  const keys = (Object.keys(fieldNames) as (keyof Item)[]).filter((k) => {
    if (["version", "kind", "id"].includes(k) || !(k in i)) return false;
    if (old) return JSON.stringify(old[k]) !== JSON.stringify(i[k]);
    // 统一模型包含其他类型的默认字段。新增时只展示有意义的值。
    if (k === "type" && i.type === "网页") return false;
    if (["status", "difficulty", "progress"].includes(k) && i.kind !== "节点")
      return false;
    if (["weight", "roll", "split"].includes(k) && i.kind !== "任务")
      return false;
    if (k === "minutes" && !["节点", "任务"].includes(i.kind)) return false;
    const v = i[k];
    return (
      v !== false &&
      v !== null &&
      v !== "" &&
      (!Array.isArray(v) || v.length > 0)
    );
  });
  return (
    <details className="ai-detail" open={expanded}>
      <summary>
        {old ? "修改" : "新增"}
        {i.kind} · {i.title}
      </summary>
      {keys.map((k) => (
        <div key={k}>
          <b>{fieldNames[k]}</b>
          <span>
            {old && (
              <>
                <span className="muted">{value(before, old, k)}</span> →{" "}
              </>
            )}
            {value(after, i, k)}
          </span>
        </div>
      ))}
    </details>
  );
}

export function Preview({
  data,
  rev,
  back,
  done,
}: {
  data: PreviewData;
  rev: number;
  back: () => void;
  done: () => void;
}) {
  const { before, after, rows } = data;
  const ids = new Set(rows.map((i) => i.id));
  const days = dayChanges(before, after, ids);
  const added = rows.filter((i) => !find(before, i.id)).length;
  const stale = rev !== data.rev;
  const blocked = stale || data.conflicts.length > 0;
  async function apply() {
    if (blocked) return;
    const ok = await change((d) => {
      if (get().rev !== data.rev) throw Error("数据已变化，请重新预览。");
      for (const i of rows) applyRow(d, i, !!data.contentOnly);
    }, "导入前");
    if (ok) {
      toast("已导入，可在设置中撤销");
      done();
    }
  }
  return (
    <section className="card stack ai-preview">
      <div className="row between wrap">
        <h2>确认变更</h2>
        <span className="badge">仅预览 · 尚未保存</span>
      </div>
      {!data.contentOnly && (
        <div className="ai-counts">
          {[
            ["新增条目", added],
            ["修改条目", rows.length - added],
            ["涉及日期", days.length],
          ].map(([name, n]) => (
            <div key={name}>
              <strong>{n}</strong> {name}
            </div>
          ))}
        </div>
      )}
      {data.conflicts.length > 0 && (
        <div className="ai-error" role="alert">
          <b>暂时无法导入，请返回修改建议</b>
          {data.conflicts.map((msg, n) => (
            <div key={n}>{msg}</div>
          ))}
        </div>
      )}
      {data.summary && <p className="edit-tip">{data.summary}</p>}
      {!data.contentOnly && (
        <>
          <TreeCompare before={before} after={after} rows={rows} />
          <div className="ai-block">
            <h3>
              <CalendarDays />
              每日计划变化
            </h3>
            {days.length === 0 ? (
              <p>每天的任务和时长保持不变。</p>
            ) : (
              <div className="ai-days">
                {days.map(({ date, old, next, limit }) => (
                  <section className="ai-day" key={date}>
                    <div className="row between wrap">
                      <b>{date}</b>
                      <small className={total(next) > limit ? "danger" : ""}>
                        预算 {limit} 分钟 ·{" "}
                        {total(next) > limit
                          ? "超出 " + (total(next) - limit)
                          : "剩余 " + (limit - total(next))}{" "}
                        分钟
                      </small>
                    </div>
                    <div className="ai-sides">
                      {[old, next].map((list, j) => (
                        <div key={j}>
                          <div className="row between">
                            <small>{j ? "调整后" : "调整前"}</small>
                            <b>{total(list)} 分钟</b>
                          </div>
                          <div className="track">
                            <div
                              style={{
                                width:
                                  Math.min(
                                    100,
                                    (100 * total(list)) / (limit || 1),
                                  ) + "%",
                                background:
                                  total(list) > limit
                                    ? "#cc5637"
                                    : j
                                      ? "var(--green)"
                                      : "var(--muted)",
                              }}
                            />
                          </div>
                          {!list.length && <small>无任务</small>}
                          {list.map(({ task, minutes }) => (
                            <div
                              key={task.id}
                              className={
                                "ai-task " +
                                (ids.has(task.id) ||
                                ![next, old][j].some(
                                  (x) => x.task.id === task.id,
                                )
                                  ? "ai-highlight"
                                  : "")
                              }
                            >
                              <span>
                                {task.done ? "✓ " : ""}
                                {task.title}
                              </span>
                              <span>{minutes} 分钟</span>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </div>
        </>
      )}
      <div className="ai-block">
        <h3>
          <ListChecks />
          {data.contentOnly ? "修改前后对比" : "逐项查看 · " + rows.length}
        </h3>
        <div className="ai-details">
          {rows.map((i) => (
            <Detail
              expanded={data.contentOnly}
              key={i.id}
              i={i}
              before={before}
              after={after}
            />
          ))}
        </div>
      </div>
      {stale ? (
        <div role="alert" className="danger">
          学习数据已更新，请返回重新校验。
        </div>
      ) : (
        <small>
          确认前会自动创建快照。需要撤销时，打开设置中的「历史版本与撤销」。
        </small>
      )}
      <div className="row wrap between">
        <button onClick={back}>
          <ArrowRight style={{ transform: "rotate(180deg)" }} />
          返回修改
        </button>
        <button className="primary" disabled={blocked} onClick={apply}>
          <Check />
          确认导入 {rows.length} 项
        </button>
      </div>
    </section>
  );
}
