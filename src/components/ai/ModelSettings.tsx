import { useState } from "react";
import { useApp, change, toast } from "../../stores";
import {
  endpointUrl,
  requestModel,
  sessionKey,
  setSession,
} from "../../services/model";
export function ModelSettings() {
  const { d, focusId } = useApp();
  const [endpoint, u] = useState(d.settings.endpoint),
    [model, l] = useState(d.settings.model),
    [temperature, t] = useState(d.settings.temperature);
  const [key, k] = useState(sessionKey(endpoint)),
    [busy, b] = useState(false);
  const config = {
    endpoint: endpoint.trim(),
    model: model.trim(),
    temperature,
  };
  async function save() {
    try {
      if (config.endpoint) endpointUrl(config.endpoint);
      if (key && config.endpoint.includes(key))
        throw Error("请从地址中移除密钥。");
      const ok = await change((d) => Object.assign(d.settings, config));
      if (ok) {
        setSession(config.endpoint, key);
        toast("模型设置已保存，密钥仅在当前标签页有效。");
      }
    } catch (err) {
      toast(err);
    }
  }
  return (
    <details
      id="model-settings"
      className="card"
      open={focusId === "model-settings"}
    >
      <summary>AI 模型设置 · 可选</summary>
      <div className="stack">
        <p>
          使用 OpenAI 兼容服务、Ollama 或 LM
          Studio。可填写本地代理地址。服务须允许当前页面跨域访问，HTTPS
          页面连接本机可能受混合内容或本地网络权限限制。
        </p>
        <div className="duo">
          <label>
            Base URL（含 /v1）
            <input
              placeholder="http://localhost:11434/v1"
              value={endpoint}
              onChange={(e) => {
                u(e.target.value);
                k("");
              }}
            />
          </label>
          <label>
            模型名称
            <input value={model} onChange={(e) => l(e.target.value)} />
          </label>
          <label>
            温度
            <input
              type="number"
              min={0}
              max={2}
              step={0.1}
              value={temperature}
              onChange={(e) => t(+e.target.value)}
            />
          </label>
          <label>
            会话密钥
            <input
              type="password"
              autoComplete="off"
              value={key}
              onChange={(e) => k(e.target.value)}
            />
          </label>
        </div>
        <small>
          密钥仅在当前页面内存中，浏览器脚本可读取。刷新后需重填。测试连接仅发送测试消息。
        </small>
        <div className="row wrap">
          <button className="primary" onClick={save}>
            保存模型配置
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              b(true);
              try {
                await requestModel(config, "回复 OK", key);
                toast("连接成功");
              } catch (err) {
                toast(err);
              } finally {
                b(false);
              }
            }}
          >
            {busy ? "连接中…" : "测试连接"}
          </button>
        </div>
      </div>
    </details>
  );
}
