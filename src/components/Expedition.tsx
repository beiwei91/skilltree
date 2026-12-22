import { Star } from "lucide-react";
import { useApp } from "../stores";
import { Robot } from "./Pet";

export function Expedition() {
  const { settings, pet } = useApp((s) => s.d);
  const xp = Object.values(pet.awards).reduce(
    (sum, award) => sum + award[0],
    0,
  );
  return (
    <div className="expedition">
      <svg
        viewBox="0 0 360 120"
        preserveAspectRatio="xMaxYMax slice"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="dusk" x2="0" y2="1">
            <stop stopColor="#342b70" />
            <stop offset=".55" stopColor="#9261ad" />
            <stop offset=".83" stopColor="#ffa685" />
          </linearGradient>
          <path
            id="pine"
            d="M0 0h2v3h2v4h2v3H4v2h3v4h2v3H-7v-3h2v-4h3v-2h-2V7h2V3h2z"
          />
        </defs>
        <path fill="url(#dusk)" d="M0 0h360v120H0z" />
        {Array.from({ length: 55 }, (_, i) => (
          <path
            key={i}
            fill="#ffedbf"
            opacity={0.35 + (i % 5) * 0.15}
            transform={`translate(${(i * 71) % 360} ${(i * i * 13) % 57})`}
            d={i % 7 ? "M0 0h1v1H0z" : "M0 -2h1v2h2v1H1v2H0V1h-2V0h2z"}
          />
        ))}
        <circle cx="252" cy="45" r="26" fill="#ffb380" opacity=".22" />
        <circle cx="252" cy="45" r="21" fill="#ffe5a2" />
        <path
          fill="#ffb69d"
          d="M212 50h48v2h-48zm32 6h43v2h-43zm-71-25h18v-2h14v2h7v2h-39z"
        />
        <path
          fill="#76518e"
          d="M0 90L105 38l30 27 40-20 30 24 15-8 34 17 44-31 25 20 37-21v74H0z"
        />
        <path
          fill="#483974"
          d="M0 98L154 51l32 19 19-4 49 25 56-24 50-13v66H0z"
        />
        <path
          fill="#362957"
          d="M285 78V46h-2v-4h12v4h-2v7h6V35h-2v-4h12v4h-2v23h7V43h8v36zM281 42l8-13 8 13zm14-11 8-14 8 14zm17 12 6-12 6 12z"
        />
        <path
          fill="#ffd68b"
          d="M302 38h2v5h-2zm-14 11h2v4h-2zm29-1h2v5h-2zm-16 10h4v8h-4z"
        />
        <path fill="#221e46" d="M0 90l170-13 55 17 75-24 60-8v58H0z" />
        {Array.from({ length: 40 }, (_, i) => (
          <use
            key={i}
            href="#pine"
            fill="#211e43"
            transform={`translate(${120 + i * 7} ${76 + Math.round(Math.sin(i * 0.3) * 11) - i * 0.24}) scale(${0.45 + (i % 5) * 0.24})`}
          />
        ))}
        <path fill="#473162" d="M180 120l55-16 15-6h58l52-15v37z" />
        <path fill="#a67aad" d="M202 115l49-17h55v3h-53z" />
      </svg>
      {settings.pet && (
        <>
          <Robot />
          <span className="xp">
            <Star fill="currentColor" />
            {xp} 成长值
          </span>
        </>
      )}
    </div>
  );
}
