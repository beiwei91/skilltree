import {
  completionBlock,
  availableSkills,
  readySkill,
  skillTaskType,
} from "../services/study";
import { create } from "zustand";
import { repo } from "../repositories";
import { initialPlan } from "../repositories/initial";
import {
  type Data,
  type Item,
  validate,
  canPlan,
  find,
  today,
  item,
  metadata,
} from "../models";
import { createWorkspace } from "../data/empty";
type Store = {
  d: Data;
  ready: boolean;
  first: boolean;
  page: number;
  edit?: Item;
  notice: string;
  rev: number;
  fatal: string;
  focusId: string;
  routeDraft?: string;
};
export const useApp = create<Store>(() => ({
  d: createWorkspace(),
  ready: false,
  first: true,
  page: 0,
  notice: "",
  rev: 0,
  fatal: "",
  focusId: "",
}));
export const set = useApp.setState,
  get = useApp.getState;
export function go(page: number, focusId = "", routeDraft?: string) {
  set({ page, focusId, routeDraft, edit: undefined, notice: "" });
  window.scrollTo(0, 0);
}
let timeout: number;
export function toast(message: unknown) {
  set({ notice: String(message).slice(0, 240) });
  clearTimeout(timeout);
  timeout = window.setTimeout(() => set({ notice: "" }), 3600);
}
const channel =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("skills")
    : null;
let queue = Promise.resolve();
export async function load() {
  try {
    const row = await repo.read();
    if (row && row.rev >= get().rev)
      set({ d: validate(row.data), rev: row.rev, first: false });
    else if (!row && !get().ready) {
      try {
        const initial = await initialPlan();
        // 读取文件期间，其他标签页可能已经完成了初始化。
        if (initial && get().rev === 0) set({ d: initial });
      } catch {
        toast("本地初始计划暂时不可用。请检查文件或从设置导入备份。");
      }
    }
    set({ ready: true });
  } catch (e) {
    set({ fatal: "本地数据库读取失败，已停止写入。" + e });
  }
}
if (channel) channel.onmessage = () => queue.then(load);
export function change(fn: (d: Data) => void, label?: string) {
  const run = queue
    .then(async () => {
      const { d, rev } = get(),
        next = structuredClone(d);
      fn(next);
      const old = new Map(d.items.map((i) => [i.id, i]));
      for (const i of [
        ...next.items,
        next.settings,
        next.pet,
        ...(next.timer ? [next.timer] : []),
      ]) {
        const before =
          old.get(i.id) ||
          [d.settings, d.pet, d.timer].find((x) => x?.id === i.id);
        if (before && JSON.stringify(i) !== JSON.stringify(before)) {
          i.version = before.version + 1;
          i.updated = Date.now();
        }
      }
      await repo.write(next, rev, label, d);
      set({ d: next, rev: rev + 1, first: false });
      channel?.postMessage(rev + 1);
      return true;
    })
    .catch(async (e) => {
      toast(e);
      await load();
      return false;
    });
  queue = run.then(() => {});
  return run;
}
export function award(d: Data, i: Item) {
  if (!d.settings.pet || Object.hasOwn(d.pet.awards, i.id)) return;
  const xp =
    i.kind === "记录"
      ? i.minutes
      : i.kind === "节点" && i.status === "已掌握"
        ? 30
        : i.done
          ? i.kind === "里程碑"
            ? 50
            : i.kind === "任务"
              ? 5
              : 0
          : 0;
  if (xp) d.pet.awards[i.id] = [xp, i.reward];
}
export function put(d: Data, i: Item) {
  const old = find(d, i.id);
  if (old && old.version !== i.version) throw Error("内容已更新，请重新打开");
  const v = { ...i };
  if (
    v.kind === "任务" &&
    v.done &&
    !old?.done &&
    v.deps.some((id) => !find(d, id)?.done)
  )
    throw Error("请先完成前置任务");
  if (v.kind === "任务" && v.node) v.route = find(d, v.node)?.route || v.route;
  if (v.kind === "节点" && v.status === "已掌握") {
    v.progress = 100;
    v.finished ||= today(d.settings.zone);
  }
  if (v.kind === "节点" && v.status !== "已掌握" && old?.status === "已掌握") {
    v.finished = "";
    if (v.progress === 100) v.progress = 0;
  }
  if (v.kind === "节点" && v.status === "学习中")
    v.start ||= today(d.settings.zone);
  if (v.kind === "任务" || v.kind === "里程碑")
    v.finished = v.done ? v.finished || today(d.settings.zone) : "";
  if (old) Object.assign(old, v);
  else d.items.push(v);
  award(d, v);
}
export function completeSkill(d: Data, node: Item) {
  const current = find(d, node.id);
  if (!current || current.version !== node.version)
    throw Error("节点已更新，请重新选择");
  const reason = completionBlock(d, current);
  if (reason) throw Error(reason);
  put(d, { ...current, status: "已掌握" });
}

