import { useEffect, useState } from "react";
import { api, type RecheckTargetItem } from "../api/client";

const STATUS_LABEL: Record<string, string> = {
  pending: "대기",
  notified: "통보완료",
  rechecked: "재검사완료",
  resolved: "해결",
};

export function RecheckListPage({ sessionId }: { sessionId: string | null }) {
  const [items, setItems] = useState<RecheckTargetItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    api.getRecheckList(sessionId).then(setItems).catch((e) => setError(e.message));
  }, [sessionId]);

  if (!sessionId) {
    return (
      <div className="page-padding">
        <h1>재검사 대상자</h1>
        <div className="empty-text">아직 종료된 스캔 순회가 없습니다. 스캔 탭에서 순회를 종료하면 여기에 표시됩니다.</div>
      </div>
    );
  }

  return (
    <div className="page-padding">
      <h1>재검사 대상자</h1>
      {error && <div className="error-text">{error}</div>}
      {items.length === 0 ? (
        <div className="empty-text">재검사가 필요한 대상자가 없습니다. 👍</div>
      ) : (
        <ul className="recheck-list">
          {items.map((item) => (
            <li key={item.id} className="recheck-item">
              <div className="recheck-header">
                <strong>{item.workerName ?? "미확인 작업자"}</strong>
                <span className="recheck-worktype">{item.workTypeName}</span>
                <span className={`status-badge status-${item.status}`}>{STATUS_LABEL[item.status] ?? item.status}</span>
              </div>
              <ul className="violation-list">
                {item.missingItems.map((v, i) => (
                  <li key={i} className={`violation-item ${v.severity}`}>
                    {v.item_name} — {v.reason}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
