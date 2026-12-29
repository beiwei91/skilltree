import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const forbidden =
  /(^|\/)(local-data|private|backups|exports|skilltree-public|dist|android-dist|desktop-dist|release|\.desktop-tools|src-tauri\/target|src-tauri\/gen|src\/data\/templates)(\/|$)|(^|\/)\.env(\.|$)|\.(?:xlsx?|zip|stsync|sqlite\d*|db|csv|bak|pem|key|jsonl|apk|idsig|jks|keystore|p12|dpapi)$/i;
const allowedJSON = new Set([
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "src-tauri/tauri.conf.json",
  "public/plan.example.json",
  "public/plan.schema.json",
]);
function check(names) {
  for (const name of names.split("\0")) {
    if (
      forbidden.test(name) ||
      (/\.json$/i.test(name) && !allowedJSON.has(name))
    ) {
      console.error("已阻止提交或推送本地数据文件：", name);
      process.exit(1);
    }
  }
}

if (process.argv[2] === "staged") {
  check(git("ls-files", "-z"));
} else if (process.argv[2] === "outgoing") {
  // 逐提交检查，防止先加入隐私文件、再删除后仍将中间历史推送出去。
  const visited = new Set();
  for (const line of readFileSync(0, "utf8").split(/\r?\n/).filter(Boolean)) {
    const [, local, , remote] = line.split(" ");
    if (/^0+$/.test(local)) continue;
    const range = /^0+$/.test(remote) ? local : remote + ".." + local;
    for (const commit of git("rev-list", range).split("\n").filter(Boolean)) {
      if (visited.has(commit)) continue;
      visited.add(commit);
      check(git("ls-tree", "-rz", "--name-only", commit));
    }
  }
} else throw Error("未知检查方式");
