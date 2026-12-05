/**
 * 龙头挖掘的情绪诊断口径，移植自 longtou 仓库的 `calc/sentiment_calc.py`。
 *
 * 迁移原则：
 *  1. 规则、阈值、文字和优先级照 Python 版；不因为接入 vibe-astock 就自行“改良”。
 *  2. 缺失仍是缺失（null），不补 0；zt=0 且 dt>0 是「全面失守」，不是「无数据」。
 *  3. 这里只把 vibe-astock 已有的端点读数映射成 longtou 的 Sentiment，
 *     不新增数据源，不去 longtou 自己的 SQLite 取数。
 */
import { finite, safeRecord } from "../shortline/format.ts";
import type { BoardLadderResult, EmotionResult, FactsResult } from "../shortline/types.ts";

export interface LongtouSentiment {
  date: string;
  zt_n: number | null;
  dt_n: number | null;
  zb_n: number | null;
  lb_n: number | null;
  sb_n: number | null;
  lv_hi: number;
  lv2: number;
  lv3: number;
  lv4: number;
  max_lb: number;
  st_cnt: number;
  lbr: number | null;
  zb_rate: number | null;
  base: number | null;
  no_data: boolean;
}

export interface LongtouDiagnosis {
  level: string;
  level_note: string;
  conflict: string;
  ladder_note: string;
  gap_at: number;
  cap_pct: number;
  cap_note: string[];
  rules: string[];
  brief: string;
}

const CAP_BY_LEVEL: Record<string, number> = {
  冰点: 0.1, 退潮: 0.3, 分歧: 0.5, 修复: 0.7, 亢奋: 0.7,
};

/** 把 vibe-astock 的短线端点读数拼成 longtou 的 Sentiment。 */
export function buildSentiment(date: string, emotion: EmotionResult | null, facts: FactsResult | null, ladder: BoardLadderResult | null): LongtouSentiment {
  const zt_n = finite(emotion?.promotion?.limit_up_count) ?? finite(facts?.seal_quality?.total);
  const dt_n = finite(facts?.loss_effect?.market_limit_down) ?? finite(facts?.loss_effect?.limit_down_count);
  const zb_n = finite(facts?.seal_quality?.broken_pool);
  const zb_rate = finite(facts?.seal_quality?.broken_rate);

  // 板位优先取「连板天梯」的实际层级；没有时退回情绪四项的梯队聚合。
  const tiers = new Map<number, number>();
  for (const level of ladder?.ladder?.levels ?? []) {
    const board = finite(level.boards);
    if (board == null || board < 2) continue;
    tiers.set(board, level.stocks?.length ?? 0);
  }
  if (!tiers.size) {
    for (const [raw, count] of Object.entries(safeRecord<number>(emotion?.ladder_gap?.tiers))) {
      const board = Number(raw), n = finite(count);
      if (Number.isFinite(board) && board >= 2 && n != null) tiers.set(board, n);
    }
  }
  const count = (board: number) => tiers.get(board) ?? 0;
  const lv2 = count(2), lv3 = count(3), lv4 = count(4);
  let lv_hi = 0;
  for (const [board, n] of tiers) if (board >= 5) lv_hi += n;
  const max_lb = finite(ladder?.ladder?.highest) ?? finite(emotion?.ladder_gap?.highest) ?? Math.max(0, ...tiers.keys());
  let lb_n = 0;
  for (const n of tiers.values()) lb_n += n;

  const den = (zt_n ?? 0) + (dt_n ?? 0);
  return {
    date,
    zt_n, dt_n, zb_n,
    lb_n: tiers.size ? lb_n : null,
    sb_n: tiers.size ? lv3 : null,
    lv_hi, lv2, lv3, lv4, max_lb,
    st_cnt: 0,
    lbr: zt_n != null && zt_n > 0 && tiers.size ? (lb_n / zt_n) * 100 : null,
    zb_rate,
    base: zt_n != null && dt_n != null && den > 0 ? ((zt_n - dt_n) / den) * 100 : null,
    no_data: den === 0,
  };
}

/** longtou 的 cnt(k)：k>=5 归到「5板及以上家数」，不是高度。 */
function cnt(s: LongtouSentiment, k: number): number {
  if (k >= 5) return s.lv_hi;
  return k === 2 ? s.lv2 : k === 3 ? s.lv3 : k === 4 ? s.lv4 : 0;
}

