import { useState, useEffect, useRef } from "react";
import {
  Network,
  CalendarPlus,
  SlidersHorizontal,
  Check,
  ArrowRight,
  Copy,
  FileUp,
  ShieldCheck,
  Settings,
  Send,
  ChevronLeft,
  Sparkles,
  FolderOpen,
} from "lucide-react";
import { active, canPlan, today } from "../models";
import { useApp, go, toast } from "../stores";
import {
  adviceError,
  defaultsFor,
  makePrompt,
  readReply,
  review,
  type Intent,
  type Options,
} from "../services/advice";
import { requestModel } from "../services/model";
import { shift } from "../services/scheduler";
import { Preview, simulate, type PreviewData } from "../components/ai/Preview";
import "../assistant.css";

const modes = {
  create: {
    icon: Network,
    title: "创建学习路线",
    desc: "列出需要学的技能，标明哪些要先学",
    question: "你想学会什么？",
    example:
      "我想从零学会网页设计。分成 3 个阶段，列出并行分支、前置知识和每个技能的验收标准。",
  },
  schedule: {
    icon: CalendarPlus,
    title: "生成学习计划",
    desc: "把技能拆成每天能完成的练习",
    question: "这段时间想完成什么？",
    example:
      "优先练习可以学习的技能，每天安排一次动手实践，写清完成标准，保留休息日。",
  },
  adjust: {
    icon: SlidersHorizontal,
    title: "调整现有计划",
    desc: "修改学习时间、任务优先级或技能的学习顺序",
    question: "你想调整哪些内容？",
    example:
      "把本周未完成的练习移到接下来有空的学习日。保留固定任务，不增加每天的学习时间。",
  },
};
const steps = ["描述需求", "获取建议", "查看变化", "完成"];
export function Assistant() {
  return <Planner />;
}
export function Planner({
  scope,
}: {
  scope?: { route: string; node?: string; close: () => void };
}) {
  const { d, rev, routeDraft, focusId } = useApp();
  const scheduleRoute = active(d, "路线").find(
    (i) => "schedule:" + i.id === focusId,
  );
  const selectedRoute = active(d, "路线").find((i) => i.id === focusId);
  const selectedGoal = active(d, "目标").find((i) => i.id === focusId);
  const date = today(d.settings.zone);
  const [options, setOptions] = useState<Options>(() => ({
    ...defaultsFor(
      scope
        ? "adjust"
        : scheduleRoute
          ? "schedule"
          : selectedRoute
            ? "adjust"
            : "create",
      date,
    ),
    node: scope?.node,
    route: scope?.route || scheduleRoute?.id || selectedRoute?.id || "",
    goalMode: !scope && (!!selectedGoal || focusId === "new-goal"),
    goalId: selectedGoal?.id,
  }));
  const [request, setRequest] = useState(scope ? "" : (routeDraft ?? "")),
    [raw, setRaw] = useState(""),
    [error, setError] = useState("");
  const [step, setStep] = useState(0),
    [busy, setBusy] = useState(false),
    [fallback, setFallback] = useState("");
  const [data, setData] = useState<PreviewData>();
  const [choices, choose] = useState<{ text: string; excluded: string[] }>();
  const top = useRef<HTMLDivElement>(null);
  const mode = modes[options.intent],
    schedule = options.intent === "schedule",
    adjust = options.intent === "adjust";
  const configured = !!(d.settings.endpoint && d.settings.model);
  const end = options.start ? shift(options.start, options.days - 1) : "";
  useEffect(() => {
    if (scope) top.current?.closest("dialog")?.scrollTo(0, 0);
    else top.current?.scrollIntoView({ block: "start" });
  }, [step]);
  function reset(intent: Intent) {
    setOptions(defaultsFor(intent, date));
    setRequest("");
    setRaw("");
    setError("");
    setData(undefined);
    setStep(0);
    setFallback("");
  }
  function update(p: Partial<Options>) {
    setOptions({ ...options, ...p });
    setFallback("");
    setError("");
  }
  function preview(text: string, excluded: string[] = []) {
    setError("");
    try {
      const packet = readReply(text);
      if (excluded.length)
        packet.items = packet.items.filter(
          (i: { id: string }) => !excluded.includes(i.id),
        );
      const { rows, conflicts, summary } = review(d, packet, options);
      setData({
        ...simulate(d, rows, rev, conflicts, !!options.node),
        summary,
      });
      choose(
        options.intent === "adjust" && options.route && !summary
          ? { text, excluded }
          : undefined,
      );
      setStep(2);
    } catch (err) {
      setError(adviceError(err));
    }
  }
  async function file(f?: File) {
    if (!f) return;
    setBusy(true);
    try {
      if (f.size > 8000000)
        throw Error("文件过大，请选择 8 MB 以内的计划文件。");
      const text = await f.text();
      setRaw(text);
      preview(text);
    } catch (err) {
      setError(adviceError(err));
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    let text: string;
    try {
      text = makePrompt(d, request, options);
    } catch (err) {
      setError(adviceError(err));
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setFallback("");
      toast("已复制，请粘贴到你使用的 AI 对话中。");
    } catch {
      setFallback(text);
    }
  }
  async function send() {
    setError("");
    setBusy(true);
    try {
      const response = await requestModel(
        d.settings,
        makePrompt(d, request, options),
      );
      setRaw(response);
      preview(response);
    } catch (err) {
      setError(adviceError(err));
    } finally {
      setBusy(false);
    }
  }
  const privacy = options.node
    ? "只附带当前节点的标识、版本及学习内容，不含其他节点、进度、任务或笔记。"
    : options.intent === "create"
      ? options.goalId
        ? "包含本次需求、所选目标标识、日期、时区和格式说明。"
        : "仅使用本次需求、日期、时区和格式说明，不附带现有计划。"
      : schedule
        ? options.route
          ? "包含所选路线的技能、任务摘要和每日剩余时间。"
          : "不限路线时包含全部路线、技能和任务摘要，以及每日剩余时间。"
        : options.route
          ? "包含所选路线、技能目标、进度、任务摘要和时间限制。"
          : options.task
            ? "仅附带所选任务的摘要及时间限制。"
            : "包含学习目标、阶段、现有路线、技能、任务、项目、进度和时间限制。";
  const invalid = schedule && !options.start;
  return (
    <div className="stack ai" ref={top}>
      {!scope && (
        <>
          <div className="row between wrap">
            <h1>AI 规划助手</h1>
            <div className="row wrap">
              <button className="plain" onClick={() => go(9, "plan-files")}>
                <FolderOpen />
                数据管理
              </button>
              <button className="plain" onClick={() => go(9, "model-settings")}>
                <Settings />
                模型设置
              </button>
            </div>
          </div>
          {step === 0 ? (
            <div className="ai-modes">
              {(Object.keys(modes) as Intent[]).map((key) => {
                const entry = modes[key],
                  Icon = entry.icon;
                return (
                  <button
                    key={key}
                    aria-label={entry.title}
                    aria-pressed={key === options.intent}
                    onClick={() => {
                      if (key !== options.intent) reset(key);
                    }}
                  >
                    <span className="ai-icon">
                      <Icon />
                    </span>
                    <span>
                      <strong>{entry.title}</strong>
                      <small>{entry.desc}</small>
                    </span>
                    {key === options.intent && <Check />}
                  </button>
                );
              })}
            </div>
          ) : (
            <h2>
              <mode.icon />
              {mode.title}
            </h2>
          )}
        </>
      )}
      {!scope && (
        <ol className="ai-steps">
          {steps.map((label, index) => (
            <li
              key={label}
              aria-current={index === step ? "step" : undefined}
              className={index <= step ? "reached" : ""}
            >
              <span>{index < step ? <Check /> : index + 1}</span>
              {label}
            </li>
          ))}
        </ol>
      )}
      {step === 0 && (
        <section className="card stack ai-form">
          <div className="row between wrap">
            <h2>{mode.question}</h2>
            <button
              className="plain"
              onClick={() =>
                setRequest(
                  options.node
                    ? "把这个技能的学习步骤写得更具体，增加一次动手练习和明确的验收标准。"
                    : adjust && options.route
                      ? "保留已掌握的技能，减少重复练习，补充一个实践节点，调整前置关系。不要改变每天的学习时长。"
                      : mode.example,
                )
              }
            >
              <Sparkles />
              填入示例
            </button>
          </div>
          {!schedule && !adjust && (
            <label>
              规划内容
              <select
                aria-label="规划内容"
                value={
                  options.goalMode
                    ? options.goalId
                      ? "g:" + options.goalId
                      : "new"
                    : "single"
                }
                onChange={(e) =>
                  update({
                    goalMode: e.target.value !== "single",
                    goalId: e.target.value.startsWith("g:")
                      ? e.target.value.slice(2)
                      : undefined,
                  })
                }
              >
                <option value="single">一条学习路线</option>
                <option value="new">新目标和多棵子技能树</option>
                {active(d, "目标").map((g) => (
                  <option key={g.id} value={"g:" + g.id}>
                    为「{g.title}」新增子树
                  </option>
                ))}
              </select>
            </label>
          )}
          {adjust && !scope && (
            <label>
              优化路线
              <select
                aria-label="优化路线"
                value={options.route}
                onChange={(e) =>
                  update({ route: e.target.value, task: "", onlyNew: false })
                }
              >
                <option value="">全部计划或指定任务</option>
                {active(d, "路线")
                  .filter((r) => canPlan(d, r))
                  .map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.title}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {schedule && (
            <div className="ai-period">
              <label>
                学习路线
                <select
                  value={options.route}
                  onChange={(e) => update({ route: e.target.value })}
                >
                  <option value="">全部激活路线及独立任务</option>
                  {active(d, "路线")
                    .filter((i) => canPlan(d, i))
                    .map((i) => (
                      <option value={i.id} key={i.id}>
                        {i.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                开始日期
                <input
                  type="date"
                  value={options.start}
                  onChange={(e) => update({ start: e.target.value })}
                />
              </label>
              <label>
                计划天数
                <select
                  value={options.days}
                  onChange={(e) => update({ days: +e.target.value })}
                >
                  {[1, 3, 7, 14, 28].map((n) => (
                    <option value={n} key={n}>
                      {n} 天
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {adjust && !scope && (
            <div className="duo">
              <label>
                修改范围
                <select
                  disabled={!!options.route}
                  value={options.task}
                  onChange={(e) =>
                    update({ task: e.target.value, onlyNew: false })
                  }
                >
                  <option value="">不限任务</option>
                  {active(d, "任务")
                    .filter((i) => !i.done && canPlan(d, i))
                    .map((i) => (
                      <option key={i.id} value={i.id}>
                        仅 {i.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                导入方式
                <select
                  value={options.onlyNew ? "仅新增" : "合并更新"}
                  disabled={!!options.task}
                  onChange={(e) =>
                    update({ onlyNew: e.target.value === "仅新增" })
                  }
                >
                  <option>合并更新</option>
                  <option>仅新增</option>
                </select>
              </label>
            </div>
          )}
          {options.node ? (
            <p>
              只修改当前节点的名称、学习内容或预计时间。进度、前置关系和任务保持不变。
            </p>
          ) : (
            adjust &&
            options.route && (
              <p>
                可以调整学习顺序、添加练习，或单独请求拆分、合并节点。已掌握的技能会保留。
              </p>
            )
          )}
          <textarea
            disabled={busy}
            aria-label="描述需求"
            rows={4}
            value={request}
            onChange={(e) => {
              setRequest(e.target.value);
              setFallback("");
            }}
            placeholder={
              options.node
                ? "例如，补充练习步骤，控制在 30 分钟内。"
                : adjust && options.route
                  ? "哪里学起来不顺？例如，把入门节点拆成基础和实践两步。"
                  : mode.example
            }
          />
          {!scope && (
            <small>
              <ShieldCheck />
              {schedule
                ? "只新增所选日期内的任务" +
                  (end ? "，截至 " + end : "") +
                  "。已有任务保持不变。"
                : options.goalMode
                  ? "只新增目标或子树，已有路线和进度不变。"
                  : adjust
                    ? "按原条目更新，未提及的内容保持不变。"
                    : "默认只新增路线和节点。创建后可单独安排每日任务。"}
            </small>
          )}
          {!scope && (
            <div className="row wrap between">
              <button disabled={invalid} onClick={() => setStep(1)}>
                已有 AI 回复
              </button>
              <button
                className="primary"
                disabled={!request.trim() || invalid}
                onClick={() => setStep(1)}
              >
                下一步，获取建议
                <ArrowRight />
              </button>
            </div>
          )}
        </section>
      )}
      {(step === 1 || (scope && step === 0)) && (
        <section className="card stack ai-form">
          {!scope && (
            <div className="row between wrap">
              <h2>{request.trim() ? "获取 AI 建议" : "导入已有建议"}</h2>
              <button
                className="plain"
                disabled={busy}
                onClick={() => {
                  setStep(0);
                  setError("");
                }}
              >
                <ChevronLeft />
                返回需求
              </button>
            </div>
          )}
          {(scope || request.trim()) && (
            <>
              {!scope && <div className="ai-request">{request}</div>}
              <p>
                点击「复制给 AI」，粘贴到 ChatGPT
                等对话中。收到回复后，在下方粘贴完整建议或选择文件。
              </p>
              <small>
                <ShieldCheck />
                {privacy} 不会自动发送。请先确认内容和接收方。
              </small>
              <div className="row wrap">
                <button
                  className="primary"
                  disabled={busy || !request.trim()}
                  onClick={copy}
                >
                  <Copy />
                  复制给 AI
                </button>
                {configured && (
                  <button disabled={busy || !request.trim()} onClick={send}>
                    <Send />
                    {busy ? "处理中…" : "直接发送至 " + d.settings.model}
                  </button>
                )}
              </div>
              {configured && (
                <small>直接发送地址 · {d.settings.endpoint}</small>
              )}
              {fallback && (
                <label>
                  浏览器不允许复制，请手动复制下方已选中的需求
                  <textarea
                    autoFocus
                    readOnly
                    rows={3}
                    value={fallback}
                    onFocus={(e) => e.target.select()}
                  />
                </label>
              )}
            </>
          )}
          <div className="row between wrap">
            <h3>AI 回复</h3>
            <div className="row wrap">
              <button
                disabled={busy}
                onClick={async () => {
                  try {
                    const text = await navigator.clipboard.readText();
                    setRaw(text);
                    preview(text);
                  } catch {
                    setError("未能读取剪贴板，请在下方手动粘贴 AI 回复。");
                  }
                }}
              >
                粘贴并预览
              </button>
              <label className="button">
                <FileUp />
                选择计划文件
                <input
                  type="file"
                  hidden
                  accept=".json,.txt"
                  disabled={busy}
                  onChange={(e) => {
                    file(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>
          <textarea
            rows={5}
            aria-label="AI 回复"
            placeholder="粘贴 JSON 建议"
            value={raw}
            disabled={busy}
            onChange={(e) => {
              setRaw(e.target.value);
              setError("");
            }}
          />
          <small>
            可直接粘贴代码块，不用逐行阅读。只接受结构化建议，完整备份请到设置中恢复。
          </small>
          {error && (
            <div role="alert" className="ai-error">
              {error}
            </div>
          )}
          <button
            className="primary"
            disabled={busy || !raw.trim()}
            onClick={() => preview(raw)}
          >
            校验并预览
            <ArrowRight />
          </button>
        </section>
      )}
      {step === 2 && data && (
        <>
          {choices && (
            <section className="card stack">
              <h3>选择要采用的建议</h3>
              <small>
                每次选择都会重新检查依赖和时间，无法单独应用的建议需一起选择。
              </small>
              {readReply(choices.text).items.map(
                (i: { id: string; kind: string; title?: string }) => (
                  <label className="row" key={i.id}>
                    <input
                      type="checkbox"
                      checked={!choices.excluded.includes(i.id)}
                      onChange={(e) =>
                        preview(
                          choices.text,
                          e.target.checked
                            ? choices.excluded.filter((id) => id !== i.id)
                            : [...choices.excluded, i.id],
                        )
                      }
                    />
                    {i.kind} ·{" "}
                    {i.title || d.items.find((n) => n.id === i.id)?.title}
                  </label>
                ),
              )}
              {error && (
                <p role="alert" className="danger">
                  {error} 已保留上一次有效选择。
                </p>
              )}
            </section>
          )}
          <Preview
            data={data}
            rev={rev}
            back={() => {
              setStep(scope ? 0 : 1);
              setData(undefined);
            }}
            done={() => (scope ? scope.close() : setStep(3))}
          />
        </>
      )}
      {step === 3 && data && (
        <section className="card center stack">
          <span className="ai-icon">
            <Check />
          </span>
          <h2>已应用 {data.rows.length} 项变化</h2>
          <small>
            需撤销时，请在设置中打开「历史版本与撤销」，恢复导入前的计划。
          </small>
          <div className="row wrap">
            {options.goalMode && (
              <button
                onClick={() =>
                  go(
                    10,
                    options.goalId ||
                      data.rows.find((i) => i.kind === "目标")?.id,
                  )
                }
              >
                查看学习目标
              </button>
            )}
            <button onClick={() => reset(options.intent)}>继续规划</button>
            <button
              onClick={() =>
                go(1, data.rows.find((i) => i.kind === "节点")?.id)
              }
            >
              查看技能树
            </button>
            <button className="primary" onClick={() => go(2)}>
              查看学习计划
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
