import { BookOpen, Check, NotebookPen, Paperclip, Plus } from "lucide-react";
import type { Item } from "../models";
import { studyGuide } from "../services/study";
import { add, set, toggle, useApp } from "../stores";

export function StudyGuide({ task }: { task: Item }) {
  const data = useApp((s) => s.d);
  const guide = studyGuide(data, task);
  const { node, waiting, children, resources, notes, recent } = guide;
  const open = (i: Item) => set({ edit: i });
  const links = {
    task: task.id,
    node: node?.id ?? "",
    project: task.project || node?.project || "",
    category: task.category,
  };
  return (
    <div className="study-guide">
      <div className="row between wrap">
        <b className="row">
          <BookOpen />
          学习指引
        </b>
        <small>
          已记录 {guide.studied} 分钟 · 预计共 {task.minutes} 分钟
        </small>
      </div>
      {node && (
        <button className="plain guide-link" onClick={() => open(node)}>
          关联技能 · {node.title}
        </button>
      )}
      {guide.reason && (
        <div className="row wrap guide-deps">
          <b>{guide.reason}</b>
          {waiting.map((i) => (
            <button key={i.id} onClick={() => open(i)}>
              {i.title}
            </button>
          ))}
        </div>
      )}
      {guide.goal && (
        <div>
          <b>学习目标</b>
          <p>{guide.goal}</p>
        </div>
      )}
      {guide.instructions && guide.instructions !== guide.goal && (
        <div>
          <b>实践步骤与完成标准</b>
          <p>{guide.instructions}</p>
        </div>
      )}
      {!guide.goal && !guide.instructions && (
        <button className="plain guide-link" onClick={() => open(task)}>
          <Plus />
          补充目标和实践步骤
        </button>
      )}
      {children.length > 0 && (
        <div>
          <b>
            子任务 · {children.filter((i) => i.done).length}/{children.length}
          </b>
          {children.map((child) => (
            <div className="row" key={child.id}>
              <button
                className={"check " + (child.done ? "checked" : "")}
                aria-label={
                  (child.done ? "撤销完成" : "完成") + "子任务 " + child.title
                }
                onClick={() => toggle(child)}
              >
                {child.done && <Check />}
              </button>
              <button className="plain guide-link" onClick={() => open(child)}>
                {child.title}
              </button>
            </div>
          ))}
        </div>
      )}
      {recent && (
        <div>
          <b>
            上次学习 · {recent.date} · {recent.minutes} 分钟
          </b>
          <p>{recent.title}</p>
        </div>
      )}
      {(notes.length > 0 || resources.length > 0) && (
        <details>
          <summary>
            关联笔记 {notes.length} · 学习资料 {resources.length}
          </summary>
          {[...notes, ...resources].map((i) => (
            <button key={i.id} className="line" onClick={() => open(i)}>
              <span>{i.title}</span>
              {i.kind === "笔记" ? <NotebookPen /> : <Paperclip />}
            </button>
          ))}
        </details>
      )}
      <div className="row wrap">
        <button onClick={() => add("笔记", links)}>
          <NotebookPen />
          记笔记
        </button>
        <button onClick={() => add("资料", links)}>
          <Paperclip />
          添加资料
        </button>
      </div>
    </div>
  );
}
