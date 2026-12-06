/**
 * 龙头复刻 —— longtou 原单页（11 个标签）的整体复刻，作为一级栏目单独一页。
 *
 * 和「龙头挖掘」里的三个移植分页不同：这里不做 React 重写，原样加载
 * `public/longtou-full.html`，保留点阵字库、Canvas 手绘图表和全部子标签；
 * 数据由页面内 JS 调 /api/page/longtou_bootstrap / longtou_live 适配。
 *
 * 版面：这一页把侧栏以外的区域全给复刻页（Layout 对这条路由收顶栏，见 `isReplica`），
 * iframe 按原始 1230×640 的设计尺寸等比放大到铺满可用区域，
 * 屏幕上不再剩一圈空边，也不用横向滚动去找内容。控制条浮在页面自己那条标题栏上，
 * 不额外占高度。
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Maximize2, Minimize2, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";

/** 原页面的设计基准（`.app` 的 min-width / min-height，逐像素实测值） */
const BASE_W = 1230;
const BASE_H = 640;

export function LongtouReplica() {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState(1);
  const [full, setFull] = useState(true);
  const [frameKey, setFrameKey] = useState(0);

  // 按可用区域算放大倍数：宽高都装得下才取小的那个。
  // 可用区域比设计基准还小时要**缩**下去（最少 0.5），不能停在 1:1 ——
  // 这一页是 overflow-hidden 铺满的，1:1 的超出部分会被直接裁掉，看不到也滚不到。
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (!width || !height) return;
      const z = Math.min(width / BASE_W, height / BASE_H);
      setFit(Math.max(0.5, Math.round(z * 100) / 100));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const zoom = full ? fit : 1;
  // 反向缩放：iframe 内部的逻辑尺寸始终保持设计基准，再由 transform 放大到铺满
  const inner = { width: `${100 / zoom}%`, height: `${100 / zoom}%`, transform: `scale(${zoom})`, transformOrigin: "top left" } as const;

  return (
    <div ref={boxRef} className={cn("relative h-full min-h-0 w-full bg-[#323337]", full ? "overflow-hidden" : "overflow-auto")}>
      <iframe
        key={frameKey}
        title="龙头复刻"
        src="/longtou-full.html"
        style={full ? inner : undefined}
        className={cn("block border-0", !full && "h-full w-full")}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-1.5">
        <Link to="/longtou"
          className="pointer-events-auto inline-flex items-center gap-1 rounded border border-border/60 bg-card/85 px-2 py-1 text-[11px] text-muted-foreground backdrop-blur hover:text-foreground"
          title="回到龙头挖掘（三个移植分页）">
          <ArrowLeft className="h-3 w-3" /> 龙头挖掘
        </Link>
        <div className="pointer-events-auto flex items-center gap-1 rounded border border-border/60 bg-card/85 px-1.5 py-1 text-[11px] text-muted-foreground backdrop-blur">
          <span className="px-1 tabular-nums">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setFull((v) => !v)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-muted/60 hover:text-foreground"
            title={full ? "按原始尺寸显示（窗口不够时自己滚动）" : "放大铺满右侧"}>
            {full ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            {full ? "1:1" : "铺满"}
          </button>
          <button type="button" onClick={() => setFrameKey((k) => k + 1)}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-muted/60 hover:text-foreground"
            title="重新加载复刻页">
            <RefreshCw className="h-3 w-3" /> 重载
          </button>
        </div>
      </div>
    </div>
  );
}
