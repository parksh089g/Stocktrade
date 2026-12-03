// 매매 종목 목록: 웹앱에서 고친 목록(universe 표)과 기본 목록(config/universe.toml).
// 엔진 규칙(trading/universe.py merge_store_universe)과 같다:
// 시장에 웹앱 목록이 한 줄이라도 있으면 그 시장은 웹앱 목록만, 없으면 기본 목록을 쓴다.
import { EXCHANGES, type Exchange, type Market, type UniverseRow } from "./types";

const BUILT_IN = typeof __DEFAULT_UNIVERSE__ === "undefined" ? [] : __DEFAULT_UNIVERSE__;

/** 빌드에 들어간 기본 목록(config/universe.toml) */
export function defaultUniverse(market: Market): UniverseRow[] {
  return BUILT_IN.filter((r) => r.market === market).map((r) => ({
    market,
    symbol: r.symbol,
    name: r.name,
    exchange: (r.exchange as Exchange | null) ?? null,
  }));
}

export interface MarketUniverse {
  rows: UniverseRow[];
  /** true면 웹앱 목록, false면 기본 목록을 쓰는 중 */
  custom: boolean;
}

export function effectiveUniverse(market: Market, stored: UniverseRow[], defaults = defaultUniverse(market)): MarketUniverse {
  const mine = stored.filter((r) => r.market === market);
  return mine.length ? { rows: mine, custom: true } : { rows: defaults, custom: false };
}

export interface UniverseInput {
  market: Market;
  symbol: string;
  name: string;
  exchange: string;
}

/** 입력을 다듬어 표에 넣을 행으로. 맞지 않으면 사람이 읽을 이유를 던진다(DB 검사와 같은 규칙). */
export function parseUniverseInput(input: UniverseInput): UniverseRow {
  const name = input.name.trim().slice(0, 40);
  if (input.market === "KR") {
    const symbol = input.symbol.trim();
    if (!/^\d{6}$/.test(symbol)) throw new Error("국내 종목코드는 숫자 6자리입니다(예: 005930)");
    return { market: "KR", symbol, name, exchange: null };
  }
  const symbol = input.symbol.trim().toUpperCase();
  if (!/^[A-Z][A-Z.]{0,9}$/.test(symbol)) throw new Error("미국 티커는 영문 대문자입니다(예: AAPL, BRK.B)");
  if (!EXCHANGES.includes(input.exchange as Exchange)) throw new Error("거래소를 고르세요(NASDAQ, NYSE, AMEX)");
  return { market: "US", symbol, name, exchange: input.exchange as Exchange };
}
