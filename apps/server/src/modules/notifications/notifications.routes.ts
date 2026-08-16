import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";

export async function notificationRoutes(app: FastifyInstance) {
  app.get("/api/notifications", async (req) => {
    const { unreadOnly } = req.query as { unreadOnly?: string };
    return prisma.notification.findMany({
      where: unreadOnly === "true" ? { isRead: false } : undefined,
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  });

  app.patch("/api/notifications/:id/read", async (req, reply) => {
    const { id } = req.params as { id: string };
    const notif = await prisma.notification.findUnique({ where: { id } });
    if (!notif) return reply.code(404).send({ error: "알림을 찾을 수 없습니다." });
    return prisma.notification.update({ where: { id }, data: { isRead: true } });
  });
}
