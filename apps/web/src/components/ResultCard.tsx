import type { ScanResponse } from "@safetylens/shared-types";

interface Props {
  scan: ScanResponse;
}

function confidenceLabel(confidence: string): string {
  if (confidence === "high") return "높음";
  if (confidence === "medium") return "보통";
  return "낮음";
}

export function ResultCard({ scan }: Props) {
  const { result } = scan;

  return (
    <div className={`result-card ${result.compliant ? "ok" : "violation"}`}>
      <div className="result-headline">{result.compliant ? "✅ 적합" : "⚠️ 위반"}</div>

      {result.violations.length > 0 && (
        <ul className="violation-list">
          {result.violations.map((v) => (
            <li key={v.item_code} className={`violation-item ${v.severity}`}>
              <strong>{v.item_name}</strong> — {v.reason}
            </li>
          ))}
        </ul>
      )}

      <div className="result-meta">
        {result.detected_ppe.length > 0 && <div>착용 확인: {result.detected_ppe.join(", ")}</div>}
        <div>AI 판단 신뢰도: {confidenceLabel(result.confidence)}</div>
      </div>

      {result.notes && <div className="notes">{result.notes}</div>}
    </div>
  );
}
