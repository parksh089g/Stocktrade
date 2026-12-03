// 성적: 시장별 지수 대비 수익 곡선과 전략별 성적표. 기록은 2026-11-10부터 쌓인다.
import { EquityChart } from "../components/EquityChart";
import { Card, Empty, LoadError, Loading, PnL, Pct, strategyColor } from "../components/ui";
import { useApp, useAsync } from "../hooks";
import { formatDateKey, formatKstDay, formatPercent, marketLabel, strategyLabel, symbolName } from "../lib/format";
import { equityPoints, indexed, strategyStats, type StrategyStats } from "../lib/performance";
import { positionViews, STRATEGY_ORDER } from "../lib/portfolio";
import { screenItems, verdictLabel, verdictStats, type ScreenItem } from "../lib/screens";
import { MARKETS, type Market } from "../lib/types";

const MIN_POINTS = 2;

function StrategyBlock({ s }: { s: StrategyStats }) {
  return (
    <li class="row">
      <div class="row-top">
        <i class="swatch" style={{ background: strategyColor(s.strategy) }} aria-hidden="true" />
        <span class="name">{strategyLabel(s.strategy, true)}</span>
      </div>
      <dl class="kv">
        <div>
          <dt>끝난 거래</dt>
          <dd>{s.closedTrades}건</dd>
        </div>
        <div>
          <dt>승률</dt>
          <dd>{s.winRate === null ? "—" : formatPercent(s.winRate, { digits: 0 })}</dd>
        </div>
        <div>
          <dt>평균 수익률</dt>
          <dd>
            <Pct ratio={s.avgReturn} />
          </dd>
        </div>
        <div>
          <dt>실현손익</dt>
          <dd>
            <PnL value={s.closedTrades ? s.realized : null} market={s.market} compact />
          </dd>
        </div>
        <div>
          <dt>보유 중</dt>
          <dd>{s.openCount}종목</dd>
        </div>
        <div>
          <dt>평가손익</dt>
          <dd>
            <PnL value={s.unrealized} market={s.market} compact />
          </dd>
        </div>
      </dl>
    </li>
  );
}

const VETO_SHOWN = 10;

