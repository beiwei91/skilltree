import { useState, useEffect, useRef } from "react";
import { Copy, Trash2, X, Play, Plus, Save, Download } from "lucide-react";
import Markdown from "react-markdown";
import highlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";
import {
  active,
  actual,
  find,
  item,
  downstream,
  statuses,
  state,
  type Item,
  type Kind,
} from "../models";
import { useApp, save, change, start, set, add, get } from "../stores";
import { CheckBox } from "./Tasks";
import { download } from "../services/files";
export function Editor({ initial }: { initial: Item }) {
  const d = useApp((s) => s.d),
    [v, update] = useState(initial),
    [msg, m] = useState("");
  const k = v.kind,
    existing = find(d, v.id),
    note = k === "笔记",
    node = k === "节点",
    task = k === "任务",
    project = k === "项目",
    record = k === "记录",
    resource = k === "资料",
    route = k === "路线",
    milestone = k === "里程碑";
  const ref = useRef(initial.version);
  function patch(p: Partial<Item>) {
    update((old) => ({ ...old, ...p }));
    m("");
  }
  function field(key: keyof Item, label: string, type = "text") {
    return (
      <label key={key}>
        {label}
        {type === "area" ? (
          <textarea
            rows={key === "details" ? 7 : 3}
            value={String(v[key])}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
        ) : (
          <input
            aria-label={label}
            required={key === "title" || key === "date"}
            type={type}
            value={String(v[key])}
            list={key === "category" ? "categories" : undefined}
            onChange={(e) =>
              patch({
                [key]:
                  type === "number"
                    ? e.target.valueAsNumber || 0
                    : e.target.value,
                ...(key === "minutes" || key === "date" ? { parts: [] } : {}),
              })
            }
          />
        )}
      </label>
    );
  }
  function check(key: keyof Item, label: string) {
    return (
      <label className="row">
        <input
          type="checkbox"
          checked={!!v[key]}
          onChange={(e) => patch({ [key]: e.target.checked })}
        />
        {label}
      </label>
    );
  }
  function select(key: keyof Item, label: string, options: (string | Item)[]) {
    return (
      <label>
        {label}
        <select
          required={node && key === "route"}
          value={String(v[key])}
          onChange={(e) => {
            const value = e.target.value;
            patch({
              [key]: key === "priority" ? Number(value) : value,
              ...(key === "route" ? { deps: [], node: "" } : {}),
              ...(key === "node" && value
                ? { route: find(d, value)?.route }
                : {}),
              ...(key === "task" && !task && value
                ? {
                    node: find(d, value)?.node,
                    project: find(d, value)?.project,
                  }
                : {}),
            });
          }}
        >
          {["node", "project", "task", "route"].includes(key) && (
            <option value="">未关联</option>
          )}
          {options.map((i) =>
            typeof i === "string" ? (
              <option key={i}>{i}</option>
            ) : (
              <option key={i.id} value={i.id}>
                {i.title}
              </option>
            ),
          )}
        </select>
      </label>
    );
  }
  async function persist() {
    const ok = await save({ ...v, version: ref.current });
    if (ok) {
      ref.current = find(get().d, v.id)!.version;
      m("已保存");
    }
    return ok;
  }
  useEffect(() => {
    if (!note || !v.title.trim() || v === initial) return;
    const id = setTimeout(persist, 550);
    return () => clearTimeout(id);
  }, [v]);
  const close = async () => {
    if (note && v !== initial && !v.title.trim() && v.details) {
      m("请先填写名称");
      return;
    }
    if (note && v !== initial && v.title.trim() && !(await persist())) return;
    set({ edit: undefined });
  };
  function remove() {
    const affected = route
      ? active(d, "节点").filter((i) => i.route === v.id)
      : downstream(d.items, v.id);
    if (
      !confirm(
        "将「" +
          v.title +
          "」移入回收站？保留学习记录。受影响的下游节点或任务：" +
          (affected.map((i) => i.title).join("、") || "无") +
          (route ? "。此路线的节点将一同移入回收站。" : ""),
      )
    )
      return;
    change((d) => {
      const ids = new Set([
        v.id,
        ...(route
          ? active(d, "节点")
              .filter((i) => i.route === v.id)
              .map((i) => i.id)
          : []),
      ]);
      for (const i of d.items) {
        if (ids.has(i.id)) i.deleted = true;
        else i.deps = i.deps.filter((id) => !ids.has(id));
      }
    }, "删除前").then((ok) => {
      if (ok) set({ edit: undefined });
    });
  }
  const key = node ? "node" : project ? "project" : "task";
  function linked(kind: Kind) {
    return (
      <div key={kind}>
        <div className="row between">
          <b>关联{kind}</b>
          <button
            type="button"
            onClick={() =>
              add(kind, {
                [key]: v.id,
                route: v.route,
                project: project ? v.id : v.project,
                node: node ? v.id : v.node,
                category: v.category,
              })
            }
          >
            <Plus />
            添加
          </button>
        </div>
        {active(d, kind)
          .filter((i) => i[key] === v.id)
          .map((i) => (
            <div key={i.id} className="row">
              {kind === "任务" && <CheckBox i={i} />}
              <button
                type="button"
                className="line"
                onClick={() => set({ edit: i })}
              >
                {i.title}
              </button>
            </div>
          ))}
      </div>
    );
  }
  return (
    <div
      className="shade"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <aside className={"drawer " + (note ? "wide" : "")} role="dialog">
        <div className="row between">
          <h2>
            {existing ? "编辑" : "新建"}
            {k}
          </h2>
          <button title="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await persist()) set({ edit: undefined });
          }}
        >
          {field("title", record ? "学习总结" : "名称")}
          <datalist id="categories">
            {[
              ...new Set([
                ...d.settings.categories.split(/[,，]/),
                ...d.items.map((i) => i.category),
              ]),
            ].map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
          {!note &&
            !record &&
            field("description", task ? "实践步骤与完成标准" : "简介", "area")}
          {note && (
            <div className="duo">
              <textarea
                placeholder="输入 Markdown…"
                rows={16}
                value={v.details}
                onChange={(e) => patch({ details: e.target.value })}
              />
              <article>
                <Markdown
                  skipHtml
                  rehypePlugins={[highlight]}
                  disallowedElements={["img"]}
                >
                  {v.details}
                </Markdown>
              </article>
            </div>
          )}
          {(node || project || task || route) && field("goal", "学习目标")}
          <div className="duo">
            {!record && !milestone && field("category", "分类")}
            {!record &&
              !milestone &&
              field("tags", project ? "技术栈" : "标签")}
            {(node || task) && select("route", "学习路线", active(d, "路线"))}
            {node && field("stage", "学习阶段")}
            {node && field("difficulty", "难度")}
            {node && field("icon", "自定义图标（字符）")}
            {(task || node || route) &&
              select("priority", "优先级（3 最高）", ["1", "2", "3"])}
            {(task || note || resource || record) &&
              select(
                "node",
                "技能节点",
                active(d, "节点").filter(
                  (i) => !task || !v.route || i.route === v.route,
                ),
              )}
            {!project && !route && select("project", "项目", active(d, "项目"))}
            {(task || record || note) &&
              select(
                "task",
                task ? "父任务" : "任务",
                active(d, "任务").filter(
                  (i) => i.id !== v.id && (!task || !i.task),
                ),
              )}
            {(task || record || node) &&
              field("minutes", record ? "实际分钟" : "预计分钟", "number")}
            {(task || milestone) &&
              field(
                "weight",
                "进度权重（数字越大，对项目进度的影响越大）",
                "number",
              )}
            {(task || record) && field("date", "日期", "date")}
            {(node || route || project) && field("start", "开始日期", "date")}
            {(node || task || project || milestone || route) &&
              field("due", "截止日期", "date")}
            {node &&
              select(
                "status",
                "学习状态（掌握所有前置技能后解锁）",
                statuses.filter((s) => s !== "锁定"),
              )}
            {(node || resource) &&
              field("progress", node ? "掌握程度 %" : "进度 %", "number")}
            {(node || milestone) && field("reward", "解锁装饰名称")}
            {resource &&
              select("type", "类型", [
                "网页",
                "GitHub",
                "在线课程",
                "视频",
                "技术文档",
                "书籍",
                "本地文件",
              ])}
            {resource && field("rating", "评价")}
          </div>
          {(project || resource) &&
            field("url", project ? "GitHub 仓库地址" : "网址（可留空）", "url")}
          {resource && v.url && existing?.url === v.url && (
            <a href={existing.url} target="_blank" rel="noreferrer">
              打开资料
            </a>
          )}
          {(project || node) &&
            field("details", project ? "版本记录" : "详细学习内容", "area")}
          {(node || task) && (
            <details>
              <summary>
                前置{k} · {v.deps.length} 项
              </summary>
              <div className="choices">
                {active(d, k)
                  .filter(
                    (i) => i.id !== v.id && (!node || i.route === v.route),
                  )
                  .map((i) => (
                    <label key={i.id} className="row">
                      <input
                        type="checkbox"
                        checked={v.deps.includes(i.id)}
                        onChange={(e) =>
                          patch({
                            deps: e.target.checked
                              ? [...v.deps, i.id]
                              : v.deps.filter((id) => id !== i.id),
                          })
                        }
                      />
                      {i.title}
                    </label>
                  ))}
              </div>
            </details>
          )}
          <div className="row wrap">
            {node && check("skip", "跳过前置知识")}
            {task && check("fixed", "固定日期")}
            {task && check("split", "允许分几天完成")}
            {task && check("roll", "重新规划时允许调整日期")}
            {route && check("paused", "暂停路线")}
            {resource && check("favorite", "收藏")}
            {resource && check("archive", "归档")}
            {(task || milestone || resource) && check("done", "已完成")}
          </div>
          {(task || node || project) && (
            <small>
              {node && state(d, v) + " · "}实际 {actual(d, v)} 分钟{" "}
              {v.finished && " · 完成于 " + v.finished}
            </small>
          )}
          <div className="row wrap">
            <button className="primary" type="submit">
              <Save />
              保存
            </button>
            {note && (
              <button
                type="button"
                onClick={() => download(v.title + ".md", v.details)}
              >
                <Download />
                导出
              </button>
            )}
            <small>{msg}</small>
          </div>
        </form>
        {existing && (
          <>
            <div className="row wrap">
              {(node || task || project) && (
                <button onClick={() => start(existing)}>
                  <Play />
                  专注
                </button>
              )}
              {node && (
                <button
                  onClick={() =>
                    set({
                      edit: item("节点", v.title + " 副本", {
                        ...v,
                        ...pickNew(),
                        title: v.title + " 副本",
                        status: "可以学习",
                        progress: 0,
                        finished: "",
                        start: "",
                        x: null,
                        y: null,
                      }),
                    })
                  }
                >
                  <Copy />
                  复制
                </button>
              )}
              <button className="danger" onClick={remove}>
                <Trash2 />
                删除
              </button>
            </div>
            {(node || project || task) && (
              <div className="stack">
                {project && linked("里程碑")}
                {(!task || !v.task) && linked("任务")}
                {linked("笔记")}
                {linked("资料")}
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
function pickNew() {
  const { id, created, updated, version } = item("节点", "");
  return { id, created, updated, version };
}
