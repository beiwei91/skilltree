import type { Config } from "../models";
type Model = Pick<Config, "endpoint" | "model" | "temperature">;
let session = { endpoint: "", key: "" };
export const sessionKey = (endpoint: string) =>
  session.endpoint === endpoint ? session.key : "";
export function endpointUrl(endpoint: string) {
  let url: URL;
  try {
    url = new URL(endpoint.trim().replace(/\/$/, "") + "/chat/completions");
  } catch {
    throw Error("请填写包含 /v1 的服务地址。");
  }
  if (
    url.username ||
    url.password ||
    /[?#@]/.test(endpoint) ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
      ))
  )
    throw Error("请使用 HTTPS 或本机地址，地址不能包含凭据或查询参数。");
  return url;
}
export function setSession(endpoint: string, key: string) {
  session = { endpoint, key };
}
export async function requestModel(
  config: Model,
  content: string,
  key = sessionKey(config.endpoint),
) {
  const url = endpointUrl(config.endpoint);
  if (!config.model.trim()) throw Error("请先填写模型名称。");
  if (key && config.endpoint.includes(key)) throw Error("请移除地址中的密钥。");
  const res = await fetch(url, {
    method: "POST",
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(90000),
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: JSON.stringify({
      model: config.model,
      temperature: config.temperature,
      messages: [{ role: "user", content }],
    }),
  }).catch(() => {
    throw Error("连接失败或超时，请检查服务地址、跨域设置和本地网络权限。");
  });
  if (!res.ok)
    throw Error(
      "模型请求失败（HTTP " + res.status + "），请检查密钥、服务状态和限额。",
    );
  const text = (await res.json().catch(() => null))?.choices?.[0]?.message
    ?.content;
  if (typeof text !== "string") throw Error("没有收到可用的模型回复。");
  return text;
}
