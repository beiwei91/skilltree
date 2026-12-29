import { create } from "zustand";
import { getVersion } from "@tauri-apps/api/app";
import { Channel, invoke } from "@tauri-apps/api/core";
import { checkAndroid, newer, type Release } from "../services/releases";
import { android } from "../services/files";

type Updates = {
  version: string;
  busy: boolean;
  message: string;
  release: Release | null;
  prompt: boolean;
};
export const useUpdates = create<Updates>(() => ({
  version: "",
  busy: false,
  message: "",
  release: null,
  prompt: false,
}));
const set = useUpdates.setState;
let nextCheck = 0;
let prompted = "";

export async function checkUpdates(automatic = false) {
  const state = useUpdates.getState();
  if (state.busy || state.prompt) return;
  if (automatic && Date.now() < nextCheck) return;
  set({ busy: true, message: "正在检查新版本…" });
  try {
    const version =
      state.version ||
      (android ? import.meta.env.VITE_APK_VERSION : await getVersion());
    set({ version });
    let next: Release | null;
    if (android) {
      next = await checkAndroid(version);
    } else {
      const progress = new Channel<{ attempt: number; api: boolean }>();
      progress.onmessage = ({ attempt, api }) =>
        set({
          message: attempt
            ? `正在第 ${attempt}/3 次重试，${api ? "使用 GitHub 备用通道" : "重新连接 GitHub"}…`
            : "正在检查新版本…",
        });
      next = await invoke<Release | null>("check_update", { progress });
    }
    nextCheck = Date.now() + 6 * 3600000;
    const release = next && newer(next.version, version) ? next : null;
    const prompt = !!release && (!automatic || prompted !== release.version);
    if (prompt) prompted = release.version;
    set({
      release,
      prompt,
      message: release ? "发现新版本 " + release.version : "已是最新版本",
    });
  } catch (error) {
    nextCheck = Date.now() + 5 * 60000;
    set({
      release: null,
      message:
        android && error instanceof Error ? error.message : String(error),
    });
  } finally {
    set({ busy: false });
  }
}
