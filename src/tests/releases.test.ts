import { expect, test, vi } from "vitest";
import {
  checkAndroid,
  androidRelease,
  apkUrl,
  newer,
} from "../services/releases";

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

test("优先版本清单，回退正式包，区分限流与离线", async () => {
  const f = vi.fn();
  vi.stubGlobal("fetch", f);
  try {
    f.mockResolvedValueOnce(new Response("2.3.0\n新功能"));
    expect(await checkAndroid("2.2.0")).toEqual({
      version: "2.3.0",
      notes: "新功能",
    });
    expect(f).toHaveBeenCalledTimes(1);
    f.mockResolvedValueOnce(new Response("bad")).mockResolvedValueOnce(
      Response.json([entry("2.3.1")]),
    );
    expect(await checkAndroid("2.2.0")).toMatchObject({ version: "2.3.1" });
    f.mockImplementation(() =>
      Promise.resolve(new Response(null, { status: 403 })),
    );
    await expect(checkAndroid("2.2.0")).rejects.toThrow("限制访问");
    vi.stubGlobal("navigator", { onLine: false });
    await expect(checkAndroid("2.2.0")).rejects.toThrow("离线");
    expect(f).toHaveBeenCalledTimes(6);
  } finally {
    vi.unstubAllGlobals();
  }
});
