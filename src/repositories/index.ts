import { sqlite } from "./sqlite";
import Dexie from "dexie";
import { validate, type Data, metadata } from "../models";
type Row = { id: string; rev: number; data: Data };
export type Snapshot = ReturnType<typeof metadata> & {
  data: Data;
  label: string;
};
export interface Repository {
  read(): Promise<Row | undefined>;
  write(data: Data, rev: number, label?: string, initial?: Data): Promise<void>;
  history(): Promise<Snapshot[]>;
}
function browserRepository() {
  const db = new Dexie("SkillTree");
  db.version(1).stores({ current: "id" });
  db.version(2)
    .stores({ current: "id", history: "id,created" })
    .upgrade(async (tx) => {
      const old = await tx.table("current").get("local");
      if (old)
        await tx
          .table("history")
          .put({ ...metadata(), data: old.data, label: "升级前" });
    });
  const current = db.table<Row, string>("current"),
    history = db.table<Snapshot, string>("history");
  const web: Repository = {
    read: () => current.get("local"),
    history: () => history.orderBy("created").reverse().toArray(),
    async write(data, rev, label, initial) {
      await db.transaction("rw", current, history, async () => {
        const old = await current.get("local");
        if ((old?.rev ?? 0) !== rev)
          throw Error("其他标签页已修改数据，已重新载入，请重试");
        const latest = await history.orderBy("created").last();
        const before = old?.data ?? (label ? initial : undefined);
        if (
          before &&
          (label || !latest || Date.now() - latest.created > 86400000)
        ) {
          await history.put({
            ...metadata(),
            label: label || "自动快照",
            data: before,
          });
          const stale = await history
            .orderBy("created")
            .reverse()
            .offset(40)
            .primaryKeys();
          await history.bulkDelete(stale);
        }
        await current.put({ id: "local", rev: rev + 1, data: validate(data) });
      });
    },
  };
  return web;
}
export const desktop = import.meta.env.MODE === "desktop";
export const repo = desktop ? sqlite : browserRepository();
