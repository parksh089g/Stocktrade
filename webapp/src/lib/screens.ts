// 악재 판정(섀도 모드) 성적: 판정한 뒤 그 종목이 얼마나 움직였는지를 판정별로 모은다.
// 4~8주 기록을 보고 "거부했을 것(VETO)"을 실제 매수에 반영할지 정하는 데 쓴다.
// 수익률 = 지금 가격(마지막 실행 가격) ÷ 판정한 실행의 가격(전날 종가) - 1. 둘 중 하나라도 모르면 —.
import { localDateKey, toNum } from "./format";
import type { Market, Num, ScreenRun, Verdict } from "./types";

export interface ScreenItem {
  runId: number;
  market: Market;
  symbol: string;
  strategy: string;
  verdict: Verdict;
  reason: string;
  startedAt: string;
  entry: number | null;
  latest: number | null;
  ret: number | null;
}

export interface VerdictStats {
  verdict: Verdict;
  count: number;
  measured: number; // 수익률을 계산할 수 있었던 판정 수
  avgReturn: number | null;
  upRate: number | null; // 오른 비율
}

export const VERDICTS: readonly Verdict[] = ["VETO", "OK", "UNKNOWN"];

/**
 * 판정을 한 줄씩 펼친다(최근 순서). 같은 날 같은 종목·판정이 여러 번(백업 실행 등) 나오면 처음 것만 쓴다.
 * latest는 시장별 지금 가격(마지막 실행의 prices).
 */
export function screenItems(
  runs: ScreenRun[],
  latest: Partial<Record<Market, Record<string, Num>>>,
): ScreenItem[] {
  const seen = new Set<string>();
  const items: ScreenItem[] = [];
  const ordered = [...runs].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
  for (const run of ordered) {
    const day = localDateKey(run.startedAt, run.market);
    for (const s of run.screens) {
      const key = `${run.market}|${s.symbol}|${day}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const entry = toNum(run.prices[s.symbol]);
      const now = toNum(latest[run.market]?.[s.symbol]);
      items.push({
        runId: run.runId,
        market: run.market,
        symbol: s.symbol,
        strategy: s.strategy,
        verdict: s.verdict,
        reason: s.reason,
        startedAt: run.startedAt,
        entry,
        latest: now,
        ret: entry && now !== null ? now / entry - 1 : null,
      });
    }
  }
  return items.reverse();
}

export function verdictStats(items: ScreenItem[]): VerdictStats[] {
  return VERDICTS.map((verdict) => {
    const mine = items.filter((i) => i.verdict === verdict);
    const rets = mine.map((i) => i.ret).filter((r): r is number => r !== null);
    return {
      verdict,
      count: mine.length,
      measured: rets.length,
      avgReturn: rets.length ? rets.reduce((a, b) => a + b, 0) / rets.length : null,
      upRate: rets.length ? rets.filter((r) => r > 0).length / rets.length : null,
    };
  });
}

export function verdictLabel(verdict: Verdict): string {
  return verdict === "VETO" ? "거부했을 것" : verdict === "OK" ? "통과" : "판정 못 함";
}
