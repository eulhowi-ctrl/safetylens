import { useState } from "react";
import { BottomNav, type PageKey } from "./components/BottomNav";
import { HomeDashboard } from "./pages/HomeDashboard";
import { ScanSessionPage } from "./pages/ScanSessionPage";
import { RecheckListPage } from "./pages/RecheckListPage";

export function App() {
  const [page, setPage] = useState<PageKey>("home");
  const [lastEndedSessionId, setLastEndedSessionId] = useState<string | null>(null);

  function handleSessionEnded(sessionId: string) {
    setLastEndedSessionId(sessionId);
    setPage("recheck");
  }

  return (
    <div className="app-shell">
      <main className="app-main">
        {page === "home" && <HomeDashboard />}
        {page === "scan" && <ScanSessionPage onSessionEnded={handleSessionEnded} />}
        {page === "recheck" && <RecheckListPage sessionId={lastEndedSessionId} />}
      </main>
      <BottomNav current={page} onChange={setPage} />
    </div>
  );
}
