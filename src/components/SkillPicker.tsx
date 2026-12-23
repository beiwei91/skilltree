import { useState } from "react";
import { GitBranch } from "lucide-react";
import { find } from "../models";
import { availableSkills } from "../services/study";
import { planSkill, useApp } from "../stores";

export function SkillPicker({
  date,
  onAdded,
  goalId,
}: {
  date: string;
  goalId?: string;
  onAdded?: () => void;
}) {
  const d = useApp((s) => s.d);
  const [open, show] = useState(false);
  const [id, select] = useState("");
  const options = open
    ? availableSkills(d).filter(
        (n) => !goalId || find(d, n.route)?.goalId === goalId,
      )
    : [];
  const node = options.find((n) => n.id === id);
  return (
    <div className="stack">
      <button
        className="soft"
        aria-expanded={open}
        onClick={() => {
          select("");
          show(!open);
        }}
      >
        <GitBranch />
        {goalId ? "选择目标中的技能" : "从技能树选择"}
      </button>
      {open &&
        (options.length ? (
          <>
            <label>
              可学习节点（不需要先学其他技能，或前置技能已全部掌握）
              <select
                value={node?.id || ""}
                onChange={(e) => select(e.target.value)}
              >
                <option value="">请选择技能节点</option>
                {options.map((n) => (
                  <option key={n.id} value={n.id}>
                    {find(d, n.route)?.title || "未分类"} · {n.title}（
                    {n.minutes || 30} 分钟）
                  </option>
                ))}
              </select>
            </label>
            {node && (
              <small style={{ overflowWrap: "anywhere" }}>
                {node.title} · {node.goal || "完成后点亮对应节点"}
              </small>
            )}
            <button
              className="primary"
              disabled={!node}
              onClick={async () => {
                if (node && (await planSkill(node, date))) {
                  show(false);
                  onAdded?.();
                }
              }}
            >
              加入 {date} · 完成后点亮
            </button>
          </>
        ) : (
          <small>
            {d.settings.pause
              ? "请先恢复学习计划。"
              : "暂无可选技能。请先到「技能树」添加节点，或完成已安排的学习任务。暂停、锁定的路线和已经选过的待办不会出现在这里。"}
          </small>
        ))}
    </div>
  );
}