/** 与 longtou `diagnose()` 等价：无数据 → 等级 → 矛盾 → 断层 → 仓位。 */
export function diagnose(s: LongtouSentiment): LongtouDiagnosis {
  const rules: string[] = [];
  const baseDen = (s.zt_n ?? 0) + (s.dt_n ?? 0);
  if (s.no_data || s.zt_n == null || baseDen === 0) {
    return {
      level: "无数据", level_note: "当日无快照，无法给出判断",
      conflict: "—", ladder_note: "—", gap_at: 0, cap_pct: 0,
      cap_note: ["无数据"],
      rules: ["当日涨停/跌停家数均为 0，判定为未取到快照而非真实冰点"],
      brief: "无数据｜请先取当日快照｜仓位 0%",
    };
  }

  const zt_n = s.zt_n ?? 0;
  const dt_n = s.dt_n ?? 0;
  const ratio = dt_n > 0 ? zt_n / dt_n : zt_n > 0 ? 99 : 1;
  const zb_rate = s.zb_rate ?? 0;

  let level: string, note: string;
  if (zb_rate >= 0.45 || ratio < 0.5) {
    level = "冰点"; note = "封板大面积失败或跌停远多于涨停，接力必亏";
  } else if (zb_rate >= 0.30 || ratio < 1) {
    level = "退潮"; note = "封板质量差于常态，赚钱效应转负";
  } else if (zt_n >= 80 && zb_rate < 0.20 && ratio >= 2) {
    level = "亢奋"; note = "涨停家数与封板质量同步走高，情绪处于高位";
  } else if (zb_rate < 0.20 && ratio >= 1.5) {
    level = "修复"; note = "封板扎实且多头占优，情绪在回暖";
  } else {
    level = "分歧"; note = "多空力量接近，方向未定";
  }
  rules.push(`等级=${level}（炸板率${(zb_rate * 100).toFixed(1)}% / 涨跌停比${ratio === 99 ? "无跌停" : ratio.toFixed(2)}）`);

  const lbr = s.lbr ?? 0;
  const weak_seal = zb_rate >= 0.30;
  const weak_relay = lbr < 20;
  const zb_txt = `${(zb_rate * 100).toFixed(1)}%`;
  let conflict: string;
  if (zt_n === 0) {
    conflict = dt_n > 0
      ? `全面失守：涨停 0 家、跌停 ${dt_n} 家，无任何封板与接力样本`
      : "无涨停亦无跌停，全市场无封板样本";
  } else if (weak_seal && weak_relay) {
    conflict = `双重压制：炸板率${zb_txt}说明封住也守不住，连板仅占涨停${lbr.toFixed(1)}%说明没人愿意接力`;
  } else if (weak_seal) {
    conflict = `承接偏弱但接力仍在：炸板率${zb_txt}偏高，但连板占比${lbr.toFixed(1)}%尚可，属换手接力而非死封`;
  } else if (weak_relay) {
    conflict = `接力断层：封板质量尚可（炸板率${zb_txt}），但连板仅占${lbr.toFixed(1)}%，涨停多为一日游`;
  } else {
    conflict = `承接与接力同步健康：炸板率${zb_txt}、连板占比${lbr.toFixed(1)}%`;
  }
  rules.push(conflict);

  // 断层扫 2..max_lb-1，不含最高档 —— 最高板的上一档天然为 0。
  let gap_at = 0;
  for (let k = 2; k < s.max_lb; k++) {
    if (cnt(s, k) > 0 && cnt(s, k + 1) === 0) { gap_at = k; break; }
  }
  const tiers: string[] = [];
  if (s.lv2) tiers.push(`二板${s.lv2}家`);
  if (s.lv3) tiers.push(`三板${s.lv3}家`);
  if (s.lv4) tiers.push(`四板${s.lv4}家`);
  if (s.lv_hi) tiers.push(`五板以上${s.lv_hi}家`);
  const ladder_note = s.max_lb <= 1 ? "无连板：全部为首板，无接力样本"
    : s.max_lb <= 2 ? `空间未打开：最高仅${s.max_lb}板，无标的可接力`
    : gap_at > 0
      ? `梯队断在${gap_at}进${gap_at + 1}：${gap_at}板有${cnt(s, gap_at)}家、${gap_at + 1}板为 0 家，${gap_at}板股明日即最高标，失败无容错`
      : `梯队无下方缺口（最高${s.max_lb}板，${tiers.join("、")}），${s.max_lb}板股明日即最高标，向上无参照`;
  rules.push(ladder_note);

  // 仓位压制顺序不可颠倒：等级基准 → 跌停>涨停 → 断层。
  let cap = CAP_BY_LEVEL[level] ?? 0.5;
  const cap_note: string[] = [];
  if (level === "亢奋") cap_note.push("高位不加仓");
  if (dt_n > zt_n) {
    cap = Math.min(cap, 0.2);
    cap_note.push(`跌停${dt_n}家 > 涨停${zt_n}家，赚钱效应为负，仓位上限 2 成`);
  }
  if (gap_at > 0) {
    const hard = gap_at <= 3 ? 0.2 : 0.3;
    if (cap > hard) {
      cap = hard;
      cap_note.push(`断层${gap_at}进${gap_at + 1}，上限压至 ${Math.round(hard * 10)} 成`);
    } else {
      cap_note.push(`断层${gap_at}进${gap_at + 1}（已在仓位上限内）`);
    }
  }

  return {
    level, level_note: note, conflict, ladder_note, gap_at,
    cap_pct: Math.round(cap * 100), cap_note, rules,
    brief: `${level}｜${conflict.split("：")[0]}｜仓位≤${Math.round(cap * 100)}%`,
  };
}
