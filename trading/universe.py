"""매매 대상 종목 목록(config/universe.toml) 읽기."""

import logging
import re
import tomllib
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any

from trading.core.models import Instrument, Market

logger = logging.getLogger(__name__)

Universe = dict[Market, list[Instrument]]
# 웹앱에서 넣은 종목 확인(schema.sql의 universe_symbol 제약과 같다)
_SYMBOL = {Market.KR: re.compile(r"^[0-9]{6}$"), Market.US: re.compile(r"^[A-Z][A-Z.]{0,9}$")}
_EXCHANGES = {"NASDAQ", "NYSE", "AMEX"}

# 계좌 성적을 견줄 시장 지수 ETF. 엔진은 매매 실행마다 종가를 기록하고(웹앱 수익 곡선),
# 백테스트는 비교 기준으로 쓴다. 매매 대상은 아니다.
BENCHMARKS: dict[Market, Instrument] = {
    Market.KR: Instrument(market=Market.KR, symbol="069500", name="KODEX 200"),
    Market.US: Instrument(market=Market.US, symbol="SPY", name="S&P500(SPY)", exchange="AMEX"),
}


def load_universe(path: str | Path) -> Universe:
    with open(path, "rb") as f:
        data = tomllib.load(f)
    unknown = set(data) - {m.value for m in Market}
    if unknown:
        raise ValueError(f"{path}: 알 수 없는 시장 {sorted(unknown)}")

    universe: Universe = {}
    for market in Market:
        items = [Instrument(market=market, **item) for item in data.get(market.value, [])]
        symbols = [i.symbol for i in items]
        if len(symbols) != len(set(symbols)):
            raise ValueError(f"{path}: {market} 종목이 중복됐습니다")
        universe[market] = items
    return universe


def merge_store_universe(universe: Universe, rows: Iterable[Mapping[str, Any]]) -> Universe:
    """웹앱에서 고친 종목(universe 표)으로 시장별 목록을 바꾼다.

    한 시장에 맞는 줄이 하나라도 있으면 그 시장은 표의 목록을 쓰고, 없으면 toml 목록을 그대로 쓴다.
    형식이 틀린 줄은 로그만 남기고 뺀다(표 제약이 먼저 막지만 한 번 더 본다).
    """
    found: dict[Market, list[Instrument]] = {}
    for row in rows:
        try:
            market = Market(str(row.get("market")))
            symbol = str(row.get("symbol") or "").strip()
            exchange = row.get("exchange") or None
            if not _SYMBOL[market].match(symbol):
                raise ValueError(f"종목 코드 형식 오류: {symbol!r}")
            if market is Market.US and exchange not in _EXCHANGES:
                raise ValueError(f"{symbol}: 미국 종목은 거래소(NASDAQ, NYSE, AMEX)가 필요합니다")
            if market is Market.KR:
                exchange = None
            inst = Instrument(
                market=market, symbol=symbol, name=str(row.get("name") or ""), exchange=exchange
            )
        except ValueError as e:
            logger.warning("웹앱 종목 목록의 줄을 건너뜁니다: %s", e)
            continue
        items = found.setdefault(market, [])
        if all(i.symbol != inst.symbol for i in items):
            items.append(inst)
    merged = dict(universe)
    for market, items in found.items():
        logger.info("%s 종목은 웹앱 목록(%d개)을 씁니다", market, len(items))
        merged[market] = items
    return merged
