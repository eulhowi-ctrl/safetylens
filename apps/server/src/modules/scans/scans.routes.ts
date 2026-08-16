import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { resizeForVision } from "../../lib/resizeImage.js";
import { saveViolationImage } from "../../lib/imageStorage.js";
import { judgePpeCompliance } from "../../ai/judgePpeCompliance.js";
import { detectPpeOffline } from "../../ai/offlinePpeDetector.js";
import { getCachedSystemPromptText } from "../../ai/systemPromptCache.js";
import { broadcastDashboardEvent } from "../../ws/broadcast.js";
import { env } from "../../lib/env.js";

export async function scanRoutes(app: FastifyInstance) {
  // 핵심 엔드포인트: 이미지 업로드 → 리사이즈 → Claude 판단 → 로그 저장
  app.post("/api/scans", async (req, reply) => {
    let imageBuffer: Buffer | null = null;
    const fields: Record<string, string> = {};

    for await (const part of req.parts()) {
      if (part.type === "file") {
        imageBuffer = await part.toBuffer();
      } else {
        fields[part.fieldname] = String(part.value);
      }
    }

    if (!imageBuffer) {
      return reply.code(400).send({ error: "이미지 파일이 필요합니다." });
    }

    const { sessionId, workTypeId, zoneId, workerId, qrRawPayload } = fields;
    if (!sessionId || !workTypeId) {
      return reply.code(400).send({ error: "sessionId, workTypeId는 필수입니다." });
    }

    const workType = await prisma.workType.findUnique({
      where: { id: workTypeId },
      include: { ppeRequirements: { where: { isActive: true } } },
    });
    if (!workType) return reply.code(404).send({ error: "작업유형을 찾을 수 없습니다." });

    const { buffer: resized, mediaType } = await resizeForVision(imageBuffer);
    const imageBase64 = resized.toString("base64");

    const modelSetting = await prisma.systemSetting.findUnique({
      where: { key: "default_ai_model" },
    });
    const model = (modelSetting?.value as "claude-haiku-4-5" | "claude-sonnet-5") ?? env.defaultAiModel;

    // ANTHROPIC_API_KEY가 없으면 Claude 대신 로컬 YOLOv8 오프라인 모델로 판정한다.
    // (Claude 연동은 추후 업데이트로 미루고, 지금은 오프라인 판별을 기본 경로로 사용)
    const judged = env.anthropicApiKey
      ? await judgePpeCompliance({
          imageBase64,
          mediaType,
          workTypeCode: workType.code,
          workTypeName: workType.name,
          systemPromptText: getCachedSystemPromptText(),
          model,
        })
      : await detectPpeOffline({
          imageBuffer: resized,
          requirements: workType.ppeRequirements.map((r) => ({
            itemCode: r.itemCode,
            itemName: r.itemName,
            severity: r.severity as "critical" | "warning",
          })),
        });

    let imageRef: string | null = null;
    let imageExpiresAt: Date | null = null;
    if (!judged.result.compliant) {
      const saved = await saveViolationImage(resized);
      imageRef = saved.path;
      imageExpiresAt = new Date(Date.now() + env.imageRetentionDays * 24 * 60 * 60 * 1000);
    }

    const scanLog = await prisma.scanLog.create({
      data: {
        sessionId,
        workerId: workerId || null,
        workTypeId,
        zoneId: zoneId || null,
        qrRawPayload: qrRawPayload || null,
        imageRef,
        imageExpiresAt,
        aiModelUsed: judged.modelUsed,
        compliant: judged.result.compliant,
        missingItems: JSON.stringify(judged.result.violations),
        detectedItems: JSON.stringify(judged.result.detected_ppe),
        confidence: judged.result.confidence,
        aiRawResponse: judged.rawResponseText,
        latencyMs: judged.latencyMs,
        cacheHit: judged.cacheHit,
      },
    });

    if (!judged.result.compliant) {
      broadcastDashboardEvent("violation_detected", {
        scanLogId: scanLog.id,
        sessionId,
        workTypeName: workType.name,
        violations: judged.result.violations,
      });
    }

    return {
      scanLogId: scanLog.id,
      result: judged.result,
      modelUsed: judged.modelUsed,
      cacheHit: judged.cacheHit,
    };
  });

  app.get("/api/scan-logs", async (req) => {
    const { sessionId, compliant } = req.query as { sessionId?: string; compliant?: string };
    const logs = await prisma.scanLog.findMany({
      where: {
        sessionId: sessionId || undefined,
        compliant: compliant === undefined ? undefined : compliant === "true",
      },
      include: { worker: true, workType: true },
      orderBy: { scannedAt: "desc" },
      take: 200,
    });
    return logs.map((l) => ({
      ...l,
      missingItems: JSON.parse(l.missingItems),
      detectedItems: JSON.parse(l.detectedItems),
    }));
  });
}
