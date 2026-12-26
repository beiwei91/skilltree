import { expect, test } from "vitest";
import { androidRelease, apkUrl, newer } from "../services/releases";

function entry(version: string) {
  return {
    tag_name: "android-v" + version,
    draft: false,
    prerelease: false,
    body: "更新说明",
    assets: [{ state: "uploaded", browser_download_url: apkUrl(version) }],
  };
}

test("只选择已上传、属于本仓库且版本更高的 Android 正式包", () => {
  const releases = [
    { ...entry("8.0.0"), tag_name: "v8.0.0" },
    { ...entry("7.0.0"), draft: true },
    { ...entry("6.0.0"), prerelease: true },
    {
      ...entry("5.0.0"),
      assets: [
        {
          state: "uploaded",
          browser_download_url: "https://example.org/app.apk",
        },
      ],
    },
    { ...entry("4.0.0"), assets: entry("4.0.1").assets },
    entry("2.10.0"),
    entry("2.9.8"),
    entry("2.1.4"),
  ];
  expect(androidRelease(releases, "2.9.9")).toEqual({
    version: "2.10.0",
    notes: "更新说明",
  });
  expect(androidRelease(releases, "2.10.0")).toBeNull();
  expect(androidRelease(releases, "3.0.0")).toBeNull();
  expect(() => androidRelease({}, "2.1.4")).toThrow();
  expect(() => androidRelease([], "2.1.4")).toThrow();
  expect(newer("3.0.0-beta", "2.1.4")).toBe(false);
});
