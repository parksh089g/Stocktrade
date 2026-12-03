import { describe, expect, it } from "vitest";
import { screenItems, verdictStats } from "../src/lib/screens";
import type { ScreenRun } from "../src/lib/types";

const run = (id: number, startedAt: string, screens: ScreenRun["screens"], prices: Record<string, number>): ScreenRun => ({
  runId: id,
  market: "KR",
  startedAt,
  screens,
  prices,
});

const veto = (symbol: string) => ({ market: "KR" as const, symbol, strategy: "trend_ma", verdict: "VETO" as const, reason: "유상증자" });
const ok = (symbol: string) => ({ market: "KR" as const, symbol, strategy: "rsi_rebound", verdict: "OK" as const, reason: "일상 공시" });

describe("악재 판정 성적", () => {
  const runs = [
    run(1, "2026-11-24T23:40:00Z", [veto("035420"), ok("005930")], { "035420": 200000, "005930": 70000 }),
    // 같은 날 백업 실행은 한 번만 센다
    run(2, "2026-11-25T00:47:00Z", [veto("035420")], { "035420": 200000 }),
    run(3, "2026-11-26T23:40:00Z", [ok("000660")], {}),
  ];
  const latest = { KR: { "035420": 180000, "005930": 77000, "000660": 210000 } };

  it("판정마다 판정 뒤 수익률을 셈한다(최근 순서)", () => {
    const items = screenItems(runs, latest);
    expect(items.map((i) => [i.symbol, i.verdict])).toEqual([
      ["000660", "OK"],
      ["005930", "OK"],
      ["035420", "VETO"],
    ]);
    expect(items[1]?.ret).toBeCloseTo(0.1);
    expect(items[2]?.ret).toBeCloseTo(-0.1);
    expect(items[0]?.ret).toBeNull(); // 판정한 날 가격을 모른다
  });

  it("판정별로 평균 수익률과 오른 비율을 모은다", () => {
    const [v, o, u] = verdictStats(screenItems(runs, latest));
    expect([v?.count, v?.measured, v?.upRate]).toEqual([1, 1, 0]);
    expect(v?.avgReturn).toBeCloseTo(-0.1);
    expect([o?.count, o?.measured, o?.upRate]).toEqual([2, 1, 1]);
    expect(u).toMatchObject({ verdict: "UNKNOWN", count: 0, avgReturn: null, upRate: null });
  });
});
