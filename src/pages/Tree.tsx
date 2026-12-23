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
import { useState, useMemo, useEffect } from "react";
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
import { active, state, find, type Item, type Data } from "../models";
import { Sparkles } from "lucide-react";
import { go, set, useApp, change, save, add } from "../stores";
type Skill = Node<{ i: Item; status: string; branch: boolean }, "skill">;
function Tile({ data: { i, status, branch } }: NodeProps<Skill>) {
  return (
    <div key={status} title={i.title} className="tile" data-status={status}>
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
  list.forEach((i) => g.setNode(i.id, { width: 224, height: 82 }));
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
            stroke: find(d, id)?.status === "已掌握" ? "#16ad85" : "#a5bdb9",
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
  useEffect(() => setNodes(graph.nodes), [graph, setNodes]);
  useEffect(() => {
    const id = setTimeout(() => {
      const n = graph.nodes.find((n) => n.id === focusId) || graph.nodes[0];
      if (n && !list)
        flow.setCenter(
          n.position.x + (focusId ? 110 : 390),
          n.position.y + 42,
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
    <div className="stack">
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
              {i.title}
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
          {[...new Set(all.map((i) => i.category).filter(Boolean))].map((n) => (
            <option key={n}>{n}</option>
          ))}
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
          {route.deps.length > 0 && (
            <small>
              前置路线 · {route.deps.map((id) => find(d, id)?.title).join("、")}
            </small>
          )}
          <button onClick={() => go(8, key)}>
            <Sparkles />
            AI 优化路线
          </button>
        </div>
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
              <button key={i.id} className="line" onClick={() => locate(i)}>
                {i.title}
                <small>{state(d, i)}</small>
              </button>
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
                save({ ...i, deps: i.deps.filter((id) => id !== e.source) });
            }}
            minZoom={0.04}
          >
            <Background />
            <Controls showInteractive={false} />
          </ReactFlow>
        </div>
      )}
      <small>
        拖动节点右侧圆点连接前置关系，双击连线移除。也可在详情中选择前置节点。
      </small>
    </div>
  );
}
export function Tree() {
  return (
    <ReactFlowProvider>
      <Canvas />
    </ReactFlowProvider>
  );
}
