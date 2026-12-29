import { z } from "zod";
import { backup, validate, type Data, type Item } from "../models";
import { createWorkspace } from "../data/empty";

export type Connection = {
  url: string;
  user: string;
  password: string;
  phrase: string;
};
const payload = backup
  .pick({ schemaVersion: true, items: true })
  .extend({ awards: backup.shape.pet.shape.awards });
type Shared = z.infer<typeof payload>;
const encoder = new TextEncoder();
const maxSize = 20 * 1024 * 1024;
const magic = encoder.encode("ST01");
function shared(d: Data): Shared {
  return { schemaVersion: 1, items: d.items, awards: d.pet.awards };
}

async function derive(phrase: string, salt: Uint8Array<ArrayBuffer>) {
  if (phrase.length < 12) throw Error("请使用至少 12 位的独立加密口令。");
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(phrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, hash: "SHA-256", iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function seal(d: Data, phrase: string) {
  const bytes = encoder.encode(JSON.stringify(shared(validate(d))));
  if (bytes.length + 48 > maxSize)
    throw Error("同步文件超过 20 MB，请使用完整备份。");
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: magic },
    await derive(phrase, salt),
    bytes,
  );
  return new Blob([magic, salt, iv, cipher], {
    type: "application/octet-stream",
  });
}

export async function unseal(bytes: ArrayBuffer, phrase: string) {
  const view = new Uint8Array(bytes);
  if (
    bytes.byteLength > maxSize ||
    bytes.byteLength < 48 ||
    magic.some((b, i) => b !== view[i])
  )
    throw Error("文件格式或大小不符合要求。");
  const key = await derive(phrase, view.slice(4, 20));
  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: view.slice(20, 32), additionalData: magic },
      key,
      view.slice(32),
    );
    const data = payload.parse(JSON.parse(new TextDecoder().decode(decrypted)));
    const d = createWorkspace();
    d.items = data.items;
    d.pet.awards = data.awards;
    return shared(validate(d));
  } catch {
    throw Error("口令不匹配或同步文件损坏，已停止。");
  }
}

function endpoint(c: Connection) {
  let url: URL;
  try {
    url = new URL(c.url);
  } catch {
    throw Error("请填写完整的 HTTPS 文件地址。");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !url.pathname.endsWith(".stsync")
  )
    throw Error("请使用不含账号和参数的 HTTPS 文件地址，以 .stsync 结尾。");
  if (
    !c.user ||
    c.user.includes(":") ||
    !c.password ||
    c.phrase === c.password ||
    c.phrase.length < 12
  )
    throw Error("请填写账号、应用密码和独立的加密口令（至少 12 位）。");
  if (!globalThis.crypto?.subtle)
    throw Error("当前环境无法加密，请使用客户端或 HTTPS。");
  return url.href;
}

async function request(c: Connection, suffix = "", body?: Blob, etag?: string) {
  const url = endpoint(c) + suffix;
  const headers = new Headers();
  headers.set(
    "Authorization",
    "Basic " +
      btoa(
        Array.from(encoder.encode(c.user + ":" + c.password), (n) =>
          String.fromCharCode(n),
        ).join(""),
      ),
  );
  if (body) headers.set(etag ? "If-Match" : "If-None-Match", etag || "*");
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, {
      method: body ? "PUT" : "GET",
      body,
      headers,
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    });
    if (!body && response.status === 404) return;
    if (response.status === 412) throw Error("远端已变化，请重新预览。");
    if (!response.ok)
      throw Error(
        "WebDAV 返回 " + response.status + "，请检查地址和读写权限。",
      );
    if (body) return;
    const tag = response.headers.get("ETag");
    if (!tag || !/^"[^"]+"$/.test(tag))
      throw Error("服务器未提供强 ETag，已停止。请检查跨域设置。");
    if (
      Number(response.headers.get("Content-Length")) > maxSize ||
      !response.body
    )
      throw Error("同步文件为空或过大。");
    const stream = response.body.getReader(),
      chunks: Uint8Array<ArrayBuffer>[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await stream.read();
      if (done) break;
      if ((size += value.length) > maxSize) {
        controller.abort();
        throw Error("文件超过 20 MB。");
      }
      chunks.push(value.slice());
    }
    return {
      etag: tag,
      original: new Blob(chunks, { type: "application/octet-stream" }),
    };
  } catch (e) {
    if (e instanceof TypeError || e instanceof DOMException)
      throw Error("连接失败，请检查网络、WebDAV 地址和跨域设置。");
    throw e;
  } finally {
    clearTimeout(id);
  }
}

export function compare(local: Data, remote: Shared) {
  const left = new Map(local.items.map((i) => [i.id, i])),
    right = new Map(remote.items.map((i) => [i.id, i]));
  const conflicts: { local: Item; remote: Item }[] = [];
  const additions: Item[] = [];
  const same = (i: Item) => JSON.stringify({ ...i, updated: 0, version: 0 });
  for (const item of remote.items) {
    const old = left.get(item.id);
    if (!old) additions.push(item);
    else if (old.kind !== item.kind)
      throw Error("两端存在同 ID 不同类型的数据，已停止。");
    else if (
      same(old) !== same(item) ||
      (JSON.stringify(local.pet.awards[item.id]) !==
        JSON.stringify(remote.awards[item.id]) &&
        Object.hasOwn(local.pet.awards, item.id) &&
        Object.hasOwn(remote.awards, item.id))
    )
      conflicts.push({ local: old, remote: item });
  }
  const uploads = local.items.filter((i) => !right.has(i.id));
  return { additions, uploads, conflicts, remote };
}
export async function previewSync(c: Connection, local: Data) {
  if (local.timer) throw Error("请先结束当前计时。");
  const file = await request(c);
  const remote = file
    ? await unseal(await file.original.arrayBuffer(), c.phrase)
    : shared(createWorkspace());
  return { file, ...compare(validate(local), remote) };
}
export type Preview = Awaited<ReturnType<typeof previewSync>>;
export type Picks = Map<string, "local" | "remote">;

export function merge(
  local: Data,
  p: ReturnType<typeof compare>,
  picks: Picks,
) {
  if (local.timer) throw Error("请先结束当前计时。");
  const chosen = new Map<string, Item>();
  const awards = { ...p.remote.awards, ...local.pet.awards };
  for (const pair of p.conflicts) {
    const id = pair.local.id,
      side = picks.get(id);
    if (!side) throw Error("请逐项选择保留的版本。");
    chosen.set(id, pair[side]);
    if (side === "remote" && Object.hasOwn(p.remote.awards, id))
      awards[id] = p.remote.awards[id];
  }
  const items = local.items
    .map((i) => chosen.get(i.id) || i)
    .concat(p.additions);
  return validate({ ...local, items, pet: { ...local.pet, awards } });
}

export async function uploadSync(
  c: Connection,
  d: Data,
  p: Preview,
  check: () => void,
) {
  const body = await seal(d, c.phrase);
  check();
  // Preserve the complete previous ciphertext before replacing a conflicting file.
  if (p.file && p.conflicts.length) {
    await request(c, "." + crypto.randomUUID() + ".stsync", p.file.original);
    check();
  }
  await request(c, "", body, p.file?.etag);
}
