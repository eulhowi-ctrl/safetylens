import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { broadcastDashboardEvent } from "../../ws/broadcast.js";

export async function scanSessionRoutes(app: FastifyInstance) {
  app.post("/api/scan-sessions", async (req) => {
    const body = (req.body as { siteZoneId?: string; startedById?: string }) ?? {};
    const session = await prisma.scanSession.create({
      data: { siteZoneId: body.siteZoneId, startedById: body.startedById },
    });
    return session;
  });

  app.get("/api/scan-sessions/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const session = await prisma.scanSession.findUnique({
      where: { id },
      include: { scanLogs: true },
    });
    if (!session) return reply.code(404).send({ error: "세션을 찾을 수 없습니다." });
    return session;
  });

  // 세션 종료: 미준수(compliant=false) 스캔들을 작업자+작업유형 단위로 묶어
  // 재검사 대상자 리스트를 자동 생성하고 관리자에게 알림을 보낸다.
  app.post("/api/scan-sessions/:id/end", async (req, reply) => {
    const { id } = req.params as { id: string };

    const session = await prisma.scanSession.findUnique({ where: { id } });
    if (!session) return reply.code(404).send({ error: "세션을 찾을 수 없습니다." });
    if (session.status === "completed") {
      return reply.code(409).send({ error: "이미 종료된 세션입니다." });
    }

    const violationLogs = await prisma.scanLog.findMany({
      where: { sessionId: id, compliant: false },
      orderBy: { scannedAt: "desc" },
      include: { worker: true, workType: true },
    });

    // 동일 작업자+작업유형 조합은 최신 스캔 1건만 재검사 대상으로 남긴다.
    const seen = new Set<string>();
    const recheckInputs: typeof violationLogs = [];
    for (const log of violationLogs) {
      const key = `${log.workerId ?? "unknown"}::${log.workTypeId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      recheckInputs.push(log);
    }

    const createdTargets = await prisma.$transaction(
      recheckInputs.map((log) =>
        prisma.recheckTarget.create({
          data: {
            sessionId: id,
            workerId: log.workerId,
            workTypeId: log.workTypeId,
            lastScanLogId: log.id,
            missingItems: log.missingItems,
            status: "pending",
          },
        }),
      ),
    );

    await prisma.scanSession.update({
      where: { id },
      data: { status: "completed", endedAt: new Date() },
    });

    if (createdTargets.length > 0) {
      const notification = await prisma.notification.create({
        data: {
          type: "recheck_summary",
          recipientId: "all",
          title: "재검사 대상자 발생",
          message: `스캔 세션이 종료되었습니다. 재검사가 필요한 작업자 ${createdTargets.length}명이 있습니다.`,
          relatedId: id,
        },
      });
      broadcastDashboardEvent("recheck_list_updated", {
        sessionId: id,
        count: createdTargets.length,
        notificationId: notification.id,
      });
    }

    broadcastDashboardEvent("session_ended", { sessionId: id, recheckCount: createdTargets.length });

    return { sessionId: id, recheckTargetCount: createdTargets.length };
  });

  app.get("/api/scan-sessions/:id/recheck-list", async (req) => {
    const { id } = req.params as { id: string };
    const targets = await prisma.recheckTarget.findMany({
      where: { sessionId: id },
      include: { worker: true, workType: true },
      orderBy: { createdAt: "desc" },
    });

    return targets.map((t) => ({
      id: t.id,
      workerName: t.worker?.name ?? null,
      employeeNo: t.worker?.employeeNo ?? null,
      workTypeName: t.workType.name,
      missingItems: JSON.parse(t.missingItems),
      status: t.status,
      createdAt: t.createdAt,
    }));
  });

  app.patch("/api/recheck-targets/:id/status", async (req, reply) => {
    const { id } = req.params as { id: string };
    const { status } = req.body as { status: "pending" | "notified" | "rechecked" | "resolved" };

    const target = await prisma.recheckTarget.findUnique({ where: { id } });
    if (!target) return reply.code(404).send({ error: "대상을 찾을 수 없습니다." });

    const updated = await prisma.recheckTarget.update({
      where: { id },
      data: {
        status,
        resolvedAt: status === "resolved" ? new Date() : target.resolvedAt,
      },
    });
    broadcastDashboardEvent("recheck_target_updated", { id: updated.id, status: updated.status });
    return updated;
  });
}
