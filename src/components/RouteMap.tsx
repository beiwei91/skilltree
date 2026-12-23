import dagre from "@dagrejs/dagre";
import { useState, useMemo, useRef, useLayoutEffect, useId } from "react";
import {
  PlayCircle,
  PauseCircle,
  LockKeyhole,
  Target,
  Network,
  Minus,
  Plus,
  Scan,
  Compass,
} from "lucide-react";
import { routeState, type Item } from "../models";
import { go, save, useApp } from "../stores";

const symbols = { 激活: PlayCircle, 锁定: LockKeyhole, 暂停: PauseCircle };
type Status = keyof typeof symbols;
export function RouteBadge({ status }: { status: Status }) {
  const Icon = symbols[status];
  return (
    <span className="route-status" data-route-state={status}>
      <Icon />
      {status}
    </span>
  );
}
export function RouteToggle({ route }: { route: Item }) {
  return (
    <button
      className="route-toggle"
      onClick={() => save({ ...route, paused: !route.paused })}
    >
      {route.paused ? "恢复" : "暂停"}
    </button>
  );
}

function layout(goal: Item, routes: Item[]) {
  const g = new dagre.graphlib.Graph()
    .setGraph({
      rankdir: "TB",
      nodesep: 26,
      ranksep: 46,
      marginx: 14,
      marginy: 16,
    })
    .setDefaultEdgeLabel(() => ({}));
  const all = [goal, ...routes];
  for (const i of all)
    g.setNode(i.id, {
      width: i === goal ? 218 : 164,
      height: i === goal ? 48 : 62,
    });
  for (const r of routes)
    for (const id of r.deps.length ? r.deps : [goal.id]) g.setEdge(id, r.id);
  dagre.layout(g);
  return {
    width: g.graph().width!,
    height: g.graph().height!,
    nodes: all.map((i) => ({ i, ...g.node(i.id) })),
    paths: g.edges().map((e) =>
      g
        .edge(e)
        .points.map(({ x, y }, j) => (j ? "L" : "M") + x + " " + y)
        .join(" "),
    ),
  };
}
export function RouteMap({ goal, routes }: { goal: Item; routes: Item[] }) {
  const { d } = useApp(),
    id = useId();
  const graph = useMemo(() => layout(goal, routes), [goal, routes]);
  const viewport = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(0),
    [zoom, setZoom] = useState<number>();
  const scale = zoom ?? Math.min(1, Math.max(0.78, width / graph.width));
  useLayoutEffect(() => {
    const el = viewport.current!;
    const observer = new ResizeObserver(() => resize(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = viewport.current!;
    el.scrollLeft = Math.max(0, graph.nodes[0].x * scale - width / 2);
  }, [scale, width, graph.nodes[0].x]);
  const Icon = d.settings.game ? Compass : Network;
  return (
    <section className="card route-map" aria-label="目标路线图">
      <div className="row wrap between">
        <h2>
          <Icon />
          {d.settings.game ? "探索地图" : "路线总图"}
        </h2>
        <div className="row map-controls">
          <button
            aria-label="缩小总图"
            disabled={scale <= 0.3}
            onClick={() => setZoom(Math.max(0.3, scale - 0.15))}
          >
            <Minus />
          </button>
          <button
            aria-label="显示全图"
            onClick={() => {
              setZoom(
                Math.min(
                  1,
                  width / graph.width,
                  (window.innerHeight * 0.55 - 20) / graph.height,
                ),
              );
              viewport.current?.scrollTo(0, 0);
            }}
          >
            <Scan />
          </button>
          <button
            aria-label="放大总图"
            disabled={scale >= 1.5}
            onClick={() => setZoom(Math.min(1.5, scale + 0.15))}
          >
            <Plus />
          </button>
        </div>
      </div>
      <div className="row wrap map-key">
        <RouteBadge status="激活" />
        <RouteBadge status="锁定" />
        <RouteBadge status="暂停" />
        <small>沿箭头学习，点路线进入子树</small>
      </div>
      <div className="map-window" ref={viewport} tabIndex={0}>
        <div
          style={{
            margin: "auto",
            position: "relative",
            width: graph.width * scale,
            height: graph.height * scale,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: graph.width,
              height: graph.height,
              transform: "scale(" + scale + ")",
              transformOrigin: "top left",
              position: "relative",
            }}
          >
            <svg width={graph.width} height={graph.height} aria-hidden="true">
              <defs>
                <marker
                  id={id}
                  markerWidth="7"
                  markerHeight="7"
                  refX="6"
                  refY="3.5"
                  orient="auto"
                >
                  <path d="M0 0L7 3.5L0 7Z" fill="currentColor" />
                </marker>
              </defs>
              {graph.paths.map((path, j) => (
                <path
                  d={path}
                  key={j}
                  markerEnd={"url(#" + id + ")"}
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
            </svg>
            {graph.nodes.map(({ i, x, y, width, height }) => {
              const style = {
                left: x - width / 2,
                top: y - height / 2,
                width,
                height,
              };
              if (i === goal)
                return (
                  <div
                    className="map-root"
                    key={i.id}
                    style={style}
                    title={i.title}
                  >
                    <Target />
                    <b>{i.title}</b>
                  </div>
                );
              const status = routeState(d, i),
                Symbol = symbols[status];
              return (
                <button
                  key={i.id}
                  className="map-branch"
                  data-route-state={status}
                  style={style}
                  title={i.title + " · " + status}
                  aria-label={"进入子树 " + i.title + " · " + status}
                  onClick={() => go(1, i.id)}
                >
                  <Symbol />
                  <b>{i.title}</b>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
