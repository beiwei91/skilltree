import dagre from "@dagrejs/dagre";
import { useState } from "react";
import { Network } from "lucide-react";
import { active, find, state, type Data, type Item } from "../../models";

function Diagram({
  d,
  nodes,
  changed,
}: {
  d: Data;
  nodes: Item[];
  changed: Set<string>;
}) {
  if (!nodes.length) return <p className="ai-empty">暂无相关节点</p>;
  // 大分支改用依赖列表，避免几百个节点挤入同一张缩略图。
  if (nodes.length > 40)
    return (
      <div className="ai-graph">
        {nodes.map((i) => (
          <p key={i.id}>
            {i.deps.map((id) => find(d, id)?.title).join("、") || "起点"} →{" "}
            <b>{i.title}</b> · {state(d, i)}
          </p>
        ))}
      </div>
    );
  const g = new dagre.graphlib.Graph()
    .setGraph({
      rankdir: "TB",
      nodesep: 14,
      ranksep: 32,
      marginx: 10,
      marginy: 14,
    })
    .setDefaultEdgeLabel(() => ({}));
  for (const n of nodes) g.setNode(n.id, { width: 148, height: 64 });
  for (const n of nodes)
    for (const id of n.deps) if (g.hasNode(id)) g.setEdge(id, n.id);
  dagre.layout(g);
  const { width, height } = g.graph();
  return (
    <div className="ai-graph" tabIndex={0} aria-label="从上到下查看技能依赖">
      <div style={{ width, height, position: "relative", margin: "auto" }}>
        <svg width={width} height={height} aria-hidden="true">
          {g.edges().map((edge) => (
            <polyline
              key={edge.v + ":" + edge.w}
              points={g
                .edge(edge)
                .points.map((p) => p.x + "," + p.y)
                .join(" ")}
              fill="none"
              stroke="var(--muted)"
              strokeWidth="1.6"
            />
          ))}
        </svg>
        {nodes.map((i) => {
          const { x, y } = g.node(i.id);
          const parents = i.deps.map((id) => find(d, id)?.title).join("、");
          return (
            <div
              key={i.id}
              className={"ai-node " + (changed.has(i.id) ? "ai-highlight" : "")}
              style={{ left: x - 74, top: y - 32 }}
              title={i.title + (parents ? " · 前置 " + parents : "")}
            >
              <b>{i.title}</b>
              <small>
                {state(d, i)} · {i.minutes} 分钟
              </small>
            </div>
          );
        })}
      </div>
    </div>
  );
}
export function TreeCompare({
  before,
  after,
  rows,
}: {
  before: Data;
  after: Data;
  rows: Item[];
}) {
  const [choice, pick] = useState("");
  const changed = new Set(
    rows.filter((i) => i.kind === "节点").map((i) => i.id),
  );
  const routes = new Set(
    rows.filter((i) => i.kind === "路线").map((i) => i.id),
  );
  for (const n of active(after, "节点")) {
    const old = find(before, n.id);
    if (old && state(before, old) !== state(after, n)) changed.add(n.id);
    if (changed.has(n.id)) {
      routes.add(n.route);
      if (old) routes.add(old.route);
    }
  }
  const route = routes.has(choice) ? choice : [...routes][0];
  const context = new Set(changed);
  for (const d of [before, after])
    for (const n of active(d, "节点")) {
      if (changed.has(n.id)) n.deps.forEach((id) => context.add(id));
      if (n.deps.some((id) => changed.has(id))) context.add(n.id);
    }
  return (
    <div className="ai-block">
      <div className="row between wrap">
        <h3>
          <Network />
          技能树变化
        </h3>
        {routes.size > 1 && (
          <select
            aria-label="对比路线"
            value={route}
            onChange={(e) => pick(e.target.value)}
          >
            {[...routes].map((id) => (
              <option key={id} value={id}>
                {find(after, id)?.title}
              </option>
            ))}
          </select>
        )}
      </div>
      {!routes.size ? (
        <p>技能树保持不变。</p>
      ) : (
        <>
          <p>高亮显示新增、修改或状态变化的节点。连线从上到下表示前置关系。</p>
          <div className="ai-sides">
            {[before, after].map((d, j) => {
              const all = active(d, "节点").filter((i) => i.route === route);
              const branch = all.some((n) => changed.has(n.id))
                ? all.filter((n) => context.has(n.id))
                : all;
              return (
                <section key={j}>
                  <header className="ai-label">
                    {j ? "调整后" : "调整前"} ·{" "}
                    {find(d, route)?.title || "尚未创建"} · 共 {all.length}{" "}
                    个节点
                  </header>
                  <Diagram d={d} nodes={branch} changed={changed} />
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
