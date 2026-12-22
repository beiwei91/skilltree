import { expect, test } from "vitest";
import { describeDownload } from "../services/updateProgress";
test("下载进度显示已传大小、百分比和平均速度", () => {
  const text = describeDownload({
    bytes: 1048576,
    total: 2097152,
    speed: 524288,
  });
  expect(text).toContain("1.00 MB / 2.00 MB（50%）");
  expect(text).toContain("512 KB/秒");
});
test("未知文件大小不虚构百分比，重试与验证分别提示", () => {
  expect(describeDownload({ attempt: 2, bytes: 0 })).toBe(
    "第 2/3 次重试 · 已下载 0.00 MB",
  );
  expect(describeDownload({ verifying: true })).toContain("签名和版本");
});
