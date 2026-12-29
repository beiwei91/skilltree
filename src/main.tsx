import { createRoot } from "react-dom/client";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Network,
  CalendarDays,
  FolderKanban,
  Timer,
  NotebookPen,
  Bookmark,
  Bot,
  Sparkles,
  Settings as Gear,
  Moon,
  Sun,
  Gamepad2,
  PanelLeft,
  CloudOff,
  MoreHorizontal,
  X,
  Leaf,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { load, useApp, go, change } from "./stores";
import { Goals } from "./pages/Goals";
import { Target } from "lucide-react";
import { Home } from "./pages/Home";
import { Tree } from "./pages/Tree";
import { Plan } from "./pages/Plan";
import { Library } from "./pages/Library";
import { UpdatePrompt } from "./components/DesktopUpdate";
import { android } from "./services/files";
import { Settings } from "./pages/Settings";
import { TimerPage, useAlarm } from "./pages/Timer";
import { Companion } from "./components/Pet";
import { Editor } from "./components/Editor";
import { desktop } from "./repositories";
import "./styles.css";
import "./workspace.css";
import "./goals.css";
import { Assistant } from "./pages/Assistant";
import "./adventure.css";
import "./mobile.css";
import "./settings.css";
if (import.meta.env.MODE === "android")
  document.documentElement.classList.add("android");
const names = [
  "总览",
  "技能树",
  "学习计划",
  "项目",
  "专注学习",
  "学习笔记",
  "资料收藏",
  "学习伙伴",
  "AI 规划助手",
  "设置",
  "学习目标",
];
const icons = [
  LayoutDashboard,
  Network,
  CalendarDays,
  FolderKanban,
  Timer,
  NotebookPen,
  Bookmark,
  Bot,
  Sparkles,
  Gear,
  Target,
];
const pages = [
  Home,
  Tree,
  Plan,
  Library,
  TimerPage,
  Library,
  Library,
  Companion,
  Assistant,
  Settings,
  Goals,
];
function App() {
  const { d, page, edit, notice, ready, fatal } = useApp(),
    s = d.settings;
  const [hide, t] = useState(false),
    [more, open] = useState(false);
  useAlarm();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);
  function back() {
    const modal = Array.from(
      document.querySelectorAll<HTMLDialogElement>("dialog[open]"),
    ).at(-1);
    if (modal) {
      if (modal.dispatchEvent(new Event("cancel", { cancelable: true })))
        modal.close();
    } else if (edit) {
      document
        .querySelector<HTMLButtonElement>(".editor-head [title=关闭]")
        ?.click();
    } else if (more) open(false);
    else if (page !== 0) go(0);
    else return false;
    return true;
  }
  useEffect(() => {
    if (!android) return;
    Object.assign(window, { skilltreeBack: back });
    return () => {
      Reflect.deleteProperty(window, "skilltreeBack");
    };
  });
  if (fatal || !ready) return <p>{fatal || "正在加载…"}</p>;
  const Page = pages[page];
  function nav(i: number, compact = false) {
    const Icon = icons[i];
    return (
      <button
        key={i}
        className={page === i ? "active" : ""}
        onClick={() => {
          go(i);
          open(false);
        }}
      >
        <Icon />
        {compact && android
          ? ["首页", "技能树", "计划", "", "专注"][i]
          : names[i]}
        {i === 4 && d.timer && <i />}
      </button>
    );
  }
  return (
    <div
      className={
        "app " +
        (s.game ? "game " : "") +
        (s.dark ? "dark " : "") +
        (hide ? "hide " : "") +
        (s.motion ? "" : "still ")
      }
    >
      <aside inert={!!edit} className={"side " + (more ? "open" : "")}>
        <div className="logo">
          <img width={35} src="./tree.svg" />
          SkillTree <sup>2.2</sup>
          <button className="mobile plain" onClick={() => open(false)}>
            <X />
          </button>
        </div>
        <nav>
          {[[0, 10, 1, 2, 3, 4], [5, 6, 7, 8], [9]].map((group, k) => (
            <div className="nav-group" key={k}>
              <small>
                {
                  (s.game
                    ? ["冒险旅程", "探索手册", "系统"]
                    : ["学习空间", "知识库", "偏好"])[k]
                }
              </small>
              {group.map((i) => (i === 7 && !s.pet ? null : nav(i)))}
            </div>
          ))}
        </nav>
        <div className="user">
          <span>{s.name[0] || "学"}</span>
          <div className="grow">
            <b>{s.name}</b>
            <small>
              <CloudOff />
              {desktop ? "桌面版 · SQLite" : "本地存储"}
            </small>
          </div>
          <button
            className="plain"
            onClick={() => {
              go(9);
              open(false);
            }}
          >
            <Gear />
          </button>
        </div>
      </aside>
      <main inert={!!edit}>
        <header>
          <div className="row">
            <button
              className="plain desktop"
              title="收起侧栏"
              onClick={() => t(!hide)}
            >
              <PanelLeft />
            </button>
            {android && ![0, 1, 2, 4].includes(page) ? (
              <button
                className="mobile plain"
                aria-label="返回首页"
                onClick={back}
              >
                <ChevronLeft />
              </button>
            ) : (
              <img className="mobile" width={27} src="./tree.svg" />
            )}
            <span className="desktop muted">
              {s.game ? "冒险营地" : "我的空间"}
            </span>
            <ChevronRight className="desktop" />
            {page === 0 ? (
              <>
                <span className="mobile">SkillTree</span>
                <span className="desktop">总览</span>
              </>
            ) : page === 9 ? (
              <h1>设置</h1>
            ) : (
              names[page]
            )}
          </div>
          <div className="row">
            {d.timer && (
              <button className="soft" onClick={() => go(4)}>
                <Timer />
                {d.timer.since
                  ? "计时中"
                  : d.timer.limit && d.timer.elapsed >= d.timer.limit
                    ? "时间到"
                    : "已暂停"}
              </button>
            )}
            <button
              className="mode"
              onClick={() =>
                change((d) => {
                  d.settings.game = !s.game;
                })
              }
            >
              {s.game ? <Gamepad2 /> : <Leaf />}
              {s.game ? "冒险" : "专注"}模式
            </button>
            <button
              className="plain"
              title="切换深浅色"
              onClick={() =>
                change((d) => {
                  d.settings.dark = !s.dark;
                })
              }
            >
              {s.dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </header>
        <div className="content">
          <Page key={page} />
        </div>
      </main>
      <footer inert={!!edit}>
        {[0, 1, 2, 4].map((i) => nav(i, true))}
        <button onClick={() => open(!more)}>
          <MoreHorizontal />
          {android ? "我的" : "更多"}
        </button>
      </footer>
      {(desktop || android) && <UpdatePrompt />}
      {edit && <Editor key={edit.id} initial={edit} />}
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
load();
