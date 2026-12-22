import { useState } from "react";
import { Plus, ExternalLink, RefreshCw } from "lucide-react";
import { useApp, set, add, toast } from "../stores";
import { active, type Item } from "../models";
import { CheckBox } from "../components/Tasks";
function GitHub({ url }: { url: string }) {
  const [info, show] = useState("");
  async function refresh() {
    try {
      const u = new URL(url);
      if (
        u.hostname !== "github.com" ||
        !/^\/[\w.-]+\/[\w.-]+\/?$/.test(u.pathname)
      )
        throw Error("请填写 GitHub 公开仓库地址");
      const api =
        "https://api.github.com/repos" +
        u.pathname.replace(/\/$/, "").replace(/\.git$/, "");
      const request = async (path: string) => {
        const res = await fetch(api + path);
        if (!res.ok)
          throw Error(
            [403, 429].includes(res.status)
              ? "访问受限或已达 API 限额"
              : "仓库请求失败 " + res.status,
          );
        return res.json();
      };
      show("获取中…");
      const repo = await request(""),
        logs = await request("/commits?per_page=5");
      show(
        [
          repo.full_name +
            " · ★ " +
            repo.stargazers_count +
            " " +
            (repo.description || ""),
          ...logs.map(
            (l: { commit: { message: string } }) =>
              "· " + l.commit.message.split("\n")[0],
          ),
        ].join("\n"),
      );
    } catch (e) {
      show("无法获取，请检查网络。" + e);
      toast(e);
    }
  }
  return (
    <>
      <div className="row">
        <a href={url} target="_blank" rel="noreferrer">
          查看仓库
        </a>
        <button onClick={refresh}>
          <RefreshCw />
          刷新提交
        </button>
      </div>
      <p className="whitespace-pre-wrap">{info}</p>
    </>
  );
}
function Project({ i }: { i: Item }) {
  const d = useApp((s) => s.d),
    linked = d.items.filter(
      (j) =>
        !j.deleted && j.project === i.id && ["任务", "里程碑"].includes(j.kind),
    );
  const sum = (list: Item[]) => list.reduce((n, i) => n + i.weight, 0);
  const progress = Math.round(
    (100 * sum(linked.filter((j) => j.done))) / (sum(linked) || 1),
  );
  return (
    <>
      <small>
        {i.tags} · {progress}%
      </small>
      <div className="track">
        <div style={{ width: progress + "%" }} />
      </div>
      {linked.map((j) => (
        <div className="row" key={j.id}>
          <CheckBox i={j} />
          <button className="line" onClick={() => set({ edit: j })}>
            {j.title}
          </button>
        </div>
      ))}
      <button onClick={() => add("里程碑", { project: i.id })}>
        <Plus />
        里程碑
      </button>
      {i.url && <GitHub url={i.url} />}
    </>
  );
}
export function Library() {
  const { d, page } = useApp(),
    kind = page === 3 ? "项目" : page === 5 ? "笔记" : "资料";
  const [query, q] = useState(""),
    [filter, f] = useState("全部");
  const list = active(d, kind).filter(
    (i) =>
      [i.title, i.description, i.details, i.tags, i.category, i.type]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (filter === "归档"
        ? i.archive
        : !i.archive &&
          (filter === "全部" ||
            (filter === "收藏" && i.favorite) ||
            filter === i.category)),
  );
  return (
    <div className="stack">
      <div className="row between">
        <h1>
          {page === 3 ? "学习项目" : page === 5 ? "学习笔记" : "资料收藏"}
        </h1>
        <button className="primary" onClick={() => add(kind)}>
          <Plus />
          新建{kind}
        </button>
      </div>
      <div className="toolbar row">
        <input
          placeholder="搜索标题、正文或标签"
          value={query}
          onChange={(e) => q(e.target.value)}
        />
        <select onChange={(e) => f(e.target.value)}>
          {[
            ...new Set([
              "全部",
              ...(page === 6 ? ["收藏", "归档"] : []),
              ...active(d, kind)
                .map((i) => i.category)
                .filter(Boolean),
            ]),
          ].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </div>
      <div className="duo">
        {list.map((i) => (
          <section className="card" key={i.id}>
            <button className="line" onClick={() => set({ edit: i })}>
              <h2>
                {i.favorite ? "★ " : ""}
                {i.title}
              </h2>
              {i.category}
            </button>
            <p>{(i.description || i.details).slice(0, 180)}</p>
            {page === 3 ? (
              <Project i={i} />
            ) : (
              page === 6 && (
                <div className="row">
                  <CheckBox i={i} />
                  <small>
                    {i.type} · {i.progress}%
                  </small>
                  {i.url && (
                    <a href={i.url} target="_blank" rel="noreferrer">
                      <ExternalLink />
                      打开
                    </a>
                  )}
                </div>
              )
            )}
          </section>
        ))}
      </div>
      {!list.length && <p>暂无{kind}，点击右上角新建。</p>}
    </div>
  );
}
