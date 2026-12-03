import { describe, expect, it } from "vitest";
import type { UniverseRow } from "../src/lib/types";
import { defaultUniverse, effectiveUniverse, parseUniverseInput } from "../src/lib/universe";

const KR_DEFAULT: UniverseRow[] = [{ market: "KR", symbol: "005930", name: "삼성전자", exchange: null }];

describe("effectiveUniverse", () => {
  it("웹앱 목록이 없는 시장은 기본 목록", () => {
    const stored: UniverseRow[] = [{ market: "US", symbol: "JPM", name: "", exchange: "NYSE" }];
    expect(effectiveUniverse("KR", stored, KR_DEFAULT)).toEqual({ rows: KR_DEFAULT, custom: false });
    expect(effectiveUniverse("US", stored, [])).toEqual({ rows: stored, custom: true });
  });
});

describe("defaultUniverse", () => {
  it("빌드에 config/universe.toml이 들어간다", () => {
    const kr = defaultUniverse("KR");
    expect(kr.length).toBeGreaterThan(0);
    expect(kr.every((r) => /^\d{6}$/.test(r.symbol) && r.exchange === null)).toBe(true);
    expect(defaultUniverse("US").every((r) => r.exchange !== null)).toBe(true);
  });
});

describe("parseUniverseInput", () => {
  it("국내는 6자리 숫자", () => {
    expect(parseUniverseInput({ market: "KR", symbol: " 000660 ", name: " SK하이닉스 ", exchange: "NYSE" })).toEqual({
      market: "KR",
      symbol: "000660",
      name: "SK하이닉스",
      exchange: null,
    });
    expect(() => parseUniverseInput({ market: "KR", symbol: "5930", name: "", exchange: "" })).toThrow("6자리");
  });
  it("미국은 대문자 티커와 거래소", () => {
    expect(parseUniverseInput({ market: "US", symbol: "brk.b", name: "", exchange: "NYSE" }).symbol).toBe("BRK.B");
    expect(() => parseUniverseInput({ market: "US", symbol: "AAPL", name: "", exchange: "" })).toThrow("거래소");
    expect(() => parseUniverseInput({ market: "US", symbol: "1AB", name: "", exchange: "NYSE" })).toThrow("티커");
  });
});
