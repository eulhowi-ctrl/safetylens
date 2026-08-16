import { useCallback, useEffect, useState } from "react";
import { api, type DashboardToday, type ScanLogDto } from "../api/client";
import { useDashboardSocket } from "../hooks/useDashboardSocket";
import { VerticalBarChart } from "../components/VerticalBarChart";

function timeAgo(iso: string): string {
  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "방금 전";
  if (minutes < 60) return `${minutes}분 전`;
  return `${Math.floor(minutes / 60)}시간 전`;
}

function severityFor(rate: number): { color: string; label: string } {
  if (rate >= 95) return { color: "#0ca30c", label: "우수" };
  if (rate >= 85) return { color: "#fab219", label: "양호" };
  if (rate >= 70) return { color: "#ec835a", label: "주의" };
  return { color: "#d03b3b", label: "위험" };
}

export function HomeDashboard() {
  const [data, setData] = useState<DashboardToday | null>(null);
  const [violations, setViolations] = useState<ScanLogDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    Promise.all([api.getDashboardToday(), api.getRecentViolations()])
      .then(([today, recent]) => {
        setData(today);
        setViolations(recent.slice(0, 5));
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const { connected } = useDashboardSocket((event) => {
    if (event.type === "violation_detected" || event.type === "session_ended" || event.type === "recheck_list_updated") {
      refresh();
    }
  });

  if (error) return <div className="page-padding error-text">대시보드를 불러오지 못했습니다: {error}</div>;
  if (!data) return <div className="page-padding">불러오는 중...</div>;

  return (
    <div className="page-padding dashboard">
      <div className="dashboard-header">
        <h1 className="dashboard-title">오늘의 작업현황</h1>
        <span className={`live-dot ${connected ? "on" : ""}`}>{connected ? "실시간 연결" : "연결 끊김"}</span>
      </div>
      <div className="dashboard-date">{data.date}</div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-label">오늘 스캔 수</div>
          <div className="stat-value">{data.totalScans}건</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">참여인원</div>
          <div className="stat-value">
            {data.participatingWorkers}명
            {data.participatingWorkersIsEstimate && <span className="stat-badge">추정</span>}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">오늘의 날씨</div>
          <div className="stat-value">
            {data.weather.season} {data.weather.temperatureC}°C
          </div>
          <div className="stat-sub">{data.weather.weatherText}</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">미준수 건수</div>
          <div className="stat-value warn-text">{data.violationCount}건</div>
        </div>
      </div>

      <div className="dashboard-cards">
      <section className="dashboard-card">
        <h2>오늘의 준수율</h2>
        {(() => {
          const rate = data.totalScans > 0
            ? Math.round(((data.totalScans - data.violationCount) / data.totalScans) * 100)
            : 100;
          const { color, label } = severityFor(rate);
          return (
            <>
              <div className="compliance-caption">
                <span className="meter-value" style={{ color }}>
                  {rate}%
                </span>
                <span className="meter-status" style={{ color }}>
                  {label}
                </span>
              </div>
              <VerticalBarChart data={[{ key: "rate", label: "준수율", value: rate, color }]} unit="%" maxValue={100} />
              <div className="meter-sub">
                전체 {data.totalScans}건 중 위반 {data.violationCount}건
              </div>
            </>
          );
        })()}
      </section>

      <section className="dashboard-card">
        <h2>오늘의 작업 구성</h2>
        {data.workTypeBreakdown.length === 0 ? (
          <div className="empty-text">아직 스캔 데이터가 없습니다.</div>
        ) : (
          (() => {
            const generalCount = data.workTypeBreakdown.find((w) => w.code === "GENERAL")?.count ?? 0;
            const riskCount = data.totalScans - generalCount;
            return (
              <VerticalBarChart
                data={[
                  { key: "general", label: "일반작업", value: generalCount, color: "#475569" },
                  { key: "risk", label: "위험작업", value: riskCount, color: "#38bdf8" },
                ]}
              />
            );
          })()
        )}
      </section>

      <section className="dashboard-card">
        <h2>작업유형별 스캔 현황</h2>
        {data.workTypeBreakdown.length === 0 ? (
          <div className="empty-text">아직 스캔 데이터가 없습니다.</div>
        ) : (
          <VerticalBarChart data={data.workTypeBreakdown.map((w) => ({ key: w.code, label: w.name, value: w.count }))} />
        )}
      </section>

      <section className="dashboard-card">
        <h2>최근 위반</h2>
        {violations.length === 0 ? (
          <div className="empty-text">오늘 위반 건이 없습니다. 👍</div>
        ) : (
          <ul className="violation-feed">
            {violations.map((v) => (
              <li key={v.id} className="violation-feed-item">
                <div className="violation-feed-top">
                  <strong>{v.workType.name}</strong>
                  <span className="violation-feed-time">{timeAgo(v.scannedAt)}</span>
                </div>
                <div className="violation-feed-items">
                  {v.missingItems.map((m) => m.item_name).join(", ")}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}
