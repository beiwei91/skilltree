import { useState, useRef } from "react";
import { today } from "../models";
import { dailyLoad } from "../services/scheduler";
import { skillTask, todayOptions } from "../services/today";
import { change, get, saveItem, toast, useApp } from "../stores";

export function TodayPreview({
  date,
  onAdded,
}: {
  date: string;
  onAdded: () => void;
}) {
  const { d, rev } = useApp();
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, show] = useState<{
    rev: number;
    date: string;
    options: ReturnType<typeof todayOptions>;
    left: number;
  }>();
  const [selected, select] = useState<string[]>([]);
  const [busy, wait] = useState(false);
  const choices = preview?.options.filter((i) => selected.includes(i.id)) ?? [];
  const sum = choices.reduce((n, i) => n + (i.minutes || 30), 0);
  function open() {
    const options = todayOptions(d, date);
    let left = dailyLoad(d, date).left;
    show({ rev, date, options, left });
    select(
      options
        .filter((i) => {
          if ((i.minutes || 30) > left) return false;
          left -= i.minutes || 30;
          return true;
        })
        .map((i) => i.id),
    );
    dialog.current?.showModal();
  }
  async function commit() {
    if (!preview) return;
    wait(true);
    const ok = await change((data) => {
      if (
        get().rev !== preview.rev ||
        today(data.settings.zone) !== preview.date ||
        sum > dailyLoad(data, date).left
      )
        throw Error("计划已变化，请重新预览");
      for (const i of choices)
        saveItem(data, i.kind === "任务" ? { ...i, date } : skillTask(i, date));
    }, "推荐安排前");
    wait(false);
    dialog.current?.close();
    if (ok) {
      onAdded();
      toast("已安排 " + choices.length + " 项 · " + sum + " 分钟");
    }
  }
  return (
    <>
      <button
        className="plain"
        disabled={!!d.timer}
        title={d.timer ? "请先结束本次专注" : "先预览再添加"}
        onClick={open}
      >
        推荐安排
      </button>
      <dialog ref={dialog} className="action-sheet" aria-label="推荐安排">
        {preview && (
          <div className="stack">
            <h2>今天还剩 {Math.max(0, preview.left)} 分钟</h2>
            <small>
              优先补未完成的任务，再按截止日和优先级选技能。未勾选的保持原样。
            </small>
            {preview.options.map((i) => (
              <label key={i.id} className="row">
                <input
                  type="checkbox"
                  checked={selected.includes(i.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...selected, i.id]
                        : selected.filter((id) => id !== i.id),
                    )
                  }
                />
                <span className="grow">
                  {i.title}
                  <small>
                    {i.kind === "任务"
                      ? "从 " + i.date + " 移入"
                      : "新增技能学习 · 完成后点亮"}
                    {i.due && " · 截止 " + i.due}
                  </small>
                </span>
                {i.minutes || 30} 分钟
              </label>
            ))}
            {!preview.options.length && (
              <p>没有适合剩余时间的任务。可在学习计划中预览分天安排。</p>
            )}
            {sum > preview.left && sum > 0 && (
              <small className="danger">超过剩余时间，请减少勾选。</small>
            )}
            <div className="row between">
              <button onClick={() => dialog.current?.close()}>取消</button>
              <button
                className="primary"
                disabled={
                  !sum ||
                  sum > preview.left ||
                  busy ||
                  rev !== preview.rev ||
                  date !== preview.date
                }
                onClick={commit}
              >
                确认安排 {sum} 分钟
              </button>
            </div>
            {(rev !== preview.rev || date !== preview.date) && (
              <small>计划已变化，请关闭后重新预览。</small>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
