import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

// 只查询假设路径，不创建、读取或修改个人文件。
const hidden = [
  "local-data/plan.json",
  "local-data/legacy/note.md",
  "private/settings.txt",
  "backups/snapshot.json",
  "exports/note.md",
  ".env.local",
  "plan.json",
  "tasks.xls",
  "tasks.xlsx",
  "archive.zip",
  "data/test.stsync",
  "copy/package.json",
  "copy/package-lock.json",
  "copy/tsconfig.json",
  "android-dist/index.html",
  "release.p12",
  "password.dpapi",
  "app.apk",
  "dist/index.html",
  "desktop-dist/index.html",
  "src-tauri/target/release/skilltree.exe",
  "release/SkillTree.exe",
];
const visible = [
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "src-tauri/tauri.conf.json",
  "public/plan.schema.json",
  "public/plan.example.json",
  "public/icon192.png",
  "public/icon512.png",
  "src/data/empty.ts",
];
const ignored = execFileSync(
  "git",
  ["check-ignore", "--no-index", "-z", "--stdin"],
  { input: [...hidden, ...visible].join("\0") + "\0", encoding: "utf8" },
);
assert.deepEqual(ignored.split("\0").filter(Boolean), hidden);
console.log("Git 忽略规则检查通过");
