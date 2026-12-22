export type TransferProgress = {
  attempt?: number;
  bytes?: number;
  total?: number;
  speed?: number;
  verifying?: boolean;
};

export function describeDownload(p: TransferProgress) {
  if (p.verifying) return "下载完成，正在检查安装包的签名和版本…";
  if (p.bytes === undefined) return "正在保存更新前的本地副本…";
  const mb = (n: number) => (n / 1048576).toFixed(2) + " MB";
  const retry = p.attempt ? `第 ${p.attempt}/3 次重试 · ` : "";
  const size = p.total
    ? `${mb(p.bytes)} / ${mb(p.total)}（${Math.floor((100 * p.bytes) / p.total)}%）`
    : mb(p.bytes);
  const speed = p.speed
    ? " · 平均 " +
      (p.speed < 1048576 ? Math.round(p.speed / 1024) + " KB" : mb(p.speed)) +
      "/秒"
    : "";
  return retry + "已下载 " + size + speed;
}
