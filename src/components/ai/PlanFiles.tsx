import { useState } from "react";
import { active } from "../../models";
import { toast, useApp } from "../../stores";
import { json } from "../../services/files";
import { example, schema, exportPlan, propose } from "../../services/plan";
import { Preview, simulate, type PreviewData } from "./Preview";
import { adviceError } from "../../services/advice";
export function PlanFiles() {
  const { d, rev } = useApp();
  const [preview, setPreview] = useState<PreviewData>();
  async function read(file?: File) {
    if (!file) return;
    setPreview(undefined);
    try {
      const input = await (
        await import("../../services/excel")
      ).readExcel(file);
      const rows = propose(d, input);
      if (!rows.length) return toast("表格没有变化。");
      setPreview(simulate(d, rows, rev));
    } catch (err) {
      toast(adviceError(err));
    }
  }
  return (
    <div className="stack">
      <h3>计划文件与表格</h3>
      <div className="row wrap">
        <button onClick={() => json("学习计划", exportPlan(d))}>
          导出计划
        </button>
        <button onClick={() => json("技能树", exportPlan(d, true))}>
          导出技能树
        </button>
        {(["任务", "记录"] as const).map((k) => (
          <button
            key={k}
            onClick={async () => {
              try {
                await (
                  await import("../../services/excel")
                ).excel(active(d, k), k);
              } catch (err) {
                toast(err);
              }
            }}
          >
            Excel 导出{k}
          </button>
        ))}
        <label className="button">
          Excel 导入任务
          <input
            type="file"
            accept=".xlsx"
            hidden
            onChange={(e) => {
              read(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        <button onClick={() => json("示例", example)}>示例 JSON</button>
        <button onClick={() => json("Schema", schema)}>完整 Schema</button>
      </div>
      <small>
        计划与技能树文件可在 AI 规划助手中选择「调整现有计划」导入。Excel
        任务请沿用导出表的列顺序。
      </small>
      {preview && (
        <Preview
          data={preview}
          rev={rev}
          back={() => setPreview(undefined)}
          done={() => setPreview(undefined)}
        />
      )}
    </div>
  );
}
