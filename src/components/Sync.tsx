import { useRef, useState } from "react";
import { change, get, useApp } from "../stores";
import {
  previewSync,
  merge,
  uploadSync,
  type Connection,
  type Picks,
  type Preview,
} from "../services/sync";

const fields = {
  url: "WebDAV 文件地址",
  user: "账号",
  password: "应用密码",
  phrase: "加密口令",
};
export function Sync() {
  const { d, rev } = useApp();
  const form = useRef<HTMLDivElement>(null);
  const [c, set] = useState<Connection>({
    url: "",
    user: "",
    password: "",
    phrase: "",
  });
  const [p, show] = useState<Preview & { rev: number }>();
  const [choices, pick] = useState<Picks>(new Map());
  const [busy, wait] = useState(false);
  const [message, say] = useState("");
  async function run(confirm: boolean) {
    wait(true);
    say("");
    let sent = false;
    try {
      if (!confirm) {
        show(undefined);
        pick(new Map());
        show({ ...(await previewSync(c, d)), rev });
        return;
      }
      if (!p) return;
      const check = () => {
        if (!form.current || get().rev !== p.rev || get().edit || get().d.timer)
          throw Error("本机状态变化，请重新预览。");
      };
      check();
      const result = merge(d, p, choices);
      const send =
        p.uploads.length ||
        p.conflicts.some((i) => choices.get(i.local.id) === "local") ||
        Object.keys(d.pet.awards).some(
          (id) => !Object.hasOwn(p.remote.awards, id),
        );
      if (send) {
        await uploadSync(c, result, p, check);
        sent = true;
      }
      const receive =
        p.additions.length ||
        p.conflicts.some((i) => choices.get(i.local.id) === "remote") ||
        Object.keys(p.remote.awards).some(
          (id) => !Object.hasOwn(d.pet.awards, id),
        );
      if (receive) {
        check();
        const ok = await change((local) => {
          check();
          local.items = result.items;
          local.pet.awards = result.pet.awards;
        }, "跨端同步前");
        if (!ok) throw Error("本机未写入，请重新预览。");
      }
      show(undefined);
      say(send || receive ? "同步完成。" : "两端内容一致。");
    } catch (e) {
      say(
        (sent ? "远端已写入。" : "") +
          (e instanceof Error ? e.message : "同步失败，请重试。"),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>跨端同步 · WebDAV</summary>
      <div className="stack sync-panel" ref={form}>
        <small>
          仅手动同步。学习内容、笔记、记录、删除历史和奖励会在本机加密。偏好与计时留在本机。请先独立备份。
        </small>
        <small>
          需支持跨域和条件写入。口令至少 12
          位，不能与密码相同，遗失无法恢复。离开设置页后需重新填写。
        </small>
        {(Object.keys(fields) as (keyof Connection)[]).map((key) => (
          <label key={key}>
            {fields[key]}
            <input
              type={
                key === "password" || key === "phrase" ? "password" : "text"
              }
              autoComplete="off"
              spellCheck={false}
              disabled={busy}
              placeholder={
                key === "url" ? "https://example.org/dav/learning.stsync" : ""
              }
              value={c[key]}
              onChange={(e) => {
                show(undefined);
                say("");
                set({ ...c, [key]: e.target.value });
              }}
            />
          </label>
        ))}
        <button onClick={() => run(false)} disabled={busy || !!d.timer}>
          {busy ? "处理中…" : d.timer ? "结束计时后可同步" : "预览同步"}
        </button>
        {p && (
          <>
            <b>
              {!p.file && "将新建远端文件 · "}上传 {p.uploads.length} 项 · 接收{" "}
              {p.additions.length} 项 · 冲突 {p.conflicts.length} 项
            </b>
            {p.uploads.length + p.additions.length > 0 && (
              <details>
                <summary>查看清单</summary>
                <div className="sync-list">
                  {[
                    ...p.uploads.map((i) => ["上传", i] as const),
                    ...p.additions.map((i) => ["接收", i] as const),
                  ].map(([op, i]) => (
                    <p key={i.id}>
                      {op} · {i.kind} · {i.title}
                      {i.deleted && "（已删除）"}
                    </p>
                  ))}
                </div>
              </details>
            )}
            {p.conflicts.length > 0 && (
              <small>
                请逐项选择，未选前不会写入。替换本机内容前会创建快照，覆盖冲突的远端文件前会另存加密副本。
              </small>
            )}
            {p.conflicts.map((pair) => (
              <fieldset key={pair.local.id}>
                <legend>
                  {pair.local.kind} · {pair.local.title}
                </legend>
                {(["local", "remote"] as const).map((side) => (
                  <div key={side}>
                    <label className="row">
                      <input
                        type="radio"
                        disabled={busy}
                        name={"sync-" + pair.local.id}
                        checked={choices.get(pair.local.id) === side}
                        onChange={() =>
                          pick(new Map(choices).set(pair.local.id, side))
                        }
                      />
                      {side === "local" ? "保留本机" : "保留远端"} ·{" "}
                      {pair[side].deleted ? "已删除" : pair[side].title}
                    </label>
                    <small>
                      {new Date(pair[side].updated).toLocaleString()}
                    </small>
                  </div>
                ))}
                <details>
                  <summary>对比不同字段</summary>
                  <div className="sync-list">
                    {[
                      ...new Set([
                        ...Object.keys(pair.local),
                        ...Object.keys(pair.remote),
                      ]),
                    ].map((k) => {
                      const field = k as keyof typeof pair.local;
                      const a = JSON.stringify(pair.local[field]),
                        b = JSON.stringify(pair.remote[field]);
                      return (
                        a !== b && (
                          <p key={k}>
                            {k} · 本机 {a} / 远端 {b}
                          </p>
                        )
                      );
                    })}
                    <p>
                      奖励 · 本机{" "}
                      {JSON.stringify(d.pet.awards[pair.local.id] ?? null)} /
                      远端{" "}
                      {JSON.stringify(p.remote.awards[pair.local.id] ?? null)}
                    </p>
                  </div>
                </details>
              </fieldset>
            ))}
            {rev !== p.rev && <small>本机内容已变化，请重新预览。</small>}
            <button
              className="primary"
              disabled={
                busy || rev !== p.rev || choices.size !== p.conflicts.length
              }
              onClick={() => run(true)}
            >
              确认同步
            </button>
          </>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </details>
  );
}
