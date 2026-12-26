export const android = import.meta.env.MODE === "android";
let files: MessagePort | undefined;
if (android) {
  window.addEventListener("message", (event) => {
    if (event.data === "skilltree-files" && !event.source && !files)
      files = event.ports[0];
  });
}

// Android acknowledges each write before requesting the next chunk.
export function saveDocument(port: MessagePort, name: string, blob: Blob) {
  return new Promise<boolean>((resolve) => {
    let offset = 0;
    port.onmessage = async ({ data }) => {
      if (data !== "next") {
        port.onmessage = null;
        if (data !== "saved" && data !== "cancel")
          alert("保存失败，请检查存储空间并重新导出。");
        resolve(data === "saved");
        return;
      }
      try {
        const bytes = new Uint8Array(
          await blob.slice(offset, offset + 32768).arrayBuffer(),
        );
        offset += bytes.length;
        port.postMessage(btoa(String.fromCharCode(...bytes)));
      } catch {
        port.postMessage("!");
      }
    };
    port.postMessage(name);
  });
}

export async function download(name: string, content: string | Blob) {
  const blob =
    typeof content === "string"
      ? new Blob([content], { type: "text/plain;charset=utf-8" })
      : content;
  if (android) {
    if (files && !files.onmessage) return saveDocument(files, name, blob);
    alert("文件服务正在准备或保存中，请稍后重试。");
    return false;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}
export function json(name: string, value: unknown) {
  return download(name + ".json", JSON.stringify(value, null, 2));
}
