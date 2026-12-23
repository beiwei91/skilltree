import { useState } from "react";
import { GitFork } from "lucide-react";
import { active, find, type Item } from "../models";
import { operation, reshape, reshapeSummary } from "../services/reshape";
import { useApp, get, set, change, toast, put } from "../stores";

export function Reshape({ node, dirty }: { node: Item; dirty: boolean }) {
  const { d, rev } = useApp();
  const [split, choose] = useState(true),
    [names, type] = useState(node.title + "\n"),
    [other, pick] = useState(""),
    [title, rename] = useState(node.title);
  const [preview, show] = useState<{ rev: number; rows: Item[] }>();
  const options = active(d, "节点").filter(
    (i) => i.route === node.route && i.id !== node.id,
  );
  function inspect() {
    const target = find(d, other);
    const parsed = operation.safeParse({
      id: node.id,
      version: node.version,
      ...(split
        ? {
            action: "split",
            titles: names
              .split("\n")
              .map((s) => s.trim())
              .filter(Boolean),
          }
        : {
            action: "merge",
            title,
            other: { id: other, version: target?.version },
          }),
    });
    if (!parsed.success)
      return toast(
        split
          ? "每行填写一个名称，共 2 至 12 行，每行最多 240 字。"
          : "请选择节点并填写合并名称。",
      );
    try {
      show({ rev, rows: reshape(d, node.route, parsed.data) });
    } catch (e) {
      toast(e);
    }
  }
  async function apply() {
    if (!preview || dirty) return;
    if (
      await change((x) => {
        if (get().rev !== preview.rev) throw Error("数据已更新，请重新预览。");
        for (const row of preview.rows) put(x, row);
      }, "节点调整前")
    ) {
      set({ edit: undefined });
      toast("已调整，可在设置的历史版本中撤销。");
    }
  }
  return (
    <details className="edit-options">
      <summary>
        <GitFork /> 拆分或合并节点
      </summary>
      {dirty ? (
        <p>请先保存其他修改，再打开节点调整结构。</p>
      ) : (
        <div className="stack">
          <div className="row wrap">
            <button
              type="button"
              className={split ? "primary" : ""}
              onClick={() => {
                choose(true);
                show(undefined);
              }}
            >
              拆分节点
            </button>
            <button
              type="button"
              className={!split ? "primary" : ""}
              onClick={() => {
                choose(false);
                show(undefined);
              }}
            >
              合并节点
            </button>
          </div>
          {split ? (
            <label>
              每行一个技能，按学习顺序排列
              <textarea
                rows={4}
                value={names}
                onChange={(e) => {
                  type(e.target.value);
                  show(undefined);
                }}
              />
            </label>
          ) : (
            <>
              <label>
                同一路线的另一个节点
                <select
                  aria-label="合并对象"
                  value={other}
                  onChange={(e) => {
                    pick(e.target.value);
                    show(undefined);
                  }}
                >
                  <option value="">请选择</option>
                  {options.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                合并后的名称
                <input
                  maxLength={240}
                  value={title}
                  onChange={(e) => {
                    rename(e.target.value);
                    show(undefined);
                  }}
                />
              </label>
            </>
          )}
          <button type="button" onClick={inspect}>
            预览节点调整
          </button>
          {preview && (
            <div className="stack edit-tip">
              <b>以下变化尚未保存</b>
              <p>{reshapeSummary(preview.rows)}</p>
              {preview.rows.map((i) => (
                <div key={i.id}>
                  {i.deleted
                    ? "移入回收站"
                    : i.kind === "任务"
                      ? "关联练习"
                      : find(d, i.id)
                        ? "更新技能"
                        : "新增技能"}{" "}
                  · {i.title} · {i.minutes} 分钟
                  {!i.deleted && i.kind === "节点" && (
                    <small>
                      {" "}
                      {i.status} · {i.progress}% · 前置{" "}
                      {i.deps
                        .map(
                          (id) =>
                            (
                              preview.rows.find((r) => r.id === id) ??
                              find(d, id)
                            )?.title,
                        )
                        .join("、") || "无"}
                    </small>
                  )}
                </div>
              ))}
              <small>保留任务日期和时长。确认前自动保存历史版本。</small>
              <button
                type="button"
                className="primary"
                disabled={preview.rev !== rev}
                onClick={apply}
              >
                {rev !== preview.rev
                  ? "数据已变化，请重新预览"
                  : "确认调整节点"}
              </button>
            </div>
          )}
        </div>
      )}
    </details>
  );
}
