import {
  Check,
  Clock3,
  Play,
  CalendarArrowUp,
  MoreHorizontal,
  ChevronDown,
} from "lucide-react";
import { useState } from "react";
import { StudyGuide } from "./StudyGuide";
import { skillTaskType, dueLabel, studyRequirements } from "../services/study";
import { type Item, find, today } from "../models";
import { save, set, start, toggle, useApp, toast } from "../stores";
import { minutes, shift, capacity, onDay } from "../services/scheduler";
export function CheckBox({ i }: { i: Item }) {
  return (
    <button
      className={"check " + (i.done ? "checked" : "")}
      title={i.done ? "撤销完成" : "完成"}
      onClick={() => toggle(i)}
    >
      {i.done && <Check />}
    </button>
  );
}
export function Task({
  i,
  date,
  suggested = false,
}: {
  i: Item;
  date: string;
  suggested?: boolean;
}) {
  const d = useApp((s) => s.d);
  const [expanded, expand] = useState(false);
  const { reason, node } = studyRequirements(d, i);
  const now = today(d.settings.zone);
  function defer() {
    let next = shift([date, today(d.settings.zone)].sort()[1], 1);
    for (let n = 0; n < 366; n++, next = shift(next, 1)) {
      if (
        !i.deps.some((id) => (find(d, id)?.date || "") > next) &&
        capacity(d, next) -
          onDay(d, next)
            .filter((t) => t.id !== i.id)
            .reduce((a, t) => a + minutes(t, next), 0) >=
          i.minutes
      ) {
        const target = next;
        save({ ...i, date: target, parts: [] }).then((ok) => {
          if (ok) toast("已移至 " + target);
        });
        return;
      }
    }
    toast("一年内暂无足够空闲时间");
  }
  return (
    <div className={"task " + (i.done ? "done" : "")}>
      <div className="row task-main">
        <CheckBox i={i} />
        <div className="grow">
          <button className="plain title" onClick={() => set({ edit: i })}>
            {i.title}
          </button>
          <div className="meta row wrap">
            <button
              className={
                "tag tone" +
                (d.settings.categories.split(/[,，]/).indexOf(i.category) % 5)
              }
              onClick={() => set({ edit: node || i })}
            >
              {i.category || "未分类"}
            </button>
            <small>
              <Clock3 />
              {minutes(i, date) || i.minutes} 分钟
            </small>
            {i.due && (
              <small
                className={
                  !i.done && (now > i.due || date > i.due) ? "danger" : ""
                }
              >
                {i.due} · {i.done ? "截止日" : dueLabel(i.due, now)}
              </small>
            )}
            {i.type === skillTaskType && node && (
              <small>
                {node.status === "已掌握"
                  ? "已点亮"
                  : !i.done && !reason
                    ? "完成后点亮"
                    : "未点亮"}
              </small>
            )}
            {i.fixed && <small>固定</small>}
            {suggested && <small className="suggested">下一项</small>}
            {!i.done && reason && <small>{reason}</small>}
            <button
              className="plain guide-toggle"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              {expanded ? "收起指引" : "学习指引"}
              <ChevronDown />
            </button>
          </div>
        </div>
        {!i.done && (
          <>
            <button
              className="circle"
              title="开始计时"
              onClick={() => start(i)}
            >
              <Play />
            </button>
            {!i.fixed && (
              <button
                className="plain defer"
                title="顺延到下一个可用日"
                onClick={defer}
              >
                <CalendarArrowUp />
              </button>
            )}
          </>
        )}
        <button
          className="plain"
          title="编辑任务"
          onClick={() => set({ edit: i })}
        >
          <MoreHorizontal />
        </button>
      </div>
      {expanded && <StudyGuide task={i} />}
    </div>
  );
}
