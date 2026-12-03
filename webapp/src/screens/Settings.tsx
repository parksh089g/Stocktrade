// 설정: 일시정지 스위치, 매매 종목, AI 기능(LLM 키와 설정), 이 기기 알림, 보는 기록(모의투자/실전), 계정.
import { useEffect, useState } from "preact/hooks";
import { PauseCard } from "../components/PauseCard";
import { Banner, Card } from "../components/ui";
import { readStoredMode, useApp } from "../hooks";
import {
  CHEAP_MODEL,
  DEFAULT_MODEL,
  SECRET_LABEL,
  maskedHint,
  missingSources,
  secretProblem,
  settingsProblems,
} from "../lib/engine";
import { formatKst, marketLabel } from "../lib/format";
import { disablePush, enablePush, pushState, type PushState } from "../lib/push";
import {
  EXCHANGES,
  MARKETS,
  type EngineSettings,
  type EngineSettingsInput,
  type Market,
  type Mode,
  type SecretName,
  type SecretStatus,
  type UniverseRow,
} from "../lib/types";
import { effectiveUniverse, parseUniverseInput } from "../lib/universe";

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

function SecretRow(props: { name: SecretName; status?: SecretStatus; help: string; onChanged: () => void }) {
  const { source } = useApp();
  const { name, status } = props;
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");

  const save = async (next: string) => {
    if (next) {
      const problem = secretProblem(name, next);
      if (problem) return setError(problem);
    }
    setBusy(true);
    setError("");
    try {
      await source.setSecret(name, next.trim());
      setValue("");
      setConfirmDelete(false);
      props.onChanged();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div class="secret-row">
      <label class="field">
        <span>
          {SECRET_LABEL[name]} ·{" "}
          {status ? `넣어 둠 ${maskedHint(status.hint)} · ${formatKst(status.updated_at)}` : "없음"}
        </span>
        <input
          type="password"
          autocomplete="off"
          spellcheck={false}
          value={value}
          placeholder={status ? "바꾸려면 새 키를 붙여 넣기" : "키 붙여 넣기"}
          onInput={(e) => setValue(e.currentTarget.value)}
        />
      </label>
      <p class="small" style={{ margin: "-6px 0 8px" }}>
        {props.help}
      </p>
      {error && (
        <p class="error-text" role="alert">
          {error}
        </p>
      )}
      <div class="choice">
        <button class="btn primary" onClick={() => save(value)} disabled={busy || !value.trim()}>
          {busy && !confirmDelete ? "저장 중…" : "저장"}
        </button>
        {status &&
          (confirmDelete ? (
            <button class="btn danger" onClick={() => save("")} disabled={busy}>
              {busy ? "지우는 중…" : "정말 지우기"}
            </button>
          ) : (
            <button class="btn" onClick={() => setConfirmDelete(true)} disabled={busy}>
              지우기
            </button>
          ))}
      </div>
    </div>
  );
}

function AiCard() {
  const { source } = useApp();
  const [saved, setSaved] = useState<EngineSettings | null | undefined>(undefined);
  const [draft, setDraft] = useState<EngineSettingsInput | null>(null);
  const [secrets, setSecrets] = useState<SecretStatus[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadSecrets = () => source.secretStatus().then(setSecrets, (err) => setError(errorText(err)));
  useEffect(() => {
    source.getEngineSettings().then(
      (s) => {
        setSaved(s);
        if (s) {
          const { updated_at: _, ...input } = s;
          setDraft(input);
        }
      },
      (err) => {
        setSaved(null);
        setError(errorText(err));
      },
    );
    loadSecrets();
  }, []);

  if (saved === undefined)
    return (
      <Card>
        <h2>AI 기능</h2>
        <p class="small">불러오는 중…</p>
      </Card>
    );
  if (saved === null || !draft)
    return (
      <Card>
        <h2>AI 기능</h2>
        <p class="small">
          설정 표가 없습니다. Supabase SQL Editor에서 supabase/schema.sql을 한 번 더 실행해 주세요.
          {error && ` (${error})`}
        </p>
      </Card>
    );

  const keys = new Set(secrets.map((s) => s.name));
  const problems = settingsProblems(draft, keys);
  const missing = missingSources(draft, keys);
  const set = (patch: Partial<EngineSettingsInput>) => {
    setDraft({ ...draft, ...patch });
    setMessage("");
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const row = await source.saveEngineSettings({
        ...draft,
        llm_model: draft.llm_model.trim(),
        sec_user_agent: draft.sec_user_agent.trim(),
      });
      setSaved(row);
      setMessage(`저장했습니다 · ${formatKst(row.updated_at)}. 다음 실행부터 씁니다.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const on = draft.llm_provider !== "none";

  return (
    <Card>
      <h2>AI 기능</h2>
      <p class="small" style={{ margin: "0 0 4px" }}>
        실행 요약(알림 맨 앞 2~3줄)과 매수 후보 악재 판정(기록만, 주문에는 반영 안 함). 주문과 리스크 한도에는 손대지
        않고, 실패하면 AI 없이 지금처럼 돕니다.
      </p>
      <p class="basis">
        키는 Supabase Vault에 암호화해 저장하고, 이 앱에서도 다시 볼 수 없습니다(끝 4자리만). GitHub 저장소에 같은 이름의
        값이 있으면 그 값이 먼저입니다.
      </p>

      <SecretRow
        name="llm_api_key"
        status={secrets.find((s) => s.name === "llm_api_key")}
        help="Claude Console(platform.claude.com) → API Keys에서 만든 키"
        onChanged={loadSecrets}
      />
      <SecretRow
        name="dart_api_key"
        status={secrets.find((s) => s.name === "dart_api_key")}
        help="(악재 판정, 국내 공시) opendart.fss.or.kr에서 무료로 받는 인증키"
        onChanged={loadSecrets}
      />

      <div class="field">
        <span>AI 사용</span>
        <div class="choice">
          <button class="btn" aria-pressed={!on} onClick={() => set({ llm_provider: "none", llm_screen: "off" })}>
            끄기
          </button>
          <button class="btn" aria-pressed={on} onClick={() => set({ llm_provider: "anthropic" })}>
            Claude
          </button>
        </div>
      </div>

      {on && (
        <>
          <label class="field">
            <span>모델(비우면 {DEFAULT_MODEL})</span>
            <input
              value={draft.llm_model}
              placeholder={DEFAULT_MODEL}
              autocomplete="off"
              spellcheck={false}
              onInput={(e) => set({ llm_model: e.currentTarget.value })}
            />
          </label>
          <p class="small" style={{ margin: "-6px 0 8px" }}>
            비용을 줄이려면{" "}
            <button class="btn link small" onClick={() => set({ llm_model: CHEAP_MODEL })}>
              {CHEAP_MODEL}
            </button>
          </p>
          <div class="field">
            <span>실행 요약</span>
            <div class="choice">
              <button class="btn" aria-pressed={!draft.llm_summary} onClick={() => set({ llm_summary: false })}>
                끄기
              </button>
              <button class="btn" aria-pressed={draft.llm_summary} onClick={() => set({ llm_summary: true })}>
                켜기
              </button>
            </div>
          </div>
          <div class="field">
            <span>악재 판정</span>
            <div class="choice">
              <button class="btn" aria-pressed={draft.llm_screen === "off"} onClick={() => set({ llm_screen: "off" })}>
                끄기
              </button>
              <button
                class="btn"
                aria-pressed={draft.llm_screen === "shadow"}
                onClick={() => set({ llm_screen: "shadow" })}
              >
                기록만
              </button>
            </div>
          </div>
          {draft.llm_screen === "shadow" && (
            <label class="field">
              <span>SEC 연락처(미국 공시, 예: stocktrade 이메일주소)</span>
              <input
                value={draft.sec_user_agent}
                maxLength={200}
                autocomplete="off"
                onInput={(e) => set({ sec_user_agent: e.currentTarget.value })}
              />
            </label>
          )}
        </>
      )}

      {missing.length > 0 && <p class="small">공시를 보지 못하는 시장: {missing.join(", ")}. 그 시장은 '판정 못 함'으로 기록됩니다.</p>}
      {problems.map((p) => (
        <p key={p} class="error-text">
          {p}
        </p>
      ))}
      {error && (
        <p class="error-text" role="alert">
          {error}
        </p>
      )}
      {message && <p class="small">{message}</p>}
      <button class="btn primary block" onClick={save} disabled={busy || problems.length > 0}>
        {busy ? "저장 중…" : "설정 저장"}
      </button>
      <p class="basis" style={{ marginTop: 8 }}>
        마지막 저장 {formatKst(saved.updated_at)}
      </p>
    </Card>
  );
}

const PUSH_TEXT: Record<PushState, string> = {
  unsupported: "이 브라우저는 웹 푸시를 지원하지 않습니다. 안드로이드 크롬에서 앱을 설치해 쓰세요.",
  "no-key": "웹 푸시 공개키가 빌드에 없습니다(VITE_VAPID_PUBLIC_KEY).",
  denied: "알림이 차단돼 있습니다. 크롬 메뉴 → 설정 → 사이트 설정 → 알림에서 이 앱을 허용한 뒤 다시 켜세요.",
  off: "꺼짐. 켜면 실행이 끝날 때마다 이 기기로 알림이 옵니다.",
  on: "켜짐. 실행이 끝나면 이 기기로 알림이 옵니다.",
};

function PushCard() {
  const { source } = useApp();
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = () =>
    pushState().then(setState, (err: Error) => {
      setState("unsupported");
      setError(err.message);
    });
  useEffect(() => {
    refresh();
  }, []);

  const toggle = async (on: boolean) => {
    setBusy(true);
    setError("");
    try {
      if (on) await enablePush(source);
      else await disablePush(source);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
      refresh();
    }
  };

  return (
    <Card>
      <h2>이 기기 알림</h2>
      {source.demo ? (
        <p class="small">데모 데이터에서는 알림을 켤 수 없습니다.</p>
      ) : (
        <>
          <p class="small" style={{ margin: "0 0 12px" }}>
            {state ? PUSH_TEXT[state] : "확인 중…"}
          </p>
          {error && (
            <p class="error-text" role="alert">
              {error}
            </p>
          )}
          {state === "off" && (
            <button class="btn primary block" onClick={() => toggle(true)} disabled={busy}>
              {busy ? "켜는 중…" : "알림 켜기"}
            </button>
          )}
          {state === "on" && (
            <button class="btn block" onClick={() => toggle(false)} disabled={busy}>
              {busy ? "끄는 중…" : "알림 끄기"}
            </button>
          )}
        </>
      )}
    </Card>
  );
}

function UniverseCard() {
  const { source } = useApp();
  const [market, setMarket] = useState<Market>("KR");
  const [stored, setStored] = useState<UniverseRow[] | null | undefined>(undefined);
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [exchange, setExchange] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = () => source.listUniverse().then(setStored, (err) => setError(errorText(err)));
  useEffect(() => {
    refresh();
  }, [source]);

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await job();
      await refresh();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
      setConfirm("");
    }
  };

  if (stored === undefined) {
    return (
      <Card>
        <h2>매매 종목</h2>
        <p class="small">불러오는 중…</p>
      </Card>
    );
  }
  if (stored === null) {
    return (
      <Card>
        <h2>매매 종목</h2>
        <p class="small">
          종목 표가 아직 없습니다. Supabase에 supabase/schema.sql을 다시 실행하면 여기서 종목을 고칠 수 있습니다. 그전까지는
          config/universe.toml 목록을 씁니다.
        </p>
      </Card>
    );
  }

  const { rows, custom } = effectiveUniverse(market, stored);
  const add = () =>
    run(async () => {
      const row = parseUniverseInput({ market, symbol, name, exchange });
      // 기본 목록을 쓰던 시장에 첫 종목을 넣으면 기본 목록도 함께 옮겨 둔다(넣은 종목만 남지 않게)
      if (!custom) {
        for (const r of rows) {
          if (r.symbol !== row.symbol) await source.addUniverse(r);
        }
      }
      await source.addUniverse(row);
      setSymbol("");
      setName("");
    });
  const remove = (r: UniverseRow) =>
    run(async () => {
      if (rows.length === 1) throw new Error("마지막 종목은 뺄 수 없습니다");
      if (custom) {
        await source.deleteUniverse(r.market, r.symbol);
        return;
      }
      // 기본 목록에서 빼면 나머지를 웹앱 목록으로 옮긴다
      for (const other of rows) {
        if (other.symbol !== r.symbol) await source.addUniverse(other);
      }
    });
  const reset = () =>
    run(async () => {
      for (const r of rows) await source.deleteUniverse(r.market, r.symbol);
    });

  return (
    <Card>
      <h2>매매 종목</h2>
      <div class="choice">
        {MARKETS.map((m) => (
          <button key={m} class="btn" aria-pressed={market === m} onClick={() => setMarket(m)}>
            {marketLabel(m)}
          </button>
        ))}
      </div>
      <p class="basis">
        {custom ? "웹앱에서 고친 목록을 씁니다." : "기본 목록(config/universe.toml)을 씁니다. 고치면 웹앱 목록으로 바뀝니다."}{" "}
        다음 실행부터 반영됩니다. 목록에서 빼도 들고 있는 종목은 전략이 팔 때까지 관리합니다(새로 사지만 않습니다).
      </p>
      <ul class="universe">
        {rows.map((r) => {
          const key = `${r.market}:${r.symbol}`;
          return (
            <li key={key}>
              <span>
                <strong>{r.name || r.symbol}</strong>{" "}
                <span class="small">
                  {r.symbol}
                  {r.exchange ? ` · ${r.exchange}` : ""}
                </span>
              </span>
              {confirm === key ? (
                <button class="btn danger" onClick={() => remove(r)} disabled={busy}>
                  빼기
                </button>
              ) : (
                <button class="btn link" onClick={() => setConfirm(key)} disabled={busy} aria-label={`${r.symbol} 빼기`}>
                  빼기…
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <div class="universe-add">
        <label class="field">
          <span>{market === "KR" ? "종목코드(6자리)" : "티커"}</span>
          <input
            value={symbol}
            inputMode={market === "KR" ? "numeric" : "text"}
            autocapitalize="characters"
            spellcheck={false}
            placeholder={market === "KR" ? "005930" : "AAPL"}
            onInput={(e) => setSymbol(e.currentTarget.value)}
          />
        </label>
        <label class="field">
          <span>이름(선택)</span>
          <input value={name} onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        {market === "US" && (
          <label class="field">
            <span>거래소</span>
            <select value={exchange} onChange={(e) => setExchange(e.currentTarget.value)}>
              <option value="">고르기</option>
              {EXCHANGES.map((x) => (
                <option key={x} value={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {error && (
        <p class="error-text" role="alert">
          {error}
        </p>
      )}
      <div class="choice">
        <button class="btn primary" onClick={add} disabled={busy || !symbol.trim()}>
          {busy ? "저장 중…" : "종목 넣기"}
        </button>
        {custom && (
          <button class="btn" onClick={reset} disabled={busy}>
            기본 목록으로 되돌리기
          </button>
        )}
      </div>
    </Card>
  );
}

function ModeCard() {
  const { mode, setMode } = useApp();
  const stored = readStoredMode();
  const options: [Mode, string][] = [
    ["paper", "모의투자"],
    ["live", "실전"],
  ];
  return (
    <Card>
      <h2>보는 기록</h2>
      <p class="basis">모의투자와 실전 기록은 따로 저장됩니다. 기본은 가장 최근 실행의 모드입니다.</p>
      <div class="choice">
        {options.map(([m, label]) => (
          <button key={m} class="btn" aria-pressed={mode === m} onClick={() => setMode(m)}>
            {label}
          </button>
        ))}
      </div>
      {stored && (
        <button class="btn link small" onClick={() => setMode(null)}>
          기본값(가장 최근 실행)으로 되돌리기
        </button>
      )}
    </Card>
  );
}

export function Settings() {
  const { source, user } = useApp();
  return (
    <div>
      {source.demo && (
        <Banner tone="info">
          <strong>데모 데이터</strong>
          화면 확인용 가짜 기록입니다. 실제 계좌와 관계없습니다.
        </Banner>
      )}
      <PauseCard />
      <UniverseCard />
      <AiCard />
      <PushCard />
      <ModeCard />
      <Card>
        <h2>계정</h2>
        <p class="basis">{user.email}</p>
        <button class="btn block" onClick={() => source.signOut()}>
          로그아웃
        </button>
      </Card>
      <p class="basis" style={{ textAlign: "center" }}>
        버전 {__APP_VERSION__} · {formatKst(__BUILT_AT__)} 빌드
      </p>
    </div>
  );
}
