import { invoke } from "@tauri-apps/api/core";
import { metadata, validate } from "../models";
import type { Repository } from "./index";

type StoredSnapshot = {
  id: string;
  created: number;
  label: string;
  data: string;
};

// Desktop builds never fall back to browser storage on a database error.
export const sqlite: Repository = {
  async read() {
    const row = await invoke<[number, string] | null>("read_workspace");
    if (row)
      return { id: "local", rev: row[0], data: validate(JSON.parse(row[1])) };
  },
  async write(data, rev, label, initial) {
    const { id, created } = metadata();
    await invoke("write_workspace", {
      id,
      now: created,
      rev,
      label: label || null,
      data: JSON.stringify(validate(data)),
      initial:
        !rev && label && initial ? JSON.stringify(validate(initial)) : null,
    });
  },
  async history() {
    const rows = await invoke<StoredSnapshot[]>("history");
    return rows.map((r) => ({
      ...r,
      version: 1,
      updated: r.created,
      data: validate(JSON.parse(r.data)),
    }));
  },
};
