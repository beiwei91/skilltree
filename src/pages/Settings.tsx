import { DesktopUpdate } from "../components/DesktopUpdate";
import { ModelSettings } from "../components/ai/ModelSettings";
import { PlanFiles } from "../components/ai/PlanFiles";
import { useState, useEffect } from "react";
import { type Config, validate, today, type Data, find } from "../models";
import { useApp, change, toast, get } from "../stores";
import { desktop, repo, type Snapshot } from "../repositories";
import { json } from "../services/files";
import { Transfer } from "../components/Transfer";
import { weekdays } from "./Home";
export function Settings() {
  const { d, rev, focusId } = useApp(),
    s = d.settings,
    [v, u] = useState(s),
    [history, h] = useState<Snapshot[]>([]);
  useEffect(() => {
    repo.history().then(h);
  }, [rev]);
  useEffect(() => {
    if (focusId) document.getElementById(focusId)?.scrollIntoView();
  }, [focusId]);
  function patch(p: Partial<Config>) {
    u({ ...v, ...p });
  }
  function restore(data: Data, full = false) {
    if (
      !confirm(
        full
          ? "完整覆盖当前数据（包括笔记、记录与计时器）？"
          : "恢复计划及项目，保留笔记、学习记录、伙伴和计时？",
      )
    )
      return;
    change((d) => {
      if (full) Object.assign(d, structuredClone(data));
      else {
        const keep = ["笔记", "记录", "资料"];
        const preserved = d.items.filter((i) => keep.includes(i.kind));
        const plan = structuredClone(
          data.items.filter((i) => !keep.includes(i.kind)),
        );
        const refs = d.items
          .filter((i) => !keep.includes(i.kind) && !find(data, i.id))
          .map((i) => ({ ...i, deleted: true }));
        d.items = [...plan, ...preserved, ...refs];
        const { budget, week, overrides, pause, phases, goal } = data.settings;
        Object.assign(d.settings, {
          budget,
          week,
          overrides,
          pause,
          phases,
          goal,
        });
      }
    }, "恢复前").then((ok) => {
      if (ok) {
        u(get().d.settings);
        toast("已恢复");
      }
    });
  }
  async function read(file?: File) {
    if (!file) return;
    try {
      if (file.size > 20000000) throw Error("上限 20 MB");
      restore(validate(JSON.parse(await file.text())), true);
    } catch (e) {
      toast("无效备份 " + e);
    }
  }
  return (
    <div className="stack">
      <h1>设置</h1>
      {desktop && <DesktopUpdate />}
      <section className="card stack">
        <h2>个人偏好</h2>
        <div className="duo">
          {(
            [
              "name",
              "goal",
              "budget",
              "slot",
              "zone",
              "categories",
              "profile",
              "phases",
            ] as const
          ).map((key, i) => (
            <label key={key}>
              {
                [
                  "称呼",
                  "今日目标",
                  "每日可用分钟",
                  "学习时间段",
                  "时区",
                  "自定义分类（逗号分隔）",
                  "个人背景",
                  "阶段目标",
                ][i]
              }
              {i > 5 ? (
                <textarea
                  rows={5}
                  value={v[key]}
                  onChange={(e) => patch({ [key]: e.target.value })}
                />
              ) : (
                <input
                  type={key === "budget" ? "number" : "text"}
                  value={v[key]}
                  onChange={(e) =>
                    patch({
                      [key]:
                        key === "budget" ? +e.target.value : e.target.value,
                    })
                  }
                />
              )}
            </label>
          ))}
        </div>
        <div className="row wrap">
          学习日
          {[1, 2, 3, 4, 5, 6, 0].map((n) => (
            <button
              key={n}
              className={v.week.includes(n) ? "soft" : ""}
              onClick={() =>
                patch({
                  week: v.week.includes(n)
                    ? v.week.filter((k) => k !== n)
                    : [...v.week, n],
                })
              }
            >
              周{weekdays[n]}
            </button>
          ))}
        </div>
        <small>
          单日容量优先于默认设置，可在学习计划恢复默认。保存后点击重新规划查看变化。
        </small>
        <div className="row wrap">
          {(["motion", "pet", "notify"] as const).map((key, i) => (
            <label key={key} className="row">
              <input
                type="checkbox"
                checked={v[key]}
                onChange={async (e) => {
                  const val = e.target.checked;
                  if (
                    key === "notify" &&
                    val &&
                    (!("Notification" in window) ||
                      (await Notification.requestPermission()) !== "granted")
                  ) {
                    toast("系统通知不可用，保留页面内提醒");
                    return;
                  }
                  patch({ [key]: val });
                }}
              />
              {["动画", "学习伙伴", "系统通知"][i]}
            </label>
          ))}
        </div>
        <button
          className="primary"
          onClick={() =>
            change((x) => {
              x.settings = {
                ...v,
                backup: s.backup,
                endpoint: x.settings.endpoint,
                model: x.settings.model,
                temperature: x.settings.temperature,
                dark: s.dark,
                game: s.game,
              };
            }).then((ok) => {
              if (ok) toast("设置已保存");
            })
          }
        >
          保存设置
        </button>
      </section>
      <ModelSettings />
      <section className="card stack" id="plan-files">
        <h2>数据与备份</h2>
        <p>
          {desktop
            ? "桌面版使用本机 SQLite，与网页版分开保存。可通过完整 JSON 备份在两端迁移。"
            : "IndexedDB 仅保存在当前设备、浏览器和网址下。跨设备请导出再恢复，清理网站数据可能丢失记录。"}
          本地快照不能代替独立文件备份。
        </p>
        {Date.now() - s.backup > 604800000 && <b>建议现在导出一份独立备份。</b>}
        <div className="row wrap">
          <button
            onClick={() => {
              json("SkillTree-" + today(), d);
              change((x) => {
                x.settings.backup = Date.now();
              });
            }}
          >
            完整 JSON 备份
          </button>
          <label className="button">
            完整恢复
            <input
              hidden
              type="file"
              accept=".json"
              onChange={(e) => {
                read(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button onClick={() => change(() => {}, "手动快照")}>创建快照</button>
        </div>
        <PlanFiles />
        <Transfer />
        <details>
          <summary>历史版本与撤销 · {history.length}</summary>
          {history.map((i) => (
            <div className="row wrap line" key={i.id}>
              {new Date(i.created).toLocaleString()} {i.label}
              <button onClick={() => restore(i.data)}>恢复计划</button>
              <button onClick={() => restore(i.data, true)}>完整恢复</button>
            </div>
          ))}
        </details>
        <details>
          <summary>回收站</summary>
          {d.items
            .filter((i) => i.deleted)
            .map((i) => (
              <button
                key={i.id}
                className="line"
                onClick={() =>
                  change((d) => {
                    const t = find(d, i.id)!;
                    t.deleted = false;
                    t.deps = t.deps.filter((id) => !find(d, id)?.deleted);
                    if (t.kind === "路线")
                      d.items
                        .filter((j) => j.route === i.id && j.kind === "节点")
                        .forEach((j) => (j.deleted = false));
                  })
                }
              >
                {i.title} · 还原
              </button>
            ))}
        </details>
      </section>
    </div>
  );
}
