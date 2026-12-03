// 예약 실행 시각(scheduler/worker.js의 SCHEDULE과 같아야 한다. tests/schedule.test.ts가 확인).
// 홈 화면에 시장별 다음 실행을 보여 준다. 휴장일은 모르니(엔진이 건너뜀) 평일 기준이다.
import type { Market } from "./types";

export type RunKind = "preview" | "trade" | "stoploss";

export interface ScheduledRun {
  market: Market;
  kind: RunKind;
  cron: string; // UTC "분 시 * * 요일범위"
  backup?: boolean; // 앞 실행이 오류였을 때만 일하는 백업
}

export const SCHEDULE: readonly ScheduledRun[] = [
  { market: "KR", kind: "preview", cron: "17 23 * * 0-4" },
  { market: "KR", kind: "trade", cron: "40 23 * * 0-4" },
  { market: "KR", kind: "trade", cron: "47 0 * * 1-5", backup: true },
  { market: "KR", kind: "stoploss", cron: "17 4 * * 1-5" },
  { market: "US", kind: "preview", cron: "17 14 * * 1-5" },
  { market: "US", kind: "trade", cron: "40 14 * * 1-5" },
  { market: "US", kind: "trade", cron: "17 16 * * 1-5", backup: true },
  { market: "US", kind: "stoploss", cron: "47 17 * * 1-5" },
];

export const KIND_LABEL: Record<RunKind, string> = {
  preview: "주문 예정 알림",
  trade: "매매",
  stoploss: "손절 확인",
};

function parse(cron: string): { minute: number; hour: number; days: Set<number> } {
  const [minute, hour, , , dow] = cron.split(" ");
  const [lo, hi = lo] = (dow ?? "").split("-").map(Number);
  const days = new Set<number>();
  for (let d = lo ?? 0; d <= (hi ?? 6); d++) days.add(d);
  return { minute: Number(minute), hour: Number(hour), days };
}

/** now 뒤에 처음 오는 실행 시각(UTC). */
export function nextTime(cron: string, now: Date): Date {
  const { minute, hour, days } = parse(cron);
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, minute);
  for (let i = 0; i <= 7; i++) {
    const t = new Date(base + i * 86_400_000);
    if (t > now && days.has(t.getUTCDay())) return t;
  }
  throw new Error(`cron 형식 오류: ${cron}`);
}

export interface NextRun {
  kind: RunKind;
  at: Date;
}

/** 시장별 다음 실행들(백업 제외), 이른 순서. 종류마다 다음 한 번씩. */
export function nextRuns(market: Market, now: Date = new Date()): NextRun[] {
  return SCHEDULE.filter((s) => s.market === market && !s.backup)
    .map((s) => ({ kind: s.kind, at: nextTime(s.cron, now) }))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}
