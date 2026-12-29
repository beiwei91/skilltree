import {
  describeDownload,
  type TransferProgress,
} from "../services/updateProgress";
import { Channel, invoke } from "@tauri-apps/api/core";
import { Download, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { change } from "../stores";
import { checkUpdates, useUpdates } from "../stores/updates";
import { android } from "../services/files";
import { apkUrl, releasesPage } from "../services/releases";

const set = useUpdates.setState;
function dismiss() {
  set({ prompt: false });
}

export function UpdatePrompt() {
  const { release, prompt, version } = useUpdates();
  const [transfer, setTransfer] = useState<TransferProgress | null>(null);
  const [error, setError] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const check = () => {
      if (!document.hidden && navigator.onLine) void checkUpdates(true);
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    const timer = window.setInterval(check, 6 * 3600000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!prompt) return;
    const show = () => {
      if (prompt && !document.hidden && !dialog.current?.open)
        dialog.current?.showModal();
    };
    show();
    document.addEventListener("visibilitychange", show);
    return () => document.removeEventListener("visibilitychange", show);
  }, [prompt]);

  function closePrompt() {
    if (error) set({ release: null });
    setError("");
    dismiss();
  }
  async function install() {
    if (
      !release ||
      android ||
      !confirm(
        "将下载并安装 SkillTree " +
          release.version +
          "，完成后自动重启。请先保存编辑内容并关闭其他 SkillTree 窗口。继续吗？",
      )
    )
      return;
    set({ busy: true });
    setTransfer({});
    try {
      if (!(await change(() => {}, "桌面更新前")))
        throw Error("无法保存更新前的副本，已取消安装。请检查磁盘空间。");
      const progress = new Channel<TransferProgress>();
      progress.onmessage = setTransfer;
      await invoke("install_update", { version: release.version, progress });
      set({ message: "安装程序已启动", prompt: false, release: null });
    } catch (e) {
      setError(String(e));
      set({ message: String(e) });
    } finally {
      setTransfer(null);
      set({ busy: false });
    }
  }

  if (!prompt || !release) return null;
  return (
    <dialog
      className="update-dialog"
      ref={dialog}
      aria-labelledby="update-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!transfer) closePrompt();
      }}
      onClose={closePrompt}
    >
      {transfer ? (
        <>
          <h2 id="update-title">正在更新 SkillTree</h2>
          <p role="status">{describeDownload(transfer)}</p>
          <progress
            aria-label="正在更新"
            max={transfer.total || 1}
            value={transfer.total ? transfer.bytes : undefined}
          />
          <small>请保持应用打开，安装完成后会自动重启。</small>
        </>
      ) : (
        <>
          <h2 id="update-title">发现新版本 {release.version}</h2>
          <small>
            {android ? "Android" : "Windows"} · 当前版本 {version}
          </small>
          {release.notes && <p className="release-notes">{release.notes}</p>}
          <p>
            {android
              ? "将用浏览器下载 APK。请打开安装包覆盖安装，保留原应用和学习记录。"
              : "更新前会保存本地快照。请先保存编辑，安装完成后应用会重启。"}
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="row between wrap">
            <button onClick={closePrompt}>{error ? "关闭" : "稍后再说"}</button>
            {android ? (
              <a
                className="primary"
                href={apkUrl(release.version)}
                onClick={dismiss}
              >
                <Download />
                下载 APK
              </a>
            ) : (
              !error && (
                <button className="primary" onClick={install}>
                  <Download />
                  下载并安装 {release.version}
                </button>
              )
            )}
          </div>
        </>
      )}
    </dialog>
  );
}

export function DesktopUpdate() {
  const { version, busy, message, release } = useUpdates();
  return (
    <section className="update-strip" aria-label="软件更新">
      <button className="plain" disabled={busy} onClick={() => checkUpdates()}>
        <RefreshCw />
        检查更新
      </button>
      <details
        key={message}
        open={!!message && !busy && !release && message !== "已是最新版本"}
      >
        <summary>软件更新 {version && <small>v{version}</small>}</summary>
        <div className="row between wrap">
          <small>启动时检查，确认后下载。</small>
          {android ? (
            <a className="plain" href={releasesPage}>
              去 GitHub 手动下载 ↗
            </a>
          ) : (
            <button
              className="plain"
              disabled={busy}
              onClick={() =>
                invoke("open_releases").catch((e) =>
                  set({ message: String(e) }),
                )
              }
            >
              去 GitHub 手动下载 ↗
            </button>
          )}
        </div>
      </details>
      {message && !release && <small role="status">{message}</small>}
      {release && (
        <button
          className="primary"
          disabled={busy}
          onClick={() => set({ prompt: true })}
        >
          查看更新 {release.version}
        </button>
      )}
    </section>
  );
}
