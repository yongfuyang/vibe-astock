import assert from "node:assert/strict";
import test from "node:test";
import { buildSentiment, diagnose, type LongtouSentiment } from "../src/verticals/finance/longtou/calc.ts";

const S = (x: Partial<LongtouSentiment> = {}): LongtouSentiment => ({
  date: "2026-12-04", zt_n: 37, dt_n: 12, zb_n: 18, lb_n: 10, sb_n: 3,
  lv_hi: 1, lv2: 6, lv3: 3, lv4: 0, max_lb: 5, st_cnt: 0,
  lbr: 27, zb_rate: 0.31, base: 51, no_data: false, ...x,
});

test("longtou：涨停跌停都为 0 是无数据，不是冰点", () => {
  const d = diagnose(S({ zt_n: 0, dt_n: 0, no_data: true }));
  assert.equal(d.level, "无数据");
  assert.equal(d.cap_pct, 0);
  assert.match(d.rules[0]!, /未取到快照而非真实冰点/);
});

test("longtou：0 涨停但跌停 >0 是全面失守，等级按跌停压到冰点", () => {
  const d = diagnose(S({ zt_n: 0, dt_n: 12, lbr: 0, zb_rate: 0, base: -100 }));
  assert.equal(d.level, "冰点");
  assert.match(d.conflict, /全面失守/);
  assert.equal(d.cap_pct, 10);
});

test("longtou：炸板高 + 连板占比低 = 双重压制，断层再压仓位", () => {
  const d = diagnose(S({ zt_n: 37, dt_n: 12, zb_rate: 0.31, lbr: 12, lv4: 0, max_lb: 5 }));
  assert.equal(d.level, "退潮");
  assert.match(d.conflict, /双重压制/);
  assert.equal(d.gap_at, 3, "三板有、四板无，最低缺口在 3 进 4；不能扫到最高板本身");
  assert.equal(d.cap_pct, 20);
  assert.ok(d.cap_note.some((x) => x.includes("断层3进4")));
});

test("longtou：封板扎实、涨停 80+、涨跌停比 2 以上是亢奋，但高位不加仓", () => {
  const d = diagnose(S({ zt_n: 88, dt_n: 40, zb_rate: 0.1, lbr: 25, lv4: 2, lv3: 5, lv2: 10, max_lb: 5 }));
  assert.equal(d.level, "亢奋");
  assert.equal(d.cap_pct, 70);
  assert.ok(d.cap_note.includes("高位不加仓"));
});

test("longtou：把 vibe-astock 的端点读数映射成 longtou 口径", () => {
  const s = buildSentiment("2026-12-04",
    { date: "2026-12-04", promotion: { available: true, limit_up_count: 20 }, ladder_gap: { available: true, highest: 5, tiers: { "2": 4, "3": 2, "4": 0, "5": 1 } } },
    { date: "2026-12-04", seal_quality: { available: true, total: 20, broken_pool: 6, broken_rate: 0.23 }, loss_effect: { available: true, market_limit_down: 5 } },
    { date: "2026-12-04", prev_date: "2026-12-03", ladder: { available: true, highest: 5, levels: [
      { boards: 2, stocks: [], fell: [], base: null, promoted: null, rate: null },
      { boards: 3, stocks: [], fell: [], base: null, promoted: null, rate: null },
      { boards: 4, stocks: [], fell: [], base: null, promoted: null, rate: null },
      { boards: 5, stocks: [], fell: [], base: null, promoted: null, rate: null },
    ] } });
  assert.equal(s.zt_n, 20);
  assert.equal(s.dt_n, 5);
  assert.equal(s.zb_rate, 0.23);
  assert.equal(s.lb_n, 0, "天梯有层级但都是空池时，连板家数按 0，不拿聚合 tiers 兜底");
  assert.equal(s.max_lb, 5);
  assert.equal(s.lbr, 0);
  assert.equal(s.base, 60);
});
