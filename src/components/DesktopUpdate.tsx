import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { Download, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { change } from "../stores";

type Release = { version: string; notes?: string };
export function DesktopUpdate() {
  const [version, setVersion] = useState("");
  const [release, setRelease] = useState<Release | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    getVersion()
      .then(setVersion)
      .catch(() => setMessage("无法读取桌面版本"));
  }, []);

  async function check() {
    setBusy(true);
    setMessage("正在连接 GitHub…");
    setRelease(null);
    try {
      const next = await invoke<Release | null>("check_update");
      setRelease(next);
      setMessage(next ? "发现新版本 " + next.version : "已是最新版本");
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function install() {
    if (
      !release ||
      !confirm(
        "将下载并安装 SkillTree " +
          release.version +
          "，完成后自动重启。请先保存编辑内容并关闭其他 SkillTree 窗口。继续吗？",
      )
    )
      return;
    setBusy(true);
    dialog.current?.showModal();
    try {
      if (!(await change(() => {}, "桌面更新前")))
        throw Error("未能创建快照，已取消更新");
      await invoke("install_update", { version: release.version });
      setMessage("安装程序已启动");
    } catch (error) {
      setMessage(String(error));
    } finally {
      dialog.current?.close();
      setRelease(null);
      setBusy(false);
    }
  }
  return (
    <section className="card stack">
      <div className="row between wrap">
        <h2>
          软件更新 <span className="badge">Windows · {version}</span>
        </h2>
        <button className="soft" disabled={busy || !version} onClick={check}>
          <RefreshCw />
          检查更新
        </button>
      </div>
      <small>从 GitHub 获取正式版，安装前自动创建本地快照并校验签名。</small>
      {message && <div role="status">{message}</div>}
      {release && (
        <>
          {release.notes && (
            <p style={{ whiteSpace: "pre-wrap" }}>{release.notes}</p>
          )}
          <button className="primary" disabled={busy} onClick={install}>
            <Download />
            下载并安装 {release.version}
          </button>
        </>
      )}
      <dialog
        className="update-dialog"
        ref={dialog}
        onCancel={(e) => e.preventDefault()}
      >
        <h2>正在更新 SkillTree</h2>
        <p>正在下载并校验安装包，请保持应用打开。安装后会自动重启。</p>
        <progress aria-label="正在更新" />
      </dialog>
    </section>
  );
}
