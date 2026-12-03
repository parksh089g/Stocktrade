import { describe, expect, it } from "vitest";
import { nextRuns, nextTime, SCHEDULE } from "../src/lib/schedule";
// 엔진 예약을 부르는 Cloudflare Worker의 표(글자 그대로 읽는다)
import worker from "../../scheduler/worker.js?raw";

describe("예약 실행 시각", () => {
  it("scheduler/worker.js의 표와 같다", () => {
    const crons = [...worker.matchAll(/\["([\w-]+)\.yml", "([^"]+)"\]/g)].map((m) => `${m[1]}|${m[2]}`).sort();
    const mine = SCHEDULE.map((s) => `${s.kind}-${s.market.toLowerCase()}|${s.cron}`).sort();
    expect(mine).toEqual(crons);
  });

  it("다음 실행 시각을 찾는다(주말은 건너뜀)", () => {
    // 2026-10-30 금요일 09:00 KST(00:00 UTC) → 국내 다음 매매는 월요일 08:40 KST(일 23:40 UTC)
    expect(nextTime("40 23 * * 0-4", new Date("2026-10-30T00:00:00Z")).toISOString()).toBe("2026-11-01T23:40:00.000Z");
    expect(nextTime("17 4 * * 1-5", new Date("2026-10-30T00:00:00Z")).toISOString()).toBe("2026-10-30T04:17:00.000Z");
  });

  it("시장별로 종류마다 다음 한 번씩, 백업은 빼고 이른 순서로", () => {
    const runs = nextRuns("KR", new Date("2026-10-26T00:00:00Z")); // 월 09:00 KST
    expect(runs.map((r) => [r.kind, r.at.toISOString()])).toEqual([
      ["stoploss", "2026-10-26T04:17:00.000Z"],
      ["preview", "2026-10-26T23:17:00.000Z"],
      ["trade", "2026-10-26T23:40:00.000Z"],
    ]);
  });
});
