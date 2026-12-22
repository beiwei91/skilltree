import { Robot } from "./Pet";
export function Landscape({ pet }: { pet: boolean }) {
  return (
    <div className="land">
      <svg
        preserveAspectRatio="none"
        viewBox="0 0 850 240"
        width="100%"
        height="100%"
      >
        <defs>
          <linearGradient id="mist">
            <stop stopColor="#e4f6f0" />
            <stop offset=".56" stopColor="#e4f6f0" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="lake" x2="0" y2="1">
            <stop stopColor="#cef0e9" />
            <stop offset="1" stopColor="#78c9bd" />
          </linearGradient>
          <g id="fir">
            <path d="M0 0l-6 18 3-1-8 15 5-2-9 16 6-1-10 17 18-3v9h3v-9l17 3-11-17 7 1-10-16 6 2-8-15 3 1Z" />
          </g>
        </defs>
        <circle cx="580" cy="74" r="43" fill="#fff6cc" />
        <g fill="white" opacity=".8">
          <path d="M215 64q10-12 39-10 17-34 46-9 24-7 37 9 25 0 32 10zM655 39q13-13 31-10 22-26 43 1 18-3 39 9z" />
        </g>
        <path
          fill="#b9e6dc"
          d="M0 180L199 75 278 105 355 64 445 122 513 94 601 133 730 61 850 128V200H0Z"
        />
        <path
          fill="#96d5cb"
          d="M0 170L143 109 240 142 374 90 439 124 490 117 570 154 658 95 709 125 850 65V201H0Z"
        />
        <path
          fill="#75bfb4"
          d="M0 186L191 130 297 153 399 129 534 165 652 136 791 107 850 148V192H0Z"
        />
        <path fill="url(#lake)" d="M0 163H850V240H0z" />
        <path
          fill="#fff8dc"
          opacity=".85"
          d="M515 166h130l-67 4zM538 174h80l-45 3zM564 183h41l-20 2z"
        />
        {[0, 1].map((s) => (
          <g key={s} fill={s ? "#358e81" : "#55a99b"}>
            {Array.from({ length: 48 }, (_, i) => {
              const x = s ? 630 + i * 5 : 62 + i * 9;
              const scale =
                (s ? (x - 630) / 220 : (500 - x) / 450) *
                  (0.6 + Math.sin(i * 12) * 0.22) +
                0.09;
              return (
                <use
                  key={i}
                  href="#fir"
                  transform={
                    "translate(" +
                    x +
                    " " +
                    (172 - scale * 67) +
                    ") scale(" +
                    scale +
                    ")"
                  }
                />
              );
            })}
          </g>
        ))}
        <path
          fill="#429b8b"
          d="M0 162Q364 157 496 172L339 181H0ZM850 154Q724 153 615 173L850 182Z"
        />
        <g stroke="#e6fff7" strokeWidth="2">
          <path d="M365 188h97m-26 9h73m-192 12h84m86 9h47m-74-8h24m122-19h45m-119 9h22" />
        </g>
        <path fill="#268375" d="M850 161Q729 200 676 197T511 240H850Z" />
        <path fill="#7bc594" d="M850 193Q789 183 714 200T565 240H850Z" />
        <path fill="#19695f" d="M850 204Q782 228 740 225T615 240H850Z" />
        <g fill="#226d62">
          {[785, 814, 848, 760, 337, 300, 272].map((x, i) => (
            <use
              key={x}
              href="#fir"
              transform={
                "translate(" +
                x +
                " " +
                (i < 4 ? 200 : 177) +
                ") scale(" +
                [1.32, 2.1, 2.65, 0.86, 0.95, 1.6, 2][i] +
                ") translate(0 -66)"
              }
            />
          ))}
        </g>
        <g fill="none" stroke="#387e74" strokeWidth="2" strokeLinecap="round">
          <path d="M439 54q7 0 10 6 4-8 12-8m16-16q5 0 7 4 3-5 8-5m-86 35q4 0 7 4 2-5 6-5" />
        </g>
        <path fill="url(#mist)" d="M0 0H850V240H0z" />
      </svg>
      {pet && <Robot />}
    </div>
  );
}
