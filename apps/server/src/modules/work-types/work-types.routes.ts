import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { refreshSystemPromptCache } from "../../ai/systemPromptCache.js";

interface PpeRequirementInput {
  itemCode: string;
  itemName: string;
  severity: "critical" | "warning";
  description?: string;
  isActive?: boolean;
}

export async function workTypeRoutes(app: FastifyInstance) {
  app.get("/api/work-types", async () => {
    const workTypes = await prisma.workType.findMany({
      where: { active: true },
      include: { ppeRequirements: { where: { isActive: true } } },
      orderBy: { name: "asc" },
    });
    return workTypes;
  });

  app.get("/api/work-types/:id/ppe-requirements", async (req) => {
    const { id } = req.params as { id: string };
    return prisma.ppeRequirement.findMany({ where: { workTypeId: id } });
  });

  // 관리자가 작업유형별 필수 보호구 기준표 전체를 교체(업서트)한다.
  app.put("/api/work-types/:id/ppe-requirements", async (req, reply) => {
    const { id } = req.params as { id: string };
    const body = req.body as { requirements: PpeRequirementInput[]; updatedBy?: string };

    const workType = await prisma.workType.findUnique({ where: { id } });
    if (!workType) {
      return reply.code(404).send({ error: "작업유형을 찾을 수 없습니다." });
    }

    await prisma.$transaction(async (tx) => {
      // 기존 항목 비활성화 후, 요청된 목록으로 갱신/생성 (버전 관리)
      const existing = await tx.ppeRequirement.findMany({ where: { workTypeId: id } });
      const existingByCode = new Map(existing.map((e) => [e.itemCode, e]));

      for (const reqItem of body.requirements) {
        const prev = existingByCode.get(reqItem.itemCode);
        if (prev) {
          await tx.ppeRequirement.update({
            where: { id: prev.id },
            data: {
              itemName: reqItem.itemName,
              severity: reqItem.severity,
              description: reqItem.description,
              isActive: reqItem.isActive ?? true,
              version: prev.version + 1,
              updatedBy: body.updatedBy,
            },
          });
        } else {
          await tx.ppeRequirement.create({
            data: {
              workTypeId: id,
              itemCode: reqItem.itemCode,
              itemName: reqItem.itemName,
              severity: reqItem.severity,
              description: reqItem.description,
              isActive: reqItem.isActive ?? true,
              updatedBy: body.updatedBy,
            },
          });
        }
      }
    });

    // 기준표가 바뀌었으므로 Claude system prompt 캐시를 재빌드한다.
    await refreshSystemPromptCache();

    return prisma.ppeRequirement.findMany({ where: { workTypeId: id } });
  });
}
