// 일시정지 스위치 카드. 홈(급할 때 바로)과 설정 화면에서 쓴다.
import { useState } from "preact/hooks";
import { useApp } from "../hooks";
import { formatKst } from "../lib/format";
import { Card } from "./ui";

/** 일시정지 스위치. compact면 홈 화면용으로 설명을 줄인다. */
export function PauseCard({ compact = false }: { compact?: boolean }) {
  const { source, switchState, setSwitchState } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const apply = async (paused: boolean) => {
    setBusy(true);
    setError("");
    try {
      setSwitchState(await source.setPause(paused, paused ? reason.trim() || "웹앱에서 켬" : ""));
      setConfirming(false);
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (compact && !switchState.paused && !confirming)
    return (
      <Card>
        <div class="row-top">
          <span class="small muted">자동 매매 켜짐 · 손절 매도는 일시정지 중에도 나갑니다</span>
          <span class="end">
            <button class="btn danger small" onClick={() => setConfirming(true)}>
              일시정지
            </button>
          </span>
        </div>
      </Card>
    );

  return (
    <Card>
      <h2>{compact && switchState.paused ? "⏸ 일시정지 중" : "일시정지"}</h2>
      <p class="basis">
        {switchState.paused ? "켜짐" : "꺼짐"} · {formatKst(switchState.updated_at)}에 바뀜
        {switchState.paused && switchState.reason ? ` · 이유: ${switchState.reason}` : ""}
      </p>
      {compact ? (
        <p class="small" style={{ margin: "0 0 12px" }}>
          {switchState.paused ? "새 주문을 내지 않습니다. " : "켜면 다음 실행부터 새 주문을 내지 않습니다. "}
          <strong>손절 매도는 계속 나갑니다.</strong>
        </p>
      ) : (
        <p class="small" style={{ margin: "0 0 12px" }}>
          켜면 다음 실행부터 새 주문을 내지 않습니다. <strong>손절 매도는 계속 나갑니다.</strong> 예약 실행 자체를 멈추려면 GitHub
          저장소 변수 SCHEDULE_ENABLED를 끕니다.
        </p>
      )}
      {error && (
        <p class="error-text" role="alert">
          {error}
        </p>
      )}
      {switchState.paused ? (
        confirming ? (
          <div>
            <p style={{ margin: "0 0 8px" }}>일시정지를 끄면 다음 실행부터 다시 주문합니다. 끌까요?</p>
            <div class="choice">
              <button class="btn" onClick={() => setConfirming(false)} disabled={busy}>
                취소
              </button>
              <button class="btn primary" onClick={() => apply(false)} disabled={busy}>
                {busy ? "바꾸는 중…" : "끄기"}
              </button>
            </div>
          </div>
        ) : (
          <button class="btn primary block" onClick={() => setConfirming(true)}>
            일시정지 끄기
          </button>
        )
      ) : confirming ? (
        <div>
          <label class="field">
            <span>이유(알림과 기록에 남습니다)</span>
            <input value={reason} maxLength={100} placeholder="예: 시장 점검" onInput={(e) => setReason(e.currentTarget.value)} />
          </label>
          <div class="choice">
            <button class="btn" onClick={() => setConfirming(false)} disabled={busy}>
              취소
            </button>
            <button class="btn danger" onClick={() => apply(true)} disabled={busy}>
              {busy ? "바꾸는 중…" : "일시정지 켜기"}
            </button>
          </div>
        </div>
      ) : (
        <button class="btn danger block" onClick={() => setConfirming(true)}>
          일시정지 켜기
        </button>
      )}
    </Card>
  );
}