export function planSkill(node: Item, date: string) {
  return change((d) => {
    const current = availableSkills(d).find((n) => n.id === node.id);
    if (!current || current.version !== node.version)
      throw Error("节点已变更或已安排，请重新选择");
    put(
      d,
      item("任务", current.title, {
        type: skillTaskType,
        node: current.id,
        date,
        category: current.category,
        minutes: current.minutes || 30,
      }),
    );
  }, "任务变更前").then((ok) => {
    if (ok) toast("已加入学习计划 · " + date);
    return ok;
  });
}

// 仅手动完成自选任务时联动，导入和普通练习沿用原有行为。
export function saveItem(d: Data, i: Item) {
  const previous = find(d, i.id);
  if (
    i.kind === "任务" &&
    (!previous ||
      previous.node !== i.node ||
      previous.route !== i.route ||
      previous.date !== i.date) &&
    !canPlan(d, i)
  )
    throw Error("这条路线已暂停或锁定，暂时不能安排任务。");
  const completing =
    i.kind === "任务" &&
    i.type === skillTaskType &&
    i.done &&
    !i.deleted &&
    find(d, i.id)?.done === false;
  put(d, i);
  const node = completing && find(d, i.node);
  if (node && readySkill(d, node)) put(d, { ...node, status: "已掌握" });
}
export function save(i: Item) {
  return change(
    (d) => saveItem(d, i),
    i.kind === "路线"
      ? "路线调整前"
      : i.kind === "任务" && find(get().d, i.id)?.date !== i.date
        ? "任务变更前"
        : undefined,
  );
}
export function toggle(i: Item) {
  return save({ ...i, done: !i.done }).then((ok) => {
    if (ok && !i.done)
      toast(
        i.kind === "里程碑" && i.reward && get().d.settings.pet
          ? "里程碑完成 · 获得 " + i.reward
          : "✓ 已完成 · 又向目标近了一步",
      );
  });
}
export function start(
  i?: Item,
  limit = 25,
  rest = 5,
  links?: Partial<Pick<Item, "task" | "project" | "node">>,
) {
  if (get().d.timer) {
    go(4);
    return;
  }
  return change((d) => {
    if (d.timer) throw Error("已有计时");
    const task = i?.kind === "任务" ? i.id : "",
      node = i?.kind === "节点" ? i.id : i?.node || "",
      project =
        i?.kind === "项目" ? i.id : i?.project || find(d, node)?.project || "";
    d.timer = {
      ...metadata(),
      task,
      node,
      project,
      since: Date.now(),
      elapsed: 0,
      limit: limit * 60000,
      rest: rest * 60000,
      break: false,
      ...links,
    };
    const skill = find(d, d.timer.node);
    if (skill && skill.status === "可以学习") {
      skill.status = "学习中";
      skill.start = today(d.settings.zone);
    }
  }).then((ok) => {
    if (ok) go(4);
  });
}
export const add = (kind: Item["kind"], props: Partial<Item> = {}) =>
  set({
    edit: item(kind, "", { date: today(get().d.settings.zone), ...props }),
  });
