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

export async function checkAndroid(current: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(
      "https://api.github.com/repos/beiwei91/skilltree/releases?per_page=50",
      {
        signal: controller.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
        cache: "no-store",
      },
    );
    if (!response.ok) throw Error("GitHub 暂时不可用，请稍后再试。");
    return androidRelease(await response.json(), current);
  } finally {
    clearTimeout(timer);
  }
}
