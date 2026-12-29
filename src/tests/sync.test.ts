import { expect, test, vi, afterEach } from "vitest";
import { createWorkspace } from "../data/empty";
import { item } from "../models";
import {
  compare,
  merge,
  seal,
  unseal,
  previewSync,
  uploadSync,
} from "../services/sync";
const c = {
  url: "https://dav.example.org/skill.stsync",
  user: "sample",
  password: "synthetic",
  phrase: "only-for-test-1234",
};
afterEach(() => {
  vi.unstubAllGlobals();
});

test("只加密学习内容，口令错误和文件损坏时拒绝载入", async () => {
  const d = createWorkspace();
  d.settings.profile = "测试背景";
  d.items.push(item("笔记", "示例标题", { details: "测试笔记" }));
  const blob = await seal(d, c.phrase);
  expect(await blob.text()).not.toContain("测试笔记");
  const bytes = await blob.arrayBuffer();
  const plain = await unseal(bytes, c.phrase);
  expect(plain.items).toEqual(d.items);
  expect(plain).not.toHaveProperty("settings");
  await expect(unseal(bytes, c.phrase + "X")).rejects.toThrow("口令");
  new Uint8Array(bytes)[40] ^= 1;
  await expect(unseal(bytes, c.phrase)).rejects.toThrow("损坏");
});

test("保留两端独有记录，删除与编辑需要明确选择，不改变设备设置", () => {
  const d = createWorkspace(),
    note = item("笔记", "本机笔记");
  d.items.push(note, item("记录", "本机记录", { date: "2026-01-01" }));
  const other = { ...note, deleted: true };
  const p = compare(d, {
    schemaVersion: 1,
    items: [other, item("记录", "远端记录", { date: "2026-01-01" })],
    awards: {},
  });
  expect(p.conflicts).toHaveLength(1);
  expect(() => merge(d, p, new Map())).toThrow("选择");
  const merged = merge(d, p, new Map([[note.id, "remote"]]));
  expect(merged.items).toHaveLength(3);
  expect(merged.items[0].deleted).toBe(true);
  expect(d.items[0].deleted).toBe(false);
  expect(merged.settings).toEqual(d.settings);
  expect(
    compare(d, {
      schemaVersion: 1,
      items: [{ ...note, updated: 0, version: 20 }],
      awards: {},
    }).conflicts,
  ).toHaveLength(0);
});
test("无效地址、弱 ETag 和并发写入均停止，冲突覆盖前保存原密文", async () => {
  const d = createWorkspace();
  d.items.push(item("笔记", "本机"));
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  await expect(
    previewSync({ ...c, url: "http://dav.example.org/file.stsync" }, d),
  ).rejects.toThrow("HTTPS");
  expect(fetcher).not.toHaveBeenCalled();
  fetcher.mockResolvedValueOnce(
    new Response("bad", { headers: { ETag: 'W/"old"' } }),
  );
  await expect(previewSync(c, d)).rejects.toThrow("ETag");
  fetcher
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 201 }));
  await uploadSync(c, d, await previewSync(c, d), () => {});
  expect(fetcher.mock.calls[2][1].headers.get("If-None-Match")).toBe("*");
  const other = structuredClone(d);
  other.items[0].title = "远端";
  const previous = await seal(other, c.phrase);
  fetcher
    .mockResolvedValueOnce(
      new Response(previous, { headers: { ETag: '"old"' } }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 201 }))
    .mockResolvedValueOnce(new Response(null, { status: 412 }));
  const p = await previewSync(c, d);
  await expect(uploadSync(c, d, p, () => {})).rejects.toThrow("远端已变化");
  expect(await fetcher.mock.calls[4][1].body.arrayBuffer()).toEqual(
    await previous.arrayBuffer(),
  );
  expect(fetcher.mock.calls[4][1].headers.get("If-None-Match")).toBe("*");
  expect(fetcher.mock.calls[5][1].headers.get("If-Match")).toBe('"old"');
});