/** 악재 판정(섀도 모드) 성적: 거부했을 종목과 통과한 종목이 판정 뒤 어떻게 움직였는지. */
function ScreenCard({ items }: { items: ScreenItem[] }) {
  const stats = verdictStats(items);
  const vetoes = items.filter((i) => i.verdict === "VETO").slice(0, VETO_SHOWN);
  return (
    <section>
      <h2 class="section-title">AI 악재 판정</h2>
      <Card>
        <h2>판정 뒤 수익률</h2>
        <p class="basis">기록만 하고 주문에는 반영하지 않았습니다 · 판정한 날 전날 종가 → 마지막 실행 가격</p>
        {items.length === 0 ? (
          <Empty>판정 기록이 없습니다. 설정 → AI 기능에서 악재 판정을 '기록만'으로 켜면 쌓입니다.</Empty>
        ) : (
          <>
            <ul class="rows">
              {stats
                .filter((s) => s.count > 0)
                .map((s) => (
                  <li key={s.verdict} class="row">
                    <div class="row-top">
                      <span class="name">{verdictLabel(s.verdict)}</span>
                      <span class="muted small">{s.count}건</span>
                    </div>
                    <dl class="kv">
                      <div>
                        <dt>평균 수익률</dt>
                        <dd>
                          <Pct ratio={s.avgReturn} />
                        </dd>
                      </div>
                      <div>
                        <dt>오른 비율</dt>
                        <dd>{s.upRate === null ? "—" : formatPercent(s.upRate, { digits: 0 })}</dd>
                      </div>
                      <div>
                        <dt>계산한 건</dt>
                        <dd>{s.measured}건</dd>
                      </div>
                    </dl>
                  </li>
                ))}
            </ul>
            <p class="basis">
              '거부했을 것'의 평균 수익률이 '통과'보다 꾸준히 낮아야 판정을 매수에 반영할 만합니다. 4~8주 쌓인 뒤에 보세요.
            </p>
          </>
        )}
      </Card>
      {vetoes.length > 0 && (
        <Card>
          <h2>거부했을 매수</h2>
          <ul class="rows">
            {vetoes.map((v) => (
              <li key={`${v.runId}|${v.symbol}`} class="row">
                <a class="row-link" href={`/runs/${v.runId}`}>
                  <div class="row-top">
                    <span class="name">{symbolName(v.symbol)}</span>
                    <span class="muted small">{formatKstDay(v.startedAt)}</span>
                    <span class="end">
                      <Pct ratio={v.ret} />
                    </span>
                  </div>
                  <div class="reason">{v.reason}</div>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  );
}

export function Performance() {
  const { source, mode, tick } = useApp();
  const data = useAsync(async () => {
    const [history, orders, positions, snapshots, screens] = await Promise.all([
      source.equityHistory(mode),
      source.filledOrders(mode),
      source.listPositions(mode),
      source.latestSnapshots(mode),
      source.screenHistory(mode),
    ]);
    return { history, orders, positions, snapshots, screens };
  }, [mode, tick]);

  if (data.error && !data.data) return <LoadError error={data.error} />;
  if (!data.data) return <Loading />;
  const { history, orders, positions, snapshots, screens } = data.data;
  const prices = Object.fromEntries(MARKETS.map((m) => [m, snapshots[m]?.prices ?? {}]));
  const stats = strategyStats(orders, positionViews(positions, prices, new Map()));

  const statsFor = (m: Market) =>
    stats
      .filter((s) => s.market === m)
      .sort((a, b) => STRATEGY_ORDER.indexOf(a.strategy) - STRATEGY_ORDER.indexOf(b.strategy));

  return (
    <div class={data.loading ? "stale" : ""}>
      {data.error && <LoadError error={data.error} />}
      {MARKETS.map((m) => {
        const points = indexed(equityPoints(history, m));
        const benchName = history.find((r) => r.market === m && r.benchmark)?.benchmark?.name ?? (m === "KR" ? "KODEX 200" : "SPY");
        const first = points[0];
        const last = points[points.length - 1];
        return (
          <section key={m}>
            <h2 class="section-title">{marketLabel(m)}</h2>
            <Card>
              <h2>계좌 vs {benchName}</h2>
              {points.length < MIN_POINTS || !first || !last ? (
                <Empty>
                  기록이 쌓이는 중입니다({points.length}일). 매매 실행이 이틀 이상 쌓이면 곡선이 보입니다.
                </Empty>
              ) : (
                <>
                  <p class="basis">
                    {formatDateKey(first.date)}=100 · 계좌 <Pct ratio={last.account / 100 - 1} />
                    {last.bench !== null && (
                      <>
                        {" "}
                        · {benchName} <Pct ratio={last.bench / 100 - 1} />
                      </>
                    )}
                  </p>
                  <EquityChart points={points} benchName={benchName} />
                </>
              )}
            </Card>
            <Card>
              <h2>전략별 성적</h2>
              <p class="basis">체결 가격 기준, 수수료·세금 제외</p>
              {statsFor(m).length === 0 ? (
                <Empty>체결된 거래가 아직 없습니다.</Empty>
              ) : (
                <ul class="rows">
                  {statsFor(m).map((s) => (
                    <StrategyBlock key={s.strategy} s={s} />
                  ))}
                </ul>
              )}
            </Card>
          </section>
        );
      })}
      <ScreenCard items={screenItems(screens, prices)} />
      <p class="basis" style={{ padding: "0 2px" }}>
        수익 곡선은 하루 한 점(그날 첫 매매 실행)입니다. 입금·출금이 있으면 그날 곡선이 튈 수 있습니다.
      </p>
    </div>
  );
}
