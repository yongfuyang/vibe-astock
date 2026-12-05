/**
 * 龙头挖掘（移植自 longtou 仓库）——作为「复盘」下的一个子菜单。
 *
 * 迁移范围：longtou 的「市场情绪」诊断规则 + 连板梯队 + 题材矩阵三块。
 * 不另起 FastAPI / SQLite：直接复用 vibe-astock 已有的短线端点，
 * 把同一天的读数映射成 longtou 的 Sentiment 后按它的规则给结论。
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { CalendarDays, Flame, Grid3x3, Layers, Monitor, RefreshCw, RotateCcw } from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageTabs, type PageTab } from "@/components/ui/PageTabs";
import { Disclaimer } from "@/components/ui/Disclaimer";
import { cn } from "@/lib/utils";
import { LOADING, badDayReason, loadBlocks, loadEmotion, type DayHead, type Panel } from "@/shortline/api";
import { BoardLadderPanel } from "@/shortline/BoardLadderPanel";
import { ConsecPremiumCard, LadderCard, MoneyEffectCard, PromotionCard } from "@/shortline/EmotionCards";
import { Slot } from "@/shortline/TodayTab";
import { ThemeRotationSection } from "@/shortline/ThemeRotationPanel";
import type { BoardLadderResult, ConsecPremium, EmotionResult, FactsResult, LadderGap, MoneyEffect, Promotion, ThemeRotationResult } from "@/shortline/types";
import { buildSentiment, diagnose } from "../longtou/calc";
import { DiagnosisPanel } from "../longtou/DiagnosisPanel";

type Tab = "market" | "ladder" | "themes" | "full";
const TABS: PageTab<Tab>[] = [
  { key: "market", label: "市场情绪", icon: Flame },
  { key: "ladder", label: "龙头梯队", icon: Layers },
  { key: "themes", label: "题材矩阵", icon: Grid3x3 },
  { key: "full", label: "完整复刻", icon: Monitor },
];
const isTab = (v: string | undefined): v is Tab => TABS.some((t) => t.key === v);
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const OFF = { available: false } as const;

export function Longtou() {
  const { tab: rawTab } = useParams();
  const tab: Tab = isTab(rawTab) ? rawTab : "market";
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const picked = params.get("date");
  const date = picked && ISO_DAY.test(picked) ? picked : undefined;

  const [head, setHead] = useState<DayHead | null>(null);
  const [defaultDay, setDefaultDay] = useState<string | null>(null);
  const [emotion, setEmotion] = useState<Panel<EmotionResult>>(LOADING);
  const [facts, setFacts] = useState<Panel<FactsResult>>(LOADING);
  const [ladder, setLadder] = useState<Panel<BoardLadderResult>>(LOADING);
  const [rotation, setRotation] = useState<Panel<ThemeRotationResult>>(LOADING);
  const [busy, setBusy] = useState(false);
  const [frameKey, setFrameKey] = useState(0);
  const seq = useRef(0);

  const load = useCallback(async (refresh: boolean) => {
    const my = ++seq.current;
    setBusy(true);
    setEmotion(LOADING); setFacts(LOADING); setLadder(LOADING); setRotation(LOADING);
    const got = await loadEmotion({ date, refresh });
    if (my !== seq.current) return;
    setHead(got.head);
    setDefaultDay(got.defaultDay);
    setEmotion(got.emotion);
    const day = got.head.day;
    if (!day) { setBusy(false); return; }
    const [f, l, r] = await Promise.all([
      loadBlocks("shortline_facts", ["facts"], day, refresh),
      loadBlocks("shortline_ladder", ["ladder"], day, refresh),
      loadBlocks("shortline_rotation", ["rotation"], day, refresh),
    ]);
    if (my !== seq.current) return;
    setFacts(f.facts as Panel<FactsResult>);
    setLadder(l.ladder as Panel<BoardLadderResult>);
    setRotation(r.rotation as Panel<ThemeRotationResult>);
    setBusy(false);
  }, [date]);

  useEffect(() => { void load(false); }, [load]);

  const setDate = (d: string | null) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (d) next.set("date", d); else next.delete("date");
    return next;
  });
  const pickTab = (t: Tab) => navigate({ pathname: t === "market" ? "/longtou" : `/longtou/${t}`, search: params.toString() ? `?${params}` : "" });

  const em = emotion.state === "done" ? emotion.result : null;
  const fa = facts.state === "done" ? facts.result : null;
  const ld = ladder.state === "done" ? ladder.result : null;
  const day = head?.day ?? null;
  const bad = badDayReason(emotion);
  const s = day ? buildSentiment(day, em, fa, ld) : null;
  const d = s ? diagnose(s) : null;

  return (
    <div>
      <PageHeader
        title="龙头挖掘"
        subtitle={`${day ? `${day} · ` : ""}longtou 的情绪诊断、连板梯队与题材矩阵，接在 vibe-astock 同一份数据上`}
        actions={tab === "full" ? (
          <button type="button" onClick={() => setFrameKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
            title="重新加载完整复刻页">
            <RefreshCw className="h-3.5 w-3.5" /> 重载页面
          </button>
        ) : (
          <>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1 text-xs text-muted-foreground">
              <CalendarDays className="h-3.5 w-3.5" />
              <span className="sr-only">复盘日</span>
              <input type="date" aria-label="复盘日" value={date ?? day ?? ""} max={defaultDay ?? undefined}
                onChange={(ev) => setDate(ev.target.value || null)}
                className="bg-transparent text-foreground outline-none [color-scheme:dark]" />
            </label>
            {date && (
              <button type="button" onClick={() => setDate(null)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
                title="回到默认的复盘日">
                <RotateCcw className="h-3.5 w-3.5" /> 回到默认
              </button>
            )}
            <button type="button" onClick={() => void load(true)} disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50">
              <RefreshCw className={cn("h-3.5 w-3.5", busy && "animate-spin")} /> 刷新
            </button>
          </>
        )}
      />

      <p className="mb-3 rounded-lg border border-border/60 px-3 py-2 text-[12px] text-muted-foreground">
        {tab === "full"
          ? "完整复刻保留 longtou 原单页的 12 个标签；数据由 vibe-astock 的短线端点适配，能对上的字段用实时数据，对不上的保留内嵌快照或显示「—」。"
          : "longtou 原仓库用独立 FastAPI + SQLite；这里只移植它的判定规则和展示口径，数据仍走 vibe-astock 的短线端点，缺失照实标为「—」，不补 0。"}
      </p>

      <PageTabs label="龙头挖掘的分页" value={tab} onChange={pickTab} options={TABS} />

      {bad && tab !== "full" ? (
        <p role="status" className="glass p-6 text-sm text-muted-foreground">{bad}，这一天没有可复盘的盘面。</p>
      ) : tab === "full" ? (
        <div className="overflow-auto rounded-xl border border-border/60 bg-[#323337]">
          <iframe
            key={frameKey}
            title="longtou 完整复刻"
            src="/longtou-full.html"
            className="block h-[calc(100vh-20rem)] min-h-[680px] w-full min-w-[1230px]"
          />
        </div>
      ) : tab === "market" ? (
        <div className="space-y-4">
          <Slot p={emotion} title="情绪诊断" minH="min-h-[12rem]">
            {() => s && d ? <DiagnosisPanel date={day ?? s.date} s={s} d={d} /> : <p className="text-sm text-muted-foreground">诊断需要当日涨停/跌停读数，先取到数据再看。</p>}
          </Slot>
          <Slot p={emotion} title="情绪四项" minH="min-h-[10rem]">
            {(r) => (
              <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
                <MoneyEffectCard me={r.money_effect ?? (OFF as MoneyEffect)} />
                <PromotionCard pr={r.promotion ?? (OFF as Promotion)} />
                <ConsecPremiumCard cp={r.consec_premium ?? (OFF as ConsecPremium)} />
                <LadderCard lg={r.ladder_gap ?? (OFF as LadderGap)} />
              </div>
            )}
          </Slot>
        </div>
      ) : tab === "ladder" ? (
        <Slot p={ladder} title="连板天梯">{(r) => <BoardLadderPanel r={r} />}</Slot>
      ) : (
        <ThemeRotationSection p={rotation} />
      )}

      <Disclaimer />
    </div>
  );
}
