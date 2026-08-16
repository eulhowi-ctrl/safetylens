import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { getTodaySeasonalWeather } from "../../lib/weather.js";

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

export async function dashboardRoutes(app: FastifyInstance) {
  // 홈 화면 대시보드: 오늘의 작업 수 / 유형별 분포 / 참여인원 / 주요 위험작업 / 날씨
  app.get("/api/dashboard/today", async () => {
    const since = startOfToday();

    const [sessionCount, scansToday] = await Promise.all([
      prisma.scanSession.count({ where: { startedAt: { gte: since } } }),
      prisma.scanLog.findMany({
        where: { scannedAt: { gte: since } },
        include: { workType: true },
      }),
    ]);

    const workTypeCountMap = new Map<string, { name: string; count: number }>();
    let violationCount = 0;
    const distinctWorkers = new Set<string>();

    for (const log of scansToday) {
      const key = log.workType.code;
      const entry = workTypeCountMap.get(key) ?? { name: log.workType.name, count: 0 };
      entry.count += 1;
      workTypeCountMap.set(key, entry);
      if (!log.compliant) violationCount += 1;
      if (log.workerId) distinctWorkers.add(log.workerId);
    }

    const workTypeBreakdown = [...workTypeCountMap.entries()]
      .map(([code, v]) => ({ code, name: v.name, count: v.count }))
      .sort((a, b) => b.count - a.count);

    // 오늘의 주요 위험 작업: 일반작업(GENERAL)을 제외한 상위 작업유형
    const majorRiskWorks = workTypeBreakdown.filter((w) => w.code !== "GENERAL").slice(0, 3);

    // QR 연동 전이라 workerId가 비어있는 경우가 많음 → 있으면 고유인원, 없으면 스캔건수를 근사치로 사용
    const hasWorkerIdentity = distinctWorkers.size > 0;
    const participatingWorkers = hasWorkerIdentity ? distinctWorkers.size : scansToday.length;

    return {
      date: since.toISOString().slice(0, 10),
      sessionCount,
      totalScans: scansToday.length,
      violationCount,
      workTypeBreakdown,
      majorRiskWorks,
      participatingWorkers,
      participatingWorkersIsEstimate: !hasWorkerIdentity && scansToday.length > 0,
      weather: getTodaySeasonalWeather(),
    };
  });
}
