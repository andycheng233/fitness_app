function Plates({ x, dir }: { x: number; dir: number }) {
  return (
    <g transform={"translate(" + x + " 0)"}>
      {[0, 1, 2].map((i) => {
        const r = [101, 93, 74][i],
          w = [34, 31, 26][i],
          cx = i * (34 * dir),
          left = cx - w / 2;
        return (
          <g key={i}>
            <path
              d={`M${left} ${-r}h${w}a${r * 0.46} ${r} 0 0 1 0 ${2 * r}h-${w}a${r * 0.46} ${r} 0 0 1 0 -${2 * r}Z`}
              fill="url(#plate)"
              stroke="#101410"
              strokeWidth="3"
            />
            <ellipse
              cx={left + w}
              rx={r * 0.46}
              ry={r}
              fill="#171c18"
              stroke="#090c09"
              strokeWidth="3"
            />
            <ellipse
              cx={left + w}
              rx={r * 0.43}
              ry={r - 4}
              fill="url(#face)"
              stroke="#9bad74"
              strokeWidth="1.2"
            />
            <ellipse
              cx={left + w}
              rx={r * 0.34}
              ry={r * 0.78}
              fill="#0d110e"
              stroke="#47533b"
              strokeWidth="3"
            />
            <path
              d={`M${left - 0.32 * r} ${-r * 0.71} q${r * 0.15} ${-r * 0.3} ${r * 0.32} ${-r * 0.27}h${w}`}
              stroke="#edffb6"
              strokeWidth="2"
              fill="none"
            />
          </g>
        );
      })}
    </g>
  );
}
export default function Art() {
  return (
    <svg className="art" viewBox="0 0 520 300" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="plate" x2="0" y2="1">
          {[
            "#161a13",
            "#424c32",
            "#98a97a",
            "#535e46",
            "#1e241b",
            "#0c0f0b",
            "#0c100c",
            "#303725",
            "#11150f",
          ].map((c, i) => (
            <stop key={i} offset={i / 8} stopColor={c} />
          ))}
        </linearGradient>
        <linearGradient id="face" x2=".7" y2=".9">
          <stop stopColor="#73825c" />
          <stop offset=".36" stopColor="#272e21" />
          <stop offset="1" stopColor="#080b08" />
        </linearGradient>
        <pattern id="grip" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 0l6 6m0-6L0 6" stroke="#090d08" strokeWidth="1.3" />
        </pattern>
        <pattern id="dots" width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.5" fill="#22370b" />
        </pattern>
      </defs>
      <g transform="translate(288 151) rotate(-24)">
        <path
          d="M-323 45L117 -113H295L-182 85Z"
          fill="url(#dots)"
          opacity=".52"
        />
        <path
          d="M-302 30L-96 -54L-115 -32ZM-274 43L-157 -7L-143 0ZM-214 143L142 40L141 63ZM16 -95L288 -171L133 -116Z"
          fill="#18200f"
        />
        <path d="M-202 162L288 -17L199 135Z" fill="url(#dots)" opacity=".5" />
        <g transform="scale(1 .89)">
          <Plates x={-88} dir={-1} />
          <path
            d="M-82 -21H122V21H-82Q-106 0 -82 -21"
            stroke="#111610"
            strokeWidth="3"
            fill="url(#plate)"
          />
          <path d="M-54 -20H89V21H-54Q-72 0 -54 -20" fill="url(#grip)" />
          <path d="M-80 -13H100" stroke="#efffd8" strokeWidth="2" />
          <Plates x={88} dir={1} />
          <ellipse cx="169" rx="17" ry="39" stroke="#66724e" strokeWidth="2" />
          <path
            d="M168 -22H187A11 22 0 0 1 187 22H168A11 22 0 0 1 168 -22"
            fill="url(#plate)"
            stroke="#050805"
            strokeWidth="3"
          />
          <ellipse
            cx="187"
            rx="11"
            ry="22"
            fill="url(#face)"
            stroke="#859362"
            strokeWidth="2"
          />
          <ellipse cx="187" rx="5" ry="11" fill="#0b0e09" />
        </g>
      </g>
    </svg>
  );
}
