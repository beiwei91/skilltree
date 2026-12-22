import { getVersion } from "@tauri-apps/api/app";
import {
  describeDownload,
  type TransferProgress,
} from "../services/updateProgress";
import { Channel, invoke } from "@tauri-apps/api/core";
import { Download, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { change } from "../stores";

type Release = { version: string; notes?: string };
export function DesktopUpdate() {
  const [version, setVersion] = useState("");
  const [release, setRelease] = useState<Release | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [transfer, setTransfer] = useState<TransferProgress>({});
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
      const progress = new Channel<{ attempt: number; api: boolean }>();
      progress.onmessage = ({ attempt, api }) =>
        setMessage(
          attempt
            ? `正在第 ${attempt}/3 次重试，${api ? "使用 GitHub 备用通道" : "重新连接 GitHub"}…`
            : "正在检查新版本…",
        );
      const next = await invoke<Release | null>("check_update", { progress });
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
    setTransfer({});
    dialog.current?.showModal();
    try {
      if (!(await change(() => {}, "桌面更新前")))
        throw Error("无法保存更新前的副本，已取消安装。请检查磁盘空间。");
      const progress = new Channel<TransferProgress>();
      progress.onmessage = setTransfer;
      await invoke("install_update", { version: release.version, progress });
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
          软件更新 <span className="badge">当前版本 {version}</span>
        </h2>
        <button className="soft" disabled={busy || !version} onClick={check}>
          <RefreshCw />
          检查更新
        </button>
      </div>
      <div className="row between wrap">
        <small>
          确认更新后，应用会先保存一份本地副本，安装完成后自动重启。
        </small>
        <button
          className="plain"
          disabled={busy}
          onClick={() =>
            invoke("open_releases").catch((e) => setMessage(String(e)))
          }
        >
          去 GitHub 手动下载 ↗
        </button>
      </div>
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
        <p role="status">{describeDownload(transfer)}</p>
        <progress
          aria-label="正在更新"
          max={transfer.total || 1}
          value={transfer.total ? transfer.bytes : undefined}
        />
        <small>请保持应用打开，安装完成后会自动重启。</small>
      </dialog>
    </section>
  );
}
