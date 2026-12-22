import { validate, type Data } from "../models";

// 只有首次打开且数据库没有工作区时才调用。离线和静态托管无需这个接口。
export async function initialPlan(): Promise<Data | undefined> {
  if (location.origin !== "http://localhost:4173") return;
  const response = await fetch("/__skilltree/initial-plan", {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    cache: "no-store",
    headers: { "X-SkillTree-Init": "1" },
    signal: AbortSignal.timeout(4000),
  });
  if (response.status === 404) return;
  if (!response.ok) throw Error("无法读取本地初始计划");
  return validate(await response.json());
}
