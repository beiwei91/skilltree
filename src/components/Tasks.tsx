import {
  Check,
  Clock3,
  Play,
  CalendarArrowUp,
  MoreHorizontal,
  ChevronDown,
} from "lucide-react";
import { android } from "../services/files";
import { haptic } from "../services/device";
import { useState, useRef } from "react";
import { StudyGuide } from "./StudyGuide";
import { skillTaskType, dueLabel, studyRequirements } from "../services/study";
import { type Item, find, today } from "../models";
import { save, set, start, toggle, useApp, toast } from "../stores";
import { minutes, shift, dailyLoad } from "../services/scheduler";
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
  const menu = useRef<HTMLDialogElement>(null);
  const [expanded, expand] = useState(false);
  const { reason, node } = studyRequirements(d, i);
  const now = today(d.settings.zone);
  const logged =
    i.parts.length > 1
      ? d.items
          .filter(
            (r) =>
              !r.deleted &&
              r.kind === "记录" &&
              r.task === i.id &&
              r.date === date,
          )
          .reduce((a, b) => a + b.minutes, 0)
      : 0;
  function defer() {
    let next = shift(
      [date, today(d.settings.zone), i.parts.at(-1)?.date || ""].sort().at(-1)!,
      1,
    );
    for (let n = 0; n < 366; n++, next = shift(next, 1)) {
      if (
        !i.deps.some((id) => (find(d, id)?.date || "") > next) &&
        dailyLoad(d, next).left >= i.minutes
      ) {
        const target = next;
        if (
          !confirm(
            "将「" +
              i.title +
              "」移至 " +
              target +
              "？" +
              (i.parts.length > 1
                ? "原分天安排将合并为一天，已记时长保留。建议优先使用重新规划。"
                : "") +
              (i.due && target > i.due ? "已超过截止日 " + i.due : ""),
          )
        )
          return;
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
      {android && (
        <dialog className="action-sheet" ref={menu} aria-label="任务操作">
          <div
            className="stack"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest("button"))
                menu.current?.close();
            }}
          >
            <h2>{i.title}</h2>
            {!i.done && (
              <button className="primary" onClick={() => start(i)}>
                {d.timer ? "返回专注" : "开始专注"}
              </button>
            )}
            <button onClick={() => toggle(i)}>
              {i.done ? "撤销完成" : "完成任务"}
            </button>
            <button onClick={() => set({ edit: i })}>编辑任务</button>
            {!i.done && !i.fixed && (
              <button onClick={defer}>顺延到下一个可用日</button>
            )}
            <button>取消</button>
          </div>
        </dialog>
      )}
      <div
        className="row task-main"
        onContextMenu={(e) => {
          if (android) {
            e.preventDefault();
            haptic();
            menu.current?.showModal();
          }
        }}
      >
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
              {i.parts.length > 1 && "本段已记 " + logged + " / "}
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
            {!android && !i.fixed && (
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
          title={android ? "任务操作" : "编辑任务"}
          onClick={() =>
            android ? menu.current?.showModal() : set({ edit: i })
          }
        >
          <MoreHorizontal />
        </button>
      </div>
      {expanded && <StudyGuide task={i} />}
    </div>
  );
}
