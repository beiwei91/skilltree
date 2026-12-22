import { useState } from "react";
import { useApp, change, go, toast } from "../stores";
import { Moon, Heart, Star } from "lucide-react";
export function Robot({
  sleep = false,
  large = false,
}: {
  sleep?: boolean;
  large?: boolean;
}) {
  const { pet, timer } = useApp((s) => s.d);
  const [happy, h] = useState(false);
  const xp = Object.values(pet.awards).reduce((s, a) => s + a[0], 0);
  return (
    <button
      title={pet.name + " · " + xp + " 成长值"}
      className={
        "robot " + (happy ? "happy" : sleep ? "sleep" : timer ? "study" : "")
      }
      onClick={() => {
        h(true);
        setTimeout(() => h(false), 1200);
        if (!large) go(7);
      }}
    >
      <svg viewBox="0 0 48 50" shapeRendering="crispEdges" fill="#213f49">
        <ellipse cx="24" cy="47" rx="18" ry="2" opacity=".2" />
        <path d="M23 5h2v8h-2zM10 10h28v2h3v4h2v5h3v8h-4v4h-4v2h-3v8h-2v4h-8v-4h-3v4h-8v-4h-2v-9H8v-3H6v-3H2v-8h4v-5h2v-3h2z" />
        <path
          fill={
            pet.skin === "琥珀"
              ? "#ffe294"
              : pet.skin === "星空"
                ? "#b7b6ff"
                : "#f6fff9"
          }
          d="M11 12h26v2h3v3h1v13h-3v2H10v-2H8V16h3zM15 34h18v7H15z"
        />
        <path d="M14 16h20v2h3v10h-3v2H14v-2h-3V18h3zM8 35h5v6H8zm27 0h5v6h-5z" />
        <path
          fill="#51edc7"
          d={
            sleep
              ? "M16 24h5v1h-5zm11 0h5v1h-5z"
              : happy
                ? "M16 22h2v-2h2v2h2v2h-2v-2h-2v2h-2zm10 0h2v-2h2v2h2v2h-2v-2h-2v2h-2z"
                : "M17 20h3v6h-3zm11 0h3v6h-3z"
          }
        />
        <path
          fill="#12af91"
          d="M20 36h8v3h-8zM4 21h2v6H4zm39 1h2v5h-2zM21 3h6v5h-6z"
        />
        <path fill="#ffa583" d="M14 26h4v1h-4zm16 0h4v1h-4z" />
        {pet.skin === "毕业帽" ? (
          <path d="M5 8L24 0l19 8-19 7z" />
        ) : pet.skin === "终端" ? (
          <text x="17" y="11" fontSize="10">
            &gt;_
          </text>
        ) : (
          pet.skin !== "原色" && (
            <path fill="#ffc34a" d="M18 3h4V0h4v3h4v3h-4v4h-4V6h-4z" />
          )
        )}
      </svg>
    </button>
  );
}
export function Companion() {
  const { pet, settings } = useApp((s) => s.d),
    [sleep, t] = useState(false);
  const xp = Object.values(pet.awards).reduce((s, a) => s + a[0], 0);
  return (
    <section className="card center stack">
      <h2>
        {pet.name} · {xp >= 300 ? "探索者" : xp >= 80 ? "成长中" : "初生"}{" "}
      </h2>
      {settings.pet && <Robot large sleep={sleep} />}
      <p>{xp} 成长值 · 休息也不会失去成长值</p>
      <div className="row wrap">
        <button onClick={() => t(!sleep)}>
          <Moon />
          {sleep ? "唤醒" : "睡觉"}
        </button>
        <button onClick={() => toast("我会一直陪着你，慢慢来。")}>
          <Heart />
          摸摸头
        </button>
      </div>
      <label>
        伙伴名字
        <input
          value={pet.name}
          onChange={(e) =>
            change((d) => {
              d.pet.name = e.target.value;
            })
          }
        />
      </label>
      <h3>外观与收藏</h3>
      <div className="row wrap">
        {[
          ...new Set([
            "原色",
            ...(xp >= 80 ? ["琥珀"] : []),
            ...(xp >= 300 ? ["星空"] : []),
            ...Object.values(pet.awards)
              .map((a) => a[1])
              .filter(Boolean),
          ]),
        ].map((n) => (
          <button
            key={n}
            className={pet.skin === n ? "primary" : ""}
            onClick={() =>
              change((d) => {
                d.pet.skin = n;
              })
            }
          >
            <Star />
            {n}
          </button>
        ))}
      </div>
      <small>
        80 点解锁琥珀，300 点解锁星空。完成里程碑或掌握带奖励的节点可获得装饰。
      </small>
    </section>
  );
}
