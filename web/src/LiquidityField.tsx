import { memo } from "react";
import "./liquidity-field.css";

// One continuous set of contours, with a few illuminated paths following the
// same surface. The viewBox stretches to keep the crest behind the header gap.
const contours = Array.from({ length: 41 }, (_, i) => {
  const v = i / 40;
  return [
    `M -40 ${372 + v * 398}`,
    `C ${160 + v * 120} ${252 + v * 100}, ${230 + v * 50} ${738 - v * 620}, 520 ${478 - v * 168}`,
    `C ${765 - v * 50} ${274 + v * 172}, ${760 + v * 120} ${64 - v * 85}, ${935 + v * 170} ${82 + v * 185}`,
    `S ${1160 + v * 90} ${550 - v * 264}, 1490 ${478 - v * 392}`,
  ].join(" ");
});

export const LiquidityField = memo(function LiquidityField() {
  return (
    <div className="liquidity-field" aria-hidden>
      <div className="field-grid" />
      {/* Animate whole layers so browsers can composite cached paths. */}
      <svg
        className="field-lines"
        viewBox="0 0 1440 930"
        fill="none"
        preserveAspectRatio="none"
      >
        <defs>
          <linearGradient
            id="field-lime"
            gradientUnits="userSpaceOnUse"
            x1="0"
            x2="1440"
          >
            <stop stopColor="#c6ff24" stopOpacity=".84" />
            <stop offset=".18" stopColor="#5e971e" stopOpacity=".15" />
            <stop offset=".39" stopColor="#73972c" stopOpacity=".1" />
            <stop offset=".58" stopColor="#baff28" stopOpacity=".86" />
            <stop offset=".73" stopColor="#71af29" stopOpacity=".5" />
            <stop offset=".9" stopColor="#b5ff3e" stopOpacity=".6" />
            <stop offset="1" stopColor="#cbff1d" stopOpacity=".95" />
          </linearGradient>
          <pattern
            id="field-points"
            width="88"
            height="88"
            patternUnits="userSpaceOnUse"
          >
            <path d="M40,44h8m-4,-4v8" stroke="#c9f593" opacity=".33" />
          </pattern>
        </defs>
        <rect width="1440" height="930" fill="url(#field-points)" />
        <g>
          {contours.map((d, i) => (
            <path
              d={d}
              key={i}
              stroke="url(#field-lime)"
              strokeWidth={i % 8 === 0 ? 1.15 : 0.8}
              opacity={i % 8 === 0 ? 0.84 : 0.57}
            />
          ))}
          {[2, 12, 24, 35].map((i, j) => (
            <path
              key={i}
              className="field-ray"
              d={contours[i]}
              pathLength="1000"
              stroke="#e1ff8b"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDashoffset={32 - j * 115}
            />
          ))}
        </g>
      </svg>
      <svg
        className="field-echo"
        viewBox="0 0 1440 930"
        fill="none"
        preserveAspectRatio="none"
      >
        <g opacity=".42">
          {Array.from({ length: 21 }, (_, i) => (
            <path
              key={i}
              d={`M -10 ${225 + i * 9} C 210 ${285 + i * 3} 160 730 430 ${720 + i * 7} S 1000 ${990 - i * 32} 1460 ${535 + i * 11}`}
              stroke="#977cff"
              strokeWidth=".95"
              strokeDasharray={i % 5 === 0 ? "none" : "1.5 4"}
            />
          ))}
        </g>
        <g className="field-stars">
          {Array.from({ length: 108 }, (_, i) => (
            <rect
              x={(i * 109) % 1440}
              y={((i + 15) * i * 57 + 36) % 929}
              key={i}
              width={i % 5 === 0 ? 3 : 1.6}
              height={i % 5 === 0 ? 3 : 1.6}
              fill={i % 3 === 0 ? "#bca6ff" : "#d1ff74"}
              opacity={0.18 + (i % 4) * 0.17}
            />
          ))}
        </g>
      </svg>
    </div>
  );
});
