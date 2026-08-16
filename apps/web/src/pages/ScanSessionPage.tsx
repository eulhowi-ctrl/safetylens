import { useEffect, useState } from "react";
import { api, type WorkTypeDto } from "../api/client";
import type { ScanResponse } from "@safetylens/shared-types";
import { useCamera } from "../hooks/useCamera";
import { WorkTypeSelector } from "../components/WorkTypeSelector";
import { ResultCard } from "../components/ResultCard";

interface Props {
  onSessionEnded: (sessionId: string) => void;
}

export function ScanSessionPage({ onSessionEnded }: Props) {
  const [workTypes, setWorkTypes] = useState<WorkTypeDto[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [selectedWorkTypeId, setSelectedWorkTypeId] = useState<string | null>(null);
  const [lastScan, setLastScan] = useState<ScanResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [scanCount, setScanCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const camera = useCamera();

  useEffect(() => {
    api.getWorkTypes().then(setWorkTypes).catch((e) => setError(e.message));
  }, []);

  async function ensureSession(): Promise<string> {
    if (sessionId) return sessionId;
    const created = await api.createScanSession();
    setSessionId(created.id);
    return created.id;
  }

  async function handleSelectWorkType(id: string) {
    setSelectedWorkTypeId(id);
    setLastScan(null);
    await camera.start();
  }

  async function handleCapture() {
    if (!selectedWorkTypeId) return;
    setError(null);
    setSubmitting(true);
    try {
      const blob = await camera.captureFrame();
      if (!blob) throw new Error("사진 촬영에 실패했습니다. 카메라를 다시 확인해주세요.");
      const sid = await ensureSession();
      const result = await api.postScan({ sessionId: sid, workTypeId: selectedWorkTypeId, imageBlob: blob });
      setLastScan(result);
      setScanCount((c) => c + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "판단 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleNextScan() {
    setLastScan(null);
    setSelectedWorkTypeId(null);
    camera.stop();
  }

  async function handleEndSession() {
    if (!sessionId) return;
    camera.stop();
    await api.endScanSession(sessionId);
    onSessionEnded(sessionId);
  }

  return (
    <div className="page-padding scan-page">
      <h1>보호구 착용 스캔</h1>
      {scanCount > 0 && <div className="scan-count-badge">이번 세션 스캔 {scanCount}건</div>}
      {error && <div className="error-text">{error}</div>}

      {!selectedWorkTypeId && (
        <>
          <p className="hint-text">작업유형을 선택하세요.</p>
          <WorkTypeSelector workTypes={workTypes} selectedId={selectedWorkTypeId} onSelect={handleSelectWorkType} />
        </>
      )}

      {selectedWorkTypeId && !lastScan && (
        <div className="camera-view">
          <video ref={camera.videoRef} playsInline muted className="camera-video" />
          {camera.error && <div className="error-text">{camera.error}</div>}
          <button className="primary-btn big" onClick={handleCapture} disabled={submitting || !camera.ready}>
            {submitting ? "판단 중..." : "📸 촬영 및 판단"}
          </button>
          <button className="secondary-btn" onClick={handleNextScan}>
            작업유형 다시 선택
          </button>
        </div>
      )}

      {lastScan && (
        <div>
          <ResultCard scan={lastScan} />
          <button className="primary-btn big" onClick={handleNextScan}>
            다음 사람 스캔
          </button>
        </div>
      )}

      {sessionId && (
        <button className="end-session-btn" onClick={handleEndSession}>
          🛑 순회 종료 (재검사 리스트 생성)
        </button>
      )}
    </div>
  );
}
