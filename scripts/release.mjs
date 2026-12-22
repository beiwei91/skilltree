import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import assert from "node:assert/strict";

const config = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const { version } = config;
assert.match(version, /^\d+\.\d+\.\d+$/);
assert.equal(JSON.parse(readFileSync("package.json", "utf8")).version, version);
const name = `SkillTree_${version}_x64-setup.exe`;
const dir = "src-tauri/target/release/bundle/nsis";
const exe = join(dir, name);
const signature = readFileSync(exe + ".sig", "utf8").trim();
const comment = Buffer.from(signature, "base64").toString().split("\n")[2];
assert.ok(comment.split("\t").includes("version:" + version), "缺少版本签名");
const notes = process.argv[2]?.trim();
assert.ok(notes, "请提供本次更新说明");
const root = "https://github.com/beiwei91/skilltree/releases/download";
const manifest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms: {
    "windows-x86_64": { signature, url: `${root}/v${version}/${name}` },
  },
};
const output = join("release", "v" + version);
mkdirSync(output, { recursive: true });
for (const suffix of ["", ".sig"])
  copyFileSync(exe + suffix, join(output, name + suffix));
writeFileSync(
  join(output, "latest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
const hash = createHash("sha256").update(readFileSync(exe)).digest("hex");
writeFileSync(join(output, "SHA256.txt"), hash + "  " + name + "\n");
console.log(output, hash);
