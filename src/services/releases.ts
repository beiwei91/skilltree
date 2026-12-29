import { z } from "zod";

export type Release = { version: string; notes?: string };
export const releasesPage = "https://github.com/beiwei91/skilltree/releases";
export const apkUrl = (version: string) =>
  releasesPage +
  "/download/android-v" +
  version +
  "/SkillTree-" +
  version +
  "-android.apk";

const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
export function newer(candidate: string, current: string) {
  if (!versionPattern.test(candidate) || !versionPattern.test(current))
    return false;
  const parts = current.split(".").map(Number);
  for (const [index, n] of candidate.split(".").map(Number).entries()) {
    if (n !== parts[index]) return n > parts[index];
  }
  return false;
}

const releases = z.array(
  z.object({
    tag_name: z.string(),
    draft: z.boolean(),
    prerelease: z.boolean(),
    body: z.string().nullish(),
    assets: z.array(
      z.object({ browser_download_url: z.string(), state: z.string() }),
    ),
  }),
);

export function androidRelease(value: unknown, current: string) {
  const parsed = releases.safeParse(value);
  let best: Release | null = null;
  let valid = false;
  for (const release of parsed.data ?? []) {
    if (
      release.draft ||
      release.prerelease ||
      !release.tag_name.startsWith("android-v")
    )
      continue;
    const version = release.tag_name.slice("android-v".length);
    if (
      !versionPattern.test(version) ||
      !release.assets.some(
        (a) =>
          a.state === "uploaded" && a.browser_download_url === apkUrl(version),
      )
    )
      continue;
    valid = true;
    if (newer(version, best?.version ?? current)) {
      best = { version, notes: release.body?.trim().slice(0, 1500) };
    }
  }
  if (!valid)
    throw Error("没有找到可用的 Android 正式版，请查看 GitHub 发布页。");
  return best;
}

// Publish this pointer only after the matching APK is public.
const pointer =
  "https://raw.githubusercontent.com/beiwei91/skilltree/main/android/latest.txt";
const api =
  "https://api.github.com/repos/beiwei91/skilltree/releases?per_page=50";
async function request(url: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
    if ([403, 429].includes(response.status))
      throw Error("GitHub 限制访问，请稍后再试。");
    if (!response.ok)
      throw Error("更新服务返回 " + response.status + "，请稍后重试。");
    return await response.text();
  } catch (e) {
    if (controller.signal.aborted) throw Error("连接更新服务超时。");
    if (e instanceof TypeError) throw Error("无法连接更新服务，请检查网络。");
    throw e;
  } finally {
    clearTimeout(timeout);
  }
}

export async function checkAndroid(current: string) {
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    throw Error("当前离线，联网后可重新检查。");
  const errors: string[] = [];
  for (const url of [pointer, api, pointer]) {
    try {
      const text = await request(url);
      if (url === api) return androidRelease(JSON.parse(text), current);
      const [version, ...lines] = text.trim().split(/\r?\n/);
      if (!versionPattern.test(version)) throw Error("版本清单格式不正确。");
      return newer(version, current)
        ? { version, notes: lines.join("\n").trim().slice(0, 1500) }
        : null;
    } catch (e) {
      errors.push(
        e instanceof SyntaxError
          ? "版本清单格式不正确。"
          : (e as Error).message,
      );
    }
  }
  throw Error(
    errors[1] + (errors[1] === errors[2] ? "" : " 备用检查也未成功。"),
  );
}
