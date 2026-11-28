"use client";

import { useRef, useState } from "react";

export type Point = { label: string; sub: string; value: number };

/**
 * تطور متوسط التقييم عبر المباريات (سلسلة واحدة، محور واحد ثابت من 1 إلى 10).
 * التلميح يتبع أقرب مباراة لمؤشر الفأرة أو اللمس، وكل القيم موجودة أيضًا في جدول المباريات أسفل الرسم.
 */
export default function RatingTrend({ points }: { points: Point[] }) {
  // عرض قريب من شاشة الجوال حتى لا يصغر النص عند التحجيم
  const W = 360, H = 200, padL = 14, padR = 30, padT = 24, padB = 28;
  const [hover, setHover] = useState<number | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const n = points.length;
  // المحور الزمني من اليمين لليسار ليتسق مع اتجاه القراءة
  const x = (i: number) => (n === 1 ? (W - padL - padR) / 2 + padL : W - padR - (i * (W - padL - padR)) / (n - 1));
  const y = (v: number) => padT + ((10 - v) * (H - padT - padB)) / 9;
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");

  function nearest(clientX: number) {
    const r = svg.current!.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i;
    setHover(best);
  }

  const h = hover !== null ? points[hover] : null;
  return (
    <div className="relative">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y"
        // اتجاه ثابت داخل الرسم حتى تعني start/end اليسار/اليمين فعلًا (النص العربي يظهر صحيحًا)
        direction="ltr"
        role="img"
        aria-label={`تطور متوسط التقييم عبر ${n} مباريات، من ${points[0].value} إلى ${points[n - 1].value} من 10`}
        onPointerMove={(e) => nearest(e.clientX)}
        onPointerDown={(e) => nearest(e.clientX)}
        onPointerLeave={() => setHover(null)}
      >
        {[1, 4, 7, 10].map((v) => (
          <g key={v}>
            <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={W - padR + 8} y={y(v) + 4} fontSize={13} fill="var(--color-muted)" textAnchor="start">{v}</text>
          </g>
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="var(--color-muted)" strokeWidth={1} strokeDasharray="3 3" />}
        <path d={path} fill="none" stroke="var(--color-pitch-text)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={hover === i ? 6 : 4} fill="var(--color-pitch-text)" stroke="var(--color-card)" strokeWidth={2} />
        ))}
        {/* تسمية مباشرة لآخر نقطة فقط */}
        <text x={x(n - 1) - (n > 1 ? 4 : 0)} y={y(points[n - 1].value) - 10} fontSize={15} fontWeight={700} fill="var(--color-ink)" textAnchor={n > 1 ? "start" : "middle"}>
          {points[n - 1].value}
        </text>
        {/* أول مباراة على اليمين وآخرها على اليسار، والتسمية تُحاذى للداخل حتى لا تُقص */}
        <text x={x(0)} y={H - 6} fontSize={13} fill="var(--color-muted)" textAnchor={n > 1 ? "end" : "middle"}>{points[0].label}</text>
        {n > 1 && <text x={x(n - 1)} y={H - 6} fontSize={13} fill="var(--color-muted)" textAnchor="start">{points[n - 1].label}</text>}
      </svg>
      {h && (
        <div
          className="pointer-events-none absolute top-0 rounded-xl border border-line bg-card px-3 py-2 text-sm shadow-sm"
          style={{ left: `clamp(0px, calc(${(x(hover!) / W) * 100}% - 70px), calc(100% - 140px))`, width: 140 }}
        >
          <p className="font-display text-lg font-black">{h.value} <span className="text-xs font-normal text-muted">من 10</span></p>
          <p className="text-muted">{h.label}</p>
          <p className="text-muted">{h.sub}</p>
        </div>
      )}
    </div>
  );
}
