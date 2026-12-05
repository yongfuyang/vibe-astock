/**
 * longtou「市场情绪」页右上角的诊断条，按原仓库的深色令牌复刻。
 * 数和结论都来自 longtou/calc.ts（Python 版规则的逐行移植），这里只负责摆。
 */
import { cn } from "@/lib/utils";
import type { LongtouDiagnosis, LongtouSentiment } from "./calc";

const C = {
  bg: "#323337", panel: "#2D2E31", head: "#4C4D50", line: "#3B3C40",
  txt: "#EFEFEF", txt2: "#C1C1C3", txt3: "#8E8F92", blue: "#2196F3",
  red: "#FE0000", magenta: "#D409D5", orange: "#FFA500", green: "#00C853",
};

const levelClass = (level: string) => level === "冰点" || level === "退潮"
  ? "text-[#00C853]" : level === "亢奋" || level === "修复"
    ? "text-[#FE0000]" : "text-[#FFA500]";

function Metric({ label, value, color, title }: { label: string; value: string; color?: string; title?: string }) {
  return (
    <div className="min-w-0 rounded px-2 py-1.5" style={{ background: C.head }} title={title}>
      <div className="truncate text-[10px]" style={{ color: C.txt3 }}>{label}</div>
      <div className={cn("font-mono text-[16px] leading-5 tabular-nums", color)} style={{ color: color ? undefined : C.txt }}>{value}</div>
    </div>
  );
}

export function DiagnosisPanel({ date, s, d }: { date: string; s: LongtouSentiment; d: LongtouDiagnosis }) {
  const fmt = (v: number | null | undefined, unit = "") => v == null || !Number.isFinite(v) ? "—" : `${v}${unit}`;
  return (
    <section className="overflow-hidden rounded-lg" style={{ background: C.bg, border: `1px solid ${C.line}` }}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2" style={{ background: C.head }}>
        <div className="flex items-center gap-2 text-[12px]" style={{ color: C.txt2 }}>
          <span className="font-semibold" style={{ color: C.blue }}>龙头挖掘 · 市场情绪诊断</span>
          <span>{date}</span>
        </div>
        <span className="rounded px-2 py-0.5 text-[12px]" style={{ background: C.panel, color: C.txt3 }}>
          规则移植自 longtou
        </span>
      </div>

      <div className="space-y-3 p-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className={cn("text-[22px] font-semibold", levelClass(d.level))}>{d.level}</span>
          <span className="text-[12px]" style={{ color: C.txt2 }}>{d.level_note}</span>
          <span className="ml-auto font-mono text-[13px]" style={{ color: C.orange }}>仓位 ≤ {d.cap_pct}%</span>
        </div>

        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
          <Metric label="涨停" value={fmt(s.zt_n)} color={C.red} />
          <Metric label="跌停" value={fmt(s.dt_n)} color="#007F00" />
          <Metric label="炸板率" value={fmt(s.zb_rate == null ? null : +(s.zb_rate * 100).toFixed(1), "%")} color={C.magenta} />
          <Metric label="连板占比" value={fmt(s.lbr == null ? null : +s.lbr.toFixed(1), "%")} title="≥2 板家数 ÷ 涨停家数，剔 ST 口径" />
          <Metric label="最高板" value={fmt(s.max_lb)} color={C.orange} />
          <Metric label="梯队断层" value={d.gap_at ? `${d.gap_at}进${d.gap_at + 1}` : "无"} color={d.gap_at ? C.magenta : C.txt3} />
        </div>

        <div className="grid gap-2 lg:grid-cols-3">
          <div className="rounded px-3 py-2" style={{ background: C.panel }}>
            <div className="mb-1 text-[11px]" style={{ color: C.txt3 }}>核心矛盾</div>
            <p className="text-[12px] leading-5" style={{ color: C.txt }}>{d.conflict}</p>
          </div>
          <div className="rounded px-3 py-2" style={{ background: C.panel }}>
            <div className="mb-1 text-[11px]" style={{ color: C.txt3 }}>梯队结构</div>
            <p className="text-[12px] leading-5" style={{ color: C.txt }}>{d.ladder_note}</p>
          </div>
          <div className="rounded px-3 py-2" style={{ background: C.panel }}>
            <div className="mb-1 text-[11px]" style={{ color: C.txt3 }}>仓位约束</div>
            <ul className="space-y-1 text-[12px] leading-5" style={{ color: C.txt }}>
              {d.cap_note.length ? d.cap_note.map((note, i) => <li key={i}>· {note}</li>) : <li>· 无额外压制</li>}
            </ul>
          </div>
        </div>

        <details className="rounded px-3 py-2" style={{ background: C.panel }}>
          <summary className="cursor-pointer text-[11px]" style={{ color: C.txt3 }}>判定依据（{d.rules.length} 条）</summary>
          <ol className="mt-2 space-y-1 text-[12px] leading-5" style={{ color: C.txt2 }}>
            {d.rules.map((rule, i) => <li key={i}>{i + 1}. {rule}</li>)}
          </ol>
          <p className="mt-2 text-[11px]" style={{ color: C.green }}>缺失按缺失处理，不补 0；诊断只描述过去，不构成投资建议。</p>
        </details>
      </div>
    </section>
  );
}
