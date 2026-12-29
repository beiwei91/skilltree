import { useState, useEffect, useRef } from "react";
import {
  Copy,
  Trash2,
  X,
  Play,
  Plus,
  Save,
  Download,
  CalendarDays,
  BookOpen,
  Network,
  SlidersHorizontal,
} from "lucide-react";
import Markdown from "react-markdown";
import highlight from "rehype-highlight";
import "highlight.js/styles/github-dark.css";
import {
  today,
  active,
  canPlan,
  actual,
  find,
  item,
  downstream,
  statuses,
  state,
  type Item,
  type Kind,
} from "../models";
import { useApp, save, change, start, set, add, get, put } from "../stores";
import { Reshape } from "./Reshape";
import { CheckBox } from "./Tasks";
import { shift } from "../services/scheduler";
import { android, download } from "../services/files";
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
  const planning = task || node || route;
  const candidates =
    node || task || (route && v.goalId)
      ? active(d, k).filter(
          (i) =>
            i.id !== v.id &&
            (!route || i.goalId === v.goalId) &&
            (!node || i.route === v.route),
        )
      : [];
  const ref = useRef(initial.version);
  function patch(p: Partial<Item>) {
    update((old) => ({ ...old, ...p }));
    m("");
  }
  function field(
    key: keyof Item,
    label: string,
    type = "text",
    placeholder?: string,
  ) {
    return (
      <label key={key}>
        {label}
        {type === "area" ? (
          <textarea
            placeholder={placeholder}
            rows={key === "details" && !node ? 7 : 3}
            value={String(v[key] ?? "")}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
        ) : (
          <input
            aria-label={label}
            placeholder={placeholder}
            min={
              key === "minutes"
                ? task || record
                  ? 1
                  : 0
                : key === "progress"
                  ? 0
                  : undefined
            }
            max={key === "progress" ? 100 : undefined}
            required={key === "title" || key === "date"}
            type={type}
            value={String(v[key] ?? "")}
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
          disabled={key === "roll" && v.fixed}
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
          aria-label={label}
          required={node && key === "route"}
          value={String(v[key] ?? "")}
          onChange={(e) => {
            const value = e.target.value;
            patch({
              [key]: key === "priority" ? Number(value) : value,
              ...(key === "goalId" ? { deps: [] } : {}),
              ...(key === "route"
                ? { ...(node ? { deps: [] } : {}), node: "" }
                : {}),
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
          {["goalId", "node", "project", "task", "route"].includes(key) && (
            <option value="">{node ? "请选择学习路线" : "未关联"}</option>
          )}
          {options.map((i) =>
            typeof i === "string" ? (
              <option key={i} value={i}>
                {key === "priority" ? ["低", "中", "高"][Number(i) - 1] : i}
              </option>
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
    if (
      route &&
      existing &&
      (existing.goalId || "") !== (v.goalId || "") &&
      (existing.deps.length ||
        active(d, "路线").some((r) => r.deps.includes(v.id)))
    ) {
      if (
        !confirm(
          "更换目标会解除原有的路线前置关系。技能、任务和记录保留。确认继续？",
        )
      )
        return false;
      return change((x) => {
        if (get().d !== d || existing.version !== ref.current)
          throw Error("数据已变化，请重新打开。");
        for (const r of active(x, "路线"))
          r.deps = r.deps.filter((id) => id !== v.id);
        put(x, {
          ...v,
          deps: v.deps.filter((id) => find(x, id)?.goalId === v.goalId),
        });
      }, "路线调整前");
    }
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
    if (android && !note && v !== initial && !confirm("放弃这次未保存的修改？"))
      return;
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
            disabled={kind === "任务" && !canPlan(d, v)}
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
      <aside
        className={"drawer " + (note ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
      >
        <div className="row between editor-head">
          <h2 id="editor-title">
            {task ? (
              <CalendarDays />
            ) : node ? (
              <Network />
            ) : route ? (
              <BookOpen />
            ) : null}
            {existing ? "编辑" : "新建"}
            {k}
          </h2>
          <button title="关闭" onClick={close}>
            <X />
          </button>
        </div>
        <div className="editor-body">
          <form
            id="item-editor"
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await persist()) set({ edit: undefined });
            }}
          >
            {planning && !existing && (
              <small className="edit-tip">
                {node
                  ? "先给技能起个名字，确认所属路线。前置节点和学习内容可以稍后补充。"
                  : task
                    ? "填写任务名称，确认日期和时长即可保存。独立练习可以不选路线。"
                    : "填写路线名称即可保存。之后可以在技能树中添加节点。"}
              </small>
            )}
            {field(
              "title",
              record ? "学习总结" : "名称",
              "text",
              task
                ? "例如：完成一次拍摄练习"
                : node
                  ? "例如：掌握快门速度"
                  : route
                    ? "例如：摄影入门"
                    : undefined,
            )}
            {planning && (
              <>
                <div className="duo">
                  {route && select("goalId", "所属目标", active(d, "目标"))}
                  {node && select("route", "学习路线", active(d, "路线"))}
                  {task && field("date", "日期", "date")}
                  {(task || node) && field("minutes", "预计分钟", "number")}
                  {route && field("start", "开始日期", "date")}
                  {route && field("due", "截止日期", "date")}
                </div>
                {task && initial.parts.length > 1 && (
                  <small>
                    这项任务已有时间安排。修改日期或时长后，将改为在所选日期完成整项任务。
                  </small>
                )}
                {task && (
                  <div className="duo">
                    {select(
                      "route",
                      "学习路线",
                      active(d, "路线").filter(
                        (r) => canPlan(d, r) || existing?.route === r.id,
                      ),
                    )}
                    {select(
                      "node",
                      "技能节点",
                      active(d, "节点").filter(
                        (i) =>
                          (!v.route || i.route === v.route) &&
                          (canPlan(d, i) || existing?.node === i.id),
                      ),
                    )}
                  </div>
                )}
                {node &&
                  existing &&
                  v.route !== initial.route &&
                  initial.deps.length > 0 && (
                    <small>更换路线会移除原来的前置节点，请重新选择。</small>
                  )}
                <section className="edit-group">
                  <h3>
                    <BookOpen />
                    学习内容
                  </h3>
                  {field(
                    "goal",
                    "学习目标",
                    "text",
                    task
                      ? "希望通过这次练习学会什么？"
                      : "学完后，你希望能独立完成什么？",
                  )}
                  {task
                    ? field(
                        "description",
                        "实践步骤与完成标准",
                        "area",
                        v.node
                          ? "留空时，学习指引会显示关联技能的详细内容"
                          : "写下练习步骤，以及怎样算完成",
                      )
                    : field(
                        "description",
                        "简介",
                        "area",
                        "简要说明要学的内容",
                      )}
                  {node &&
                    field(
                      "details",
                      "详细学习内容",
                      "area",
                      "在这里写练习步骤，关联任务可以直接使用",
                    )}
                  {node && !v.details.includes("掌握标准") && (
                    <button
                      type="button"
                      className="plain"
                      onClick={() =>
                        patch({
                          details:
                            v.details +
                            (v.details ? "\n\n" : "") +
                            "练习\n- \n\n掌握标准\n- \n\n参考资料\n- ",
                        })
                      }
                    >
                      追加练习与验收模板
                    </button>
                  )}
                </section>
              </>
            )}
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
            {!planning &&
              !note &&
              !record &&
              field("description", "简介", "area")}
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
            {project && field("goal", "学习目标")}
            {!planning && (
              <div className="duo">
                {!record && !milestone && field("category", "分类")}
                {!record &&
                  !milestone &&
                  field("tags", project ? "技术栈" : "标签")}
                {(note || resource || record) &&
                  select("node", "技能节点", active(d, "节点"))}
                {!project && select("project", "项目", active(d, "项目"))}
                {(record || note) && select("task", "任务", active(d, "任务"))}
                {record && field("minutes", "实际分钟", "number")}
                {milestone && field("weight", "进度权重", "number")}
                {record && field("date", "日期", "date")}
                {project && field("start", "开始日期", "date")}
                {(project || milestone) && field("due", "截止日期", "date")}
                {resource && field("progress", "进度 %", "number")}
                {milestone && field("reward", "解锁装饰名称")}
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
            )}
            {(project || resource) &&
              field(
                "url",
                project ? "GitHub 仓库地址" : "网址（可留空）",
                "url",
              )}
            {resource && v.url && existing?.url === v.url && (
              <a href={existing.url} target="_blank" rel="noreferrer">
                打开资料
              </a>
            )}
            {project && field("details", "版本记录", "area")}
            {existing && node && (
              <Reshape
                node={initial}
                dirty={JSON.stringify(initial) !== JSON.stringify(v)}
              />
            )}
            {(node || task || (route && !!v.goalId)) && (
              <details className="edit-options">
                <summary>
                  前置{k} · 已选 {v.deps.length} 项
                </summary>
                <p>
                  {route
                    ? "选中的子树全部学完后，才能解锁这条路线。"
                    : node
                      ? "选中的技能都掌握后，才会解锁这个节点。"
                      : "先完成选中的任务，才能勾选当前任务。"}
                </p>
                {!candidates.length && (
                  <small>暂无其他{k}可选，可直接保存。</small>
                )}
                <div className="choices">
                  {candidates.map((i) => (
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
            {planning && (
              <section className="edit-group">
                <h3>
                  <CalendarDays />
                  {node ? "进度与时间" : "时间安排"}
                </h3>
                {node && (
                  <div className="duo">
                    {select(
                      "status",
                      "学习状态",
                      statuses.filter((s) => s !== "锁定"),
                    )}
                    {field("progress", "掌握程度 %", "number")}
                  </div>
                )}
                <div className="duo">
                  {node && field("start", "开始日期", "date")}
                  {!route && field("due", "截止日期", "date")}
                  {select("priority", "优先级", ["1", "2", "3"])}
                  {route && check("paused", "暂停路线")}
                </div>
                {node && v.status !== "已掌握" && v.status !== "已暂停" && (
                  <button
                    type="button"
                    disabled={v.status === "待复习"}
                    onClick={() => patch({ status: "待复习" })}
                  >
                    已学，待复习
                  </button>
                )}
                {node && check("skip", "跳过前置条件，提前解锁")}
                {task && (
                  <div className="edit-flags">
                    {check("done", "已完成")}
                    {check("fixed", "固定日期")}
                    {check("split", "允许分几天完成")}
                    {check("roll", "重新规划时允许调整日期")}
                    {v.fixed && (
                      <small>已固定日期，重新规划时不会移动这项任务。</small>
                    )}
                  </div>
                )}
              </section>
            )}
            {planning && (
              <details className="edit-options">
                <summary>
                  <SlidersHorizontal /> 更多设置 · 分类、标签
                  {!route && "与关联项目"}
                </summary>
                <div className="duo">
                  {field("category", "分类")}
                  {field("tags", "标签")}
                  {!route && select("project", "项目", active(d, "项目"))}
                  {task &&
                    select(
                      "task",
                      "父任务",
                      active(d, "任务").filter((i) => i.id !== v.id && !i.task),
                    )}
                  {task && field("weight", "进度权重", "number")}
                  {task && (
                    <small>
                      权重越大，完成这项任务后，项目进度增加得越多。
                    </small>
                  )}
                  {node && field("stage", "学习阶段")}
                  {node && field("difficulty", "难度")}
                  {node && field("icon", "自定义图标（字符）")}
                  {node && field("reward", "解锁装饰名称")}
                </div>
              </details>
            )}
            {(resource || milestone) && (
              <div className="row wrap">
                {resource && check("favorite", "收藏")}
                {resource && check("archive", "归档")}
                {check("done", "已完成")}
              </div>
            )}
            {existing && (task || node || project) && (
              <small>
                {node && state(d, v) + " · "}实际 {actual(d, v)} 分钟{" "}
                {v.finished && " · 完成于 " + v.finished}
              </small>
            )}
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
                    disabled={!canPlan(d, existing) || v !== initial}
                    title="先保存节点，再预览复习任务"
                    onClick={() =>
                      add("任务", {
                        title: ("复习 · " + existing.title).slice(0, 240),
                        node: v.id,
                        route: v.route,
                        category: v.category,
                        date: shift(today(d.settings.zone), 7),
                        minutes: 15,
                        type: "技能复习",
                      })
                    }
                  >
                    安排复习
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
        </div>
        <div className="row wrap editor-actions">
          <button type="button" onClick={close}>
            {note ? "关闭笔记" : "取消"}
          </button>
          <button className="primary" form="item-editor" type="submit">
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
      </aside>
    </div>
  );
}
function pickNew() {
  const { id, created, updated, version } = item("节点", "");
  return { id, created, updated, version };
}
