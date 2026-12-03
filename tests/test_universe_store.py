"""웹앱에서 고친 매매 종목(universe 표)을 엔진이 쓰는지."""

from trading.config import Settings
from trading.core.models import Instrument, Market
from trading.engine.factory import with_store_universe
from trading.storage.memory import MemoryStore
from trading.universe import merge_store_universe

KR, US = Market.KR, Market.US
TOML = {
    KR: [Instrument(market=KR, symbol="005930", name="삼성전자")],
    US: [Instrument(market=US, symbol="AAPL", name="Apple", exchange="NASDAQ")],
}


def test_market_with_rows_uses_store_list_other_keeps_toml():
    rows = [
        {"market": "KR", "symbol": "000660", "name": "SK하이닉스", "exchange": None},
        {"market": "KR", "symbol": "035420", "name": "NAVER", "exchange": None},
    ]
    merged = merge_store_universe(TOML, rows)
    assert [i.symbol for i in merged[KR]] == ["000660", "035420"]
    assert merged[US] == TOML[US]  # 표에 미국 줄이 없으면 toml 그대로


def test_bad_rows_are_skipped():
    rows = [
        {"market": "KR", "symbol": "5930", "name": "", "exchange": None},  # 6자리 아님
        {"market": "US", "symbol": "MSFT", "name": "", "exchange": None},  # 거래소 없음
        {"market": "JP", "symbol": "7203", "name": "", "exchange": None},
        {"market": "US", "symbol": "NVDA", "name": "NVIDIA", "exchange": "NASDAQ"},
        {"market": "US", "symbol": "NVDA", "name": "중복", "exchange": "NASDAQ"},
    ]
    merged = merge_store_universe(TOML, rows)
    assert merged[KR] == TOML[KR]
    assert merged[US] == [Instrument(market=US, symbol="NVDA", name="NVIDIA", exchange="NASDAQ")]


def test_store_errors_fall_back_to_toml():
    store = MemoryStore()
    store.fail_on.add("get_universe_rows")
    settings = Settings(_env_file=None)
    assert with_store_universe(TOML, store, settings) == TOML

    ok = MemoryStore()
    ok.universe_rows = [{"market": "US", "symbol": "JPM", "name": "", "exchange": "NYSE"}]
    assert [i.symbol for i in with_store_universe(TOML, ok, settings)[US]] == ["JPM"]
