import { useState } from "react";
import { type Item, active, find } from "../models";
import { useApp, change, put, toast } from "../stores";
import { prompt, propose, exportPlan, example, schema } from "../services/plan";
import { json } from "../services/files";
let secret = "";
export function Assistant() {
  const { d, rev } = useApp();
  const [raw, r] = useState(""),
    [request, q] = useState(""),
    [scope, s] = useState(""),
    [mode, m] = useState("合并更新"),
    [preview, p] = useState<{ rows: Item[]; rev: number }>(),
    [error, e] = useState("");
  const [endpoint, u] = useState(d.settings.endpoint),
    [model, l] = useState(d.settings.model),
    [temp, t] = useState(d.settings.temperature),
    [busy, b] = useState(false);
  function check(text = raw) {
    p(undefined);
    try {
      if (text.length > 8000000) throw Error("计划过大");
      const rows = propose(d, JSON.parse(text), scope, mode === "仅新增");
      p({ rows, rev });
      e(rows.length ? "" : "没有变更");
    } catch (err) {
      e(String(err).slice(0, 500));
    }
  }
  async function file(file?: File) {
    if (!file) return;
    try {
      if (file.size > 8000000) throw Error("文件过大");
      const text = file.name.endsWith(".xlsx")
        ? JSON.stringify(
            await (await import("../services/excel")).readExcel(file),
          )
        : await file.text();
      r(text);
      check(text);
    } catch (err) {
      p(undefined);
      e(String(err));
    }
  }
  async function api(test: boolean) {
    b(true);
    try {
      const url = new URL(endpoint.replace(/\/$/, "") + "/chat/completions");
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        (url.protocol !== "https:" &&
          !(
            url.protocol === "http:" &&
            ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
          ))
      )
        throw Error("请使用 HTTPS 或本机回环地址，不要在地址中包含凭据");
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(secret ? { Authorization: "Bearer " + secret } : {}),
        },
        redirect: "error",
        signal: AbortSignal.timeout(90000),
        body: JSON.stringify({
          temperature: temp,
          model,
          messages: [
            { role: "user", content: test ? "回复 OK" : prompt(d, request) },
          ],
        }),
      });
      if (!res.ok) throw Error("HTTP " + res.status);
      const text = (await res.json()).choices[0].message.content;
      if (test) toast("连接成功");
      else {
        r(text);
        check(text);
      }
    } catch (err) {
      toast("请求失败，请检查地址、模型、CORS 或网络限制。" + err);
    } finally {
      b(false);
    }
  }
  return (
    <div className="stack">
      <h1>AI 规划助手</h1>
      <section className="card stack">
        <h2>学习计划与技能树</h2>
        <p>
          无需配置模型即可使用
          JSON。复制内容包含目标、任务和进度，粘贴到外部服务前请确认隐私。
        </p>
        <textarea
          rows={3}
          placeholder="描述希望如何修改计划"
          value={request}
          onChange={(event) => q(event.target.value)}
        />
        <div className="row wrap">
          <button
            className="primary"
            onClick={async () => {
              const text = prompt(d, request);
              try {
                await navigator.clipboard.writeText(text);
                toast("已复制提示词");
              } catch {
                r(text);
                p(undefined);
                toast("请从下方文本框手动复制");
              }
            }}
          >
            复制给 AI
          </button>
          <button onClick={() => json("学习计划", exportPlan(d))}>
            导出计划
          </button>
          <button onClick={() => json("技能树", exportPlan(d, true))}>
            导出技能树
          </button>
          <button onClick={() => json("示例", example)}>示例 JSON</button>
          <button onClick={() => json("Schema", schema)}>完整 Schema</button>
        </div>
        <div className="row wrap">
          {(["任务", "记录"] as const).map((k) => (
            <button
              key={k}
              onClick={async () => {
                try {
                  await (
                    await import("../services/excel")
                  ).excel(active(d, k), k);
                } catch (err) {
                  toast(err);
                }
              }}
            >
              Excel 导出{k}
            </button>
          ))}
        </div>
        <details>
          <summary>可选 · OpenAI 兼容 API / Ollama / LM Studio</summary>
          <div className="stack">
            <p>
              填写包含 /v1 的 Base
              URL，可指向本地代理。密钥仅保留在本页内存，浏览器脚本可读取。服务需允许当前网址跨域访问，HTTPS
              页面访问本机 HTTP
              可能受混合内容和本地网络权限限制。发送时会提交计划和修改要求。
            </p>
            <label>
              Base URL
              <input
                value={endpoint}
                onChange={(event) => u(event.target.value)}
                placeholder="http://localhost:11434/v1"
              />
            </label>
            <label>
              模型
              <input
                value={model}
                onChange={(event) => l(event.target.value)}
              />
            </label>
            <label>
              温度
              <input
                type="number"
                step=".1"
                min="0"
                max="2"
                value={temp}
                onChange={(event) => t(+event.target.value)}
              />
            </label>
            <label>
              会话密钥
              <input
                autoComplete="off"
                type="password"
                defaultValue={secret}
                onChange={(event) => (secret = event.target.value)}
              />
            </label>
            <div className="row wrap">
              <button
                onClick={() => {
                  if (
                    /[?#@]/.test(endpoint) ||
                    (secret && endpoint.includes(secret))
                  )
                    return toast("请移除地址中的凭据");
                  change((d) =>
                    Object.assign(d.settings, {
                      endpoint,
                      model,
                      temperature: temp,
                    }),
                  ).then((ok) => ok && toast("配置已保存"));
                }}
              >
                保存配置
              </button>
              <button disabled={busy} onClick={() => api(true)}>
                测试连接
              </button>
              <button disabled={busy} onClick={() => api(false)}>
                发送计划并生成建议
              </button>
            </div>
          </div>
        </details>
      </section>
      <section className="card stack">
        <h2>预览与导入</h2>
        <div className="row wrap toolbar">
          <select
            value={mode}
            onChange={(event) => {
              m(event.target.value);
              p(undefined);
            }}
          >
            <option>合并更新</option>
            <option>仅新增</option>
          </select>
          <select
            value={scope}
            onChange={(event) => {
              s(event.target.value);
              p(undefined);
            }}
          >
            <option value="">不限任务</option>
            {active(d, "任务").map((i) => (
              <option key={i.id} value={i.id}>
                仅 {i.title}
              </option>
            ))}
          </select>
          <label className="button">
            选择 JSON / Excel 任务
            <input
              hidden
              type="file"
              accept=".json,.xlsx"
              onChange={(event) => {
                file(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        </div>
        <textarea
          rows={6}
          placeholder="粘贴 JSON 建议"
          value={raw}
          onChange={(event) => {
            r(event.target.value);
            p(undefined);
          }}
        />
        <button onClick={() => check()}>校验并预览</button>
        {error && <div className="danger">{error}</div>}
        {preview && preview.rows.length > 0 && (
          <>
            <div className="choices">
              {preview.rows.map((i) => {
                const old = find(d, i.id);
                return (
                  <details key={i.id}>
                    <summary>
                      {old ? "修改" : "新增"}
                      {i.kind} · {i.title}
                    </summary>
                    {Object.entries(i)
                      .filter(
                        ([k, v]) =>
                          JSON.stringify(old?.[k as keyof Item]) !==
                          JSON.stringify(v),
                      )
                      .map(([k, v]) => (
                        <p key={k}>
                          {k} · {JSON.stringify(old?.[k as keyof Item])} →{" "}
                          {JSON.stringify(v)}
                        </p>
                      ))}
                  </details>
                );
              })}
            </div>
            <button
              disabled={rev !== preview.rev}
              className="primary"
              onClick={() =>
                change(
                  (x) => preview.rows.forEach((i) => put(x, i)),
                  "导入前",
                ).then((ok) => {
                  if (ok) {
                    p(undefined);
                    toast("已导入，可在设置中撤销");
                  }
                })
              }
            >
              确认导入 {preview.rows.length} 项
            </button>
          </>
        )}
      </section>
    </div>
  );
}
