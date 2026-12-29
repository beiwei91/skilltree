import {
  ReactFlow,
  Controls,
  Background,
  Handle,
  Position,
  useNodesState,
  ReactFlowProvider,
  useReactFlow,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import dagre from "@dagrejs/dagre";
import { RouteBadge, RouteToggle } from "../components/RouteMap";
import { Planner } from "./Assistant";
import {
  createContext,
  useContext,
  useRef,
  useState,
  useMemo,
  useEffect,
} from "react";
import {
  Plus,
  Lock,
  Check,
  GitBranch,
  Minus,
  Scan,
  Network,
  Pencil,
  BookOpen,
} from "lucide-react";
import {
  active,
  state,
  routeState,
  pendingRoutes,
  find,
  type Item,
  type Data,
} from "../models";
import { readySkill, completionBlock, studyPrompt } from "../services/study";
import { Sparkles, Copy } from "lucide-react";
import {
  completeSkill,
  toast,
  go,
  set,
  useApp,
  change,
  save,
  add,
} from "../stores";
const CopyFallback = createContext<(value: string) => void>(() => {});
function StudyActions({ node }: { node: Item }) {
  const d = useApp((s) => s.d);
  const manual = useContext(CopyFallback);
  const reason = completionBlock(d, node);
  async function copy() {
    const prompt = studyPrompt(d, node);
    try {
      await navigator.clipboard.writeText(prompt);
      toast("学习提示词已复制，粘贴给 AI 即可获取讲解和学习计划");
    } catch {
      manual(prompt);
    }
  }
  async function finish() {
    const ok = await change((next) => completeSkill(next, node), "完成节点前");
    if (ok)
      toast(
        active(d, "任务").some((t) => t.node === node.id && !t.done)
          ? "节点已点亮，关联任务仍需单独完成"
          : "已点亮「" + node.title + "」",
      );
  }
  return (
    <div
      className="study-actions nodrag nopan"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        aria-label={"完成节点 " + node.title}
        title={reason || "标记为已掌握，仅完成此节点"}
        disabled={!!reason}
        onClick={finish}
      >
        <Check />
        {node.status === "已掌握" ? "已掌握" : "完成"}
      </button>
      <button
        type="button"
        aria-label={"复制学习提示词 " + node.title}
        title="复制节点内容、前置要求和时间预算，粘贴给 AI 获取讲解与计划"
        onClick={copy}
      >
        <Copy />
        复制学习提示词
      </button>
    </div>
  );
}
function ManualCopy({ value, close }: { value: string; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector("textarea")?.select();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="tree-planner"
      aria-label="手动复制学习提示词"
      onCancel={close}
    >
      <h2>请手动复制学习提示词</h2>
      <p>无法自动复制，请按 Ctrl+C 或长按选中文字复制，再粘贴给 AI。</p>
      <textarea
        readOnly
        aria-label="学习提示词"
        rows={12}
        value={value}
        onFocus={(e) => e.target.select()}
      />
      <button onClick={close}>关闭</button>
    </dialog>
  );
}
const NodeEditContext = createContext<(node: Item) => void>(() => {});
function NodeAI({ node }: { node: Item }) {
  const open = useContext(NodeEditContext);
  return (
    <button
      type="button"
      className="node-ai nodrag nopan"
      aria-label={"AI 修改节点 " + node.title}
      title="AI 修改此节点"
      onClick={(e) => {
        e.stopPropagation();
        open(node);
      }}
    >
      <Sparkles />
    </button>
  );
}
function TreePlanner({ target, close }: { target: Item; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const node = target.kind === "节点";
  const notice = useApp((s) => s.notice);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="tree-planner"
      aria-labelledby="ai-scope"
      onCancel={close}
    >
      <div className="row between planner-head">
        <h2 id="ai-scope">
          <Sparkles />
          {node ? "AI 修改节点" : "AI 优化整棵树"} · {target.title}
        </h2>
        <button onClick={close}>关闭</button>
      </div>
      <Planner
        scope={{
          route: node ? target.route : target.id,
          node: node ? target.id : undefined,
          close,
        }}
      />
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </dialog>
  );
}
type Skill = Node<{ i: Item; status: string; branch: boolean }, "skill">;
function Tile({ data: { i, status, branch } }: NodeProps<Skill>) {
  const focused = useApp((s) => s.focusId === i.id);
  return (
    <div
      aria-current={focused}
      key={status}
      title={i.title}
      className="tile"
      data-status={status}
    >
      <Handle type="target" position={Position.Left} />
      <span className="symbol">
        {status === "锁定" ? (
          <Lock />
        ) : status === "已掌握" ? (
          <Check />
        ) : (
          i.icon || <BookOpen />
        )}
      </span>
      <div className="grow">
        <b>{i.title}</b>
        <small>
          {status} · {i.minutes} 分钟
        </small>
      </div>
      <div className="tile-tools">
        <NodeAI node={i} />
        {branch && (
          <button
            className="plain nodrag"
            title="折叠或展开"
            onClick={(e) => {
              e.stopPropagation();
              save({ ...i, collapsed: !i.collapsed });
            }}
          >
            {i.collapsed ? <Plus /> : <Minus />}
          </button>
        )}
      </div>
      <StudyActions node={i} />
      <Handle type="source" position={Position.Right} />
    </div>
  );
}
const types = { skill: Tile };
function layout(d: Data, route: string, category: string, auto = false) {
  const all = active(d, "节点").filter((i) => i.route === route);
  const hidden = new Set<string>();
  if (!auto && !category)
    for (let j = 0; j < all.length; j++) {
      const n = hidden.size;
      for (const i of all)
        if (
          i.deps.length &&
          i.deps.every((id) => hidden.has(id) || find(d, id)?.collapsed)
        )
          hidden.add(i.id);
      if (n === hidden.size) break;
    }
  const list = all.filter(
    (i) => !hidden.has(i.id) && (!category || i.category === category),
  );
  const g = new dagre.graphlib.Graph()
    .setGraph({ rankdir: "LR", nodesep: 32, ranksep: 75 })
    .setDefaultEdgeLabel(() => ({}));
  list.forEach((i) => g.setNode(i.id, { width: 224, height: 106 }));
  const edges = list.flatMap((i) =>
    i.deps
      .filter((id) => g.hasNode(id))
      .map((id) => {
        g.setEdge(id, i.id);
        return {
          id: id + ":" + i.id,
          source: id,
          target: i.id,
          type: "smoothstep",
          style: {
            stroke:
              find(d, id)?.status === "已掌握"
                ? "var(--edge-done,#16ad85)"
                : "var(--edge-idle,#a5bdb9)",
            strokeWidth: 2,
          },
        };
      }),
  );
  dagre.layout(g);
  const nodes: Skill[] = list.map((i) => ({
    id: i.id,
    type: "skill",
    position: {
      x: !auto && i.x != null ? i.x : g.node(i.id).x,
      y: !auto && i.y != null ? i.y : g.node(i.id).y,
    },
    data: {
      i,
      status: state(d, i),
      branch: all.some((s) => s.deps.includes(i.id)),
    },
  }));
  return { nodes, edges };
}
function Canvas() {
  const [manual, setManual] = useState("");
  const [target, open] = useState<Item>();
  const { d, focusId } = useApp(),
    routes = active(d, "路线");
  const [rid, r] = useState(
      routes.find((i) => i.id === focusId)?.id ||
        find(d, focusId)?.route ||
        routes[0]?.id ||
        "",
    ),
    [category, c] = useState(""),
    [q, search] = useState(""),
    [list, l] = useState(innerWidth < 650);
  const route = routes.find((i) => i.id === rid) || routes[0],
    key = route?.id || "";
  const flow = useReactFlow<Skill>();
  const graph = useMemo(() => layout(d, key, category), [d, key, category]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Skill>(graph.nodes);
  const all = active(d, "节点").filter((i) => i.route === key);
  const next = all
    .filter((n) => readySkill(d, n))
    .sort((a, b) => b.priority - a.priority)[0];
  function highlight() {
    if (!next) return;
    c("");
    search("");
    set({ focusId: next.id });
    const n = graph.nodes.find((n) => n.id === next.id);
    if (!n) l(true);
    if (n && !list)
      flow.setCenter(n.position.x + 110, n.position.y + 53, { zoom: 1 });
    else
      requestAnimationFrame(() =>
        document
          .querySelector(".study-entry[aria-current=true]")
          ?.scrollIntoView({ block: "center" }),
      );
  }
  useEffect(() => setNodes(graph.nodes), [graph, setNodes]);
  useEffect(() => {
    const id = setTimeout(() => {
      const n = graph.nodes.find((n) => n.id === focusId) || graph.nodes[0];
      if (!list && focusId === key && graph.nodes.length) {
        flow.fitView({ padding: 0.15, maxZoom: 1.15 });
        return;
      }
      if (n && !list)
        flow.setCenter(
          n.position.x + (focusId ? 110 : 390),
          n.position.y + 53,
          { zoom: 0.9 },
        );
    }, 90);
    return () => clearTimeout(id);
  }, [key, category, list, focusId]);
  function locate(i: Item) {
    search("");
    c("");
    set({ focusId: i.id, edit: i });
    if (!nodes.some((n) => n.id === i.id))
      change((d) => {
        for (const p of active(d, "节点"))
          if (p.route === key) p.collapsed = false;
      });
  }
  return (
    <CopyFallback.Provider value={setManual}>
      {manual && <ManualCopy value={manual} close={() => setManual("")} />}
      <NodeEditContext.Provider value={open}>
        <div className="stack">
          {target && (
            <TreePlanner target={target} close={() => open(undefined)} />
          )}
          <div className="row between wrap">
            <h1>技能树</h1>
            <div className="row">
              <button onClick={() => add("路线")}>
                <Plus />
                路线
              </button>
              <button
                className="primary"
                disabled={!route}
                onClick={() => add("节点", { route: key })}
              >
                <Plus />
                添加节点
              </button>
            </div>
          </div>
          <div className="row wrap toolbar">
            <select
              aria-label="学习路线"
              value={key}
              onChange={(e) => {
                r(e.target.value);
                c("");
                set({ focusId: "" });
              }}
            >
              {routes.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title} · {routeState(d, i)}
                </option>
              ))}
            </select>
            {route && (
              <button title="编辑路线" onClick={() => set({ edit: route })}>
                <Pencil />
              </button>
            )}
            <select value={category} onChange={(e) => c(e.target.value)}>
              <option value="">全部分类</option>
              {[...new Set(all.map((i) => i.category).filter(Boolean))].map(
                (n) => (
                  <option key={n}>{n}</option>
                ),
              )}
            </select>
            <input
              placeholder="搜索并定位节点"
              onKeyDown={(e) => {
                const i = all.find((i) => i.title.includes(q));
                if (e.key === "Enter" && q && i) locate(i);
              }}
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {next && (
              <button title={next.title} onClick={highlight}>
                定位下一项
              </button>
            )}
            <button onClick={() => l(!list)}>
              <GitBranch />
              {list ? "画布" : "列表"}
            </button>
            {!list && (
              <>
                <button
                  onClick={() =>
                    change(
                      (d) =>
                        layout(d, key, "", true).nodes.forEach((n) =>
                          Object.assign(find(d, n.id)!, n.position),
                        ),
                      "自动布局",
                    )
                  }
                >
                  <Network />
                  自动布局
                </button>
                <button onClick={() => flow.fitView()}>
                  <Scan />
                  适应屏幕
                </button>
              </>
            )}
          </div>
          {route && (
            <div className="row wrap between tree-context">
              <button className="plain" onClick={() => go(10, route.goalId)}>
                {find(d, route.goalId || "")?.title || "独立路线 · 管理目标"}
              </button>
              <div className="row">
                <RouteBadge status={routeState(d, route)} />
                <RouteToggle route={route} />
              </div>
              {route.deps.length > 0 && (
                <small>
                  {pendingRoutes(d, route).length ? "先完成" : "前置路线"} ·{" "}
                  {(pendingRoutes(d, route).length
                    ? pendingRoutes(d, route)
                    : route.deps
                  )
                    .map((id) => find(d, id)?.title)
                    .join("、")}
                </small>
              )}
              <button onClick={() => open(route)}>
                <Sparkles />
                AI 优化路线
              </button>
            </div>
          )}
          {route && routeState(d, route) !== "激活" && (
            <small>
              {route.paused
                ? "恢复后将重新检查前置路线。"
                : "前置路线的技能和任务完成后自动激活。"}
              当前可查看和编辑，暂不参与排期或自选。
            </small>
          )}
          {route?.description && <small>{route.description}</small>}
          {(q || list) && (
            <section className="card">
              {all
                .filter(
                  (i) =>
                    i.title.toLowerCase().includes(q.toLowerCase()) &&
                    (q || !category || category === i.category),
                )
                .map((i) => (
                  <div
                    className="study-entry"
                    aria-current={focusId === i.id}
                    key={i.id}
                  >
                    <div className="row">
                      <button className="line grow" onClick={() => locate(i)}>
                        {i.title}
                        <small>{state(d, i)}</small>
                      </button>
                      <NodeAI node={i} />
                    </div>
                    <StudyActions node={i} />
                  </div>
                ))}
            </section>
          )}
          {!list && (
            <div className="canvas">
              <ReactFlow<Skill>
                nodes={nodes}
                edges={graph.edges}
                nodeTypes={types}
                onNodesChange={onNodesChange}
                onNodeClick={(_, n) => set({ edit: n.data.i })}
                onNodeDragStop={(_, n) => save({ ...n.data.i, ...n.position })}
                onConnect={({ source, target }) => {
                  const i = find(d, target);
                  if (i && source && !i.deps.includes(source))
                    save({ ...i, deps: [...i.deps, source] });
                }}
                deleteKeyCode={null}
                onEdgeDoubleClick={(_, e) => {
                  const i = find(d, e.target)!;
                  if (confirm("移除此依赖？"))
                    save({
                      ...i,
                      deps: i.deps.filter((id) => id !== e.source),
                    });
                }}
                minZoom={0.04}
              >
                {!d.settings.game && <Background />}
                <Controls showInteractive={false} />
              </ReactFlow>
            </div>
          )}
          <small>
            点击节点旁的星光按钮让 AI
            修改该节点。拖动右侧圆点设置前置关系，双击连线移除。
          </small>
        </div>
      </NodeEditContext.Provider>
    </CopyFallback.Provider>
  );
}
export function Tree() {
  return (
    <ReactFlowProvider>
      <Canvas />
    </ReactFlowProvider>
  );
}
