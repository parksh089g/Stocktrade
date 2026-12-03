// 보유 종목: 전략별 보유분, 평가손익(마지막 실행 가격 기준), 산 이유, 언제 팔리는지(매도 조건).
import { Card, Empty, LoadError, Loading, PnL, Pct, StrategyChip } from "../components/ui";
import { useApp, useAsync } from "../hooks";
import { formatKst, formatPercent, formatPrice, formatQty, marketLabel, symbolName, toNum } from "../lib/format";
import { buyReasons, positionViews } from "../lib/portfolio";
import { MARKETS, type ExitInfo, type Market } from "../lib/types";

/** 손절가와 지금 가격과의 거리, 그 밖의 매도 조건 */
function ExitLines({ exit, price, market }: { exit: ExitInfo; price: number | null; market: Market }) {
  const stop = toNum(exit.stop_price);
  const gap = stop !== null && price ? stop / price - 1 : null;
  return (
    <div class="exit">
      {stop !== null && (
        <div class="small" style={{ fontWeight: 600 }}>
          손절가 {formatPrice(stop, market)}
          {gap !== null && <span class={gap > -0.03 ? "error-text" : "muted"}> · 지금보다 {formatPercent(gap, { digits: 1 })}</span>}
        </div>
      )}
      <ul class="small muted" style={{ margin: "2px 0 0", paddingLeft: "18px" }}>
        {exit.notes.slice(stop !== null ? 1 : 0).map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
    </div>
  );
}
import { basisText } from "./Home";

export function Positions() {
  const { source, mode, tick } = useApp();
  const data = useAsync(async () => {
    const [positions, snapshots, orders, exits] = await Promise.all([
      source.listPositions(mode),
      source.latestSnapshots(mode),
      source.filledOrders(mode),
      source.latestExits(mode),
    ]);
    return { positions, snapshots, orders, exits };
  }, [mode, tick]);

  if (data.error && !data.data) return <LoadError error={data.error} />;
  if (!data.data) return <Loading />;
  const { positions, snapshots, orders, exits } = data.data;
  const exitOf = (m: Market, symbol: string, strategy: string) =>
    exits[m]?.exits.find((e) => e.symbol === symbol && e.strategy === strategy);
  const prices = Object.fromEntries(MARKETS.map((m) => [m, snapshots[m]?.prices ?? {}]));
  const views = positionViews(positions, prices, buyReasons(orders)).sort(
    (a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt),
  );

  return (
    <div class={data.loading ? "stale" : ""}>
      {data.error && <LoadError error={data.error} />}
      {MARKETS.map((m) => {
        const list = views.filter((v) => v.market === m);
        const snap = snapshots[m];
        return (
          <Card key={m}>
            <h2>{marketLabel(m)}</h2>
            <p class="basis">{snap ? `가격: ${basisText(snap)}` : "가격 기록이 아직 없습니다"}</p>
            {exits[m] && <p class="basis">매도 조건: {formatKst(exits[m].startedAt)} 매매 실행 기준(전날 종가)</p>}
            {list.length === 0 ? (
              <Empty>보유 종목이 없습니다.</Empty>
            ) : (
              <ul class="rows">
                {list.map((v) => (
                  <li key={`${v.symbol}|${v.strategy}`} class="row">
                    <div class="row-top">
                      <span class="name">{symbolName(v.symbol)}</span>
                      <span class="muted small">{v.symbol}</span>
                      <StrategyChip strategy={v.strategy} />
                      <span class="end">
                        <Pct ratio={v.pnlRatio} />
                      </span>
                    </div>
                    <div class="row-top small" style={{ color: "var(--ink-2)" }}>
                      <span class="num">
                        {formatQty(v.qty)} · 평단 {formatPrice(v.avgPrice, m)} → {formatPrice(v.price, m)}
                      </span>
                      <span class="end">
                        <PnL value={v.pnl} market={m} />
                      </span>
                    </div>
                    <div class="small muted">보유 {v.heldDays}일째</div>
                    {v.reason && <div class="reason">{v.reason}</div>}
                    {(() => {
                      const exit = exitOf(m, v.symbol, v.strategy);
                      return exit ? <ExitLines exit={exit} price={v.price} market={m} /> : null;
                    })()}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
    </div>
  );
}
