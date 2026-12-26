import { expect, test } from "vitest";
import { saveDocument } from "../services/files";

test("Android 分块导出在系统确认保存后才成功，取消不计入备份", async () => {
  const { port1, port2 } = new MessageChannel();
  const blob = new Blob(["测试内容".repeat(12000)]);
  const chunks: Buffer[] = [];
  try {
    port2.onmessage = ({ data }) => {
      if (data === "cancel.json") return port2.postMessage("cancel");
      if (data === "") return port2.postMessage("saved");
      if (data !== "test.json") chunks.push(Buffer.from(data, "base64"));
      port2.postMessage("next");
    };
    expect(await saveDocument(port1, "cancel.json", blob)).toBe(false);
    expect(await saveDocument(port1, "test.json", blob)).toBe(true);
    expect(chunks.length).toBeGreaterThan(1);
    expect(
      Buffer.concat(chunks).equals(Buffer.from(await blob.arrayBuffer())),
    ).toBe(true);
  } finally {
    port1.close();
    port2.close();
  }
});
