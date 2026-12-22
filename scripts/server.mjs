import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
const lan = process.argv.includes("--lan");
const url = "http://localhost:4173/";
const root = path.resolve("dist");
const types = {
  ".js": "text/javascript",
  ".html": "text/html",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
};
function open() {
  console.log("技能树已启动", url, " 请保留此窗口，按 Ctrl+C 退出。");
  if (!process.env.NO_OPEN)
    execFile("rundll32.exe", ["url.dll,FileProtocolHandler", url], (err) => {
      if (err) console.log("请手动访问", url);
    });
}
const server = http.createServer((req, res) => {
  // 仅本机同源页面可读取固定的初始化文件。不提供目录访问、写入或跨域接口。
  if (req.url === "/__skilltree/initial-plan") {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (
      lan ||
      req.method !== "POST" ||
      req.socket.remoteAddress !== "127.0.0.1" ||
      req.headers.host !== new URL(url).host ||
      req.headers.origin !== new URL(url).origin ||
      req.headers["sec-fetch-site"] !== "same-origin" ||
      req.headers["x-skilltree-init"] !== "1"
    ) {
      res.writeHead(404).end();
      return;
    }
    try {
      const file = path.resolve("local-data", "plan.json");
      const info = fs.lstatSync(file);
      if (!info.isFile() || info.size > 20_000_000) throw Error();
      const json = fs.readFileSync(file);
      res
        .writeHead(200, {
          "Content-Type": "application/json",
          "X-Content-Type-Options": "nosniff",
        })
        .end(json);
    } catch (error) {
      res.writeHead(error.code === "ENOENT" ? 404 : 422).end();
    }
    return;
  }
  try {
    const name = decodeURIComponent(new URL(req.url, url).pathname);
    const file = path.resolve(
      root,
      "." + (name === "/" ? "/index.html" : name),
    );
    if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile())
      throw Error();
    res.writeHead(200, {
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "X-SkillTree": "1",
    });
    fs.createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
server.on("error", async (err) => {
  if (err.code === "EADDRINUSE" && !lan)
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(2000),
        redirect: "error",
      });
      if (response.headers.get("X-SkillTree") === "1") {
        open();
        return;
      }
    } catch {}
  console.error(
    "无法启动：",
    err.message,
    "请关闭占用 4173 端口的程序或已有窗口后重试。为保持数据地址一致，不自动切换端口。",
  );
  process.exitCode = 1;
});
server.listen(4173, lan ? "0.0.0.0" : "127.0.0.1", () => {
  open();
  if (lan)
    for (const address of Object.values(os.networkInterfaces()).flat())
      if (address.family === "IPv4" && !address.internal)
        console.log("局域网地址 http://" + address.address + ":4173/");
});
