import { useState } from "react";
import { z } from "zod";
import {
  fields,
  active,
  kinds,
  find,
  validate,
  type Item,
  type Kind,
  type Data,
  today,
} from "../models";
import { json } from "../services/files";
import { useApp, change, toast } from "../stores";
const bundle = z.strictObject({
  schemaVersion: z.literal(1),
  items: z.array(fields).max(15000),
});
function merge(d: Data, rows: Item[]) {
  for (const row of rows) {
    const old = find(d, row.id);
    if (old) {
      if (old.kind !== row.kind || old.deleted)
        throw Error("ID 类型冲突或已在回收站：" + row.title);
      Object.assign(old, row);
    } else d.items.push(row);
  }
  validate(d);
}
export function Transfer() {
  const { d, rev } = useApp();
  const [selected, s] = useState<Kind[]>(["笔记", "资料"]),
    [incoming, p] = useState<{ rev: number; items: Item[] }>();
  async function read(file?: File) {
    p(undefined);
    if (!file) return;
    try {
      if (file.size > 20000000) throw Error("文件不能超过 20 MB");
      const data = bundle.parse(JSON.parse(await file.text()));
      const items = data.items.filter(
        (i) => !i.deleted && selected.includes(i.kind),
      );
      if (
        !items.length ||
        new Set(items.map((i) => i.id)).size !== items.length
      )
        throw Error("未选中有效条目或 ID 重复");
      merge(structuredClone(d), items);
      p({ items, rev });
    } catch (e) {
      toast("请检查文件格式或关联数据是否齐全。" + e);
    }
  }
  return (
    <details>
      <summary>选择性导入与导出</summary>
      <p>
        在两端选择所需类型。此处使用专用数据包，已有同 ID
        条目将被覆盖。跨设备请勾选所依赖的类型，缺少关联时将拒绝导入。
      </p>
      <div className="row wrap">
        {kinds.map((k) => (
          <label key={k} className="row">
            <input
              type="checkbox"
              checked={selected.includes(k)}
              onChange={(e) => {
                p(undefined);
                s(
                  e.target.checked
                    ? [...selected, k]
                    : selected.filter((n) => n !== k),
                );
              }}
            />
            {k}
          </label>
        ))}
      </div>
      <div className="row wrap my-4">
        <button
          disabled={!selected.length}
          onClick={() =>
            json("分类数据-" + today(), {
              schemaVersion: 1,
              items: selected.flatMap((k) => active(d, k)),
            })
          }
        >
          导出选中类型
        </button>
        <label className="button">
          读取分类数据包
          <input
            type="file"
            hidden
            accept=".json"
            onChange={(e) => {
              read(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      {incoming && (
        <>
          <div className="choices">
            {incoming.items.map((i) => (
              <p key={i.id}>
                {find(d, i.id) ? "覆盖" : "新增"} · {i.kind} · {i.title}
              </p>
            ))}
          </div>
          <button
            disabled={rev !== incoming.rev}
            onClick={() => {
              if (confirm("确认合并以上数据？"))
                change((x) => merge(x, incoming.items), "分类导入前").then(
                  (ok) => {
                    if (ok) {
                      p(undefined);
                      toast("已导入");
                    }
                  },
                );
            }}
          >
            确认合并 {incoming.items.length} 项
          </button>
        </>
      )}
    </details>
  );
}
