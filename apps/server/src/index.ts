import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import websocketPlugin from "@fastify/websocket";
import { env } from "./lib/env.js";
import { refreshSystemPromptCache } from "./ai/systemPromptCache.js";
import { registerDashboardClient } from "./ws/broadcast.js";
import { workTypeRoutes } from "./modules/work-types/work-types.routes.js";
import { scanSessionRoutes } from "./modules/scan-sessions/scan-sessions.routes.js";
import { scanRoutes } from "./modules/scans/scans.routes.js";
import { notificationRoutes } from "./modules/notifications/notifications.routes.js";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes.js";

async function main() {
  const app = Fastify({ logger: true });

  if (!env.anthropicApiKey) {
    console.warn("[demo mode] ANTHROPIC_API_KEY가 없어 실제 Claude 호출 없이 임의 판정 결과로 동작합니다.");
  }

  await app.register(cors, { origin: true });
  await app.register(multipart, { limits: { fileSize: 15 * 1024 * 1024 } });
  await app.register(websocketPlugin);

  app.get("/ws/dashboard", { websocket: true }, (socket) => {
    registerDashboardClient(socket as unknown as Parameters<typeof registerDashboardClient>[0]);
  });

  app.get("/health", async () => ({ ok: true }));

  await app.register(workTypeRoutes);
  await app.register(scanSessionRoutes);
  await app.register(scanRoutes);
  await app.register(notificationRoutes);
  await app.register(dashboardRoutes);

  // Claude system prompt(작업유형별 보호구 기준표) 캐시를 서버 기동 시 1회 빌드
  await refreshSystemPromptCache();

  await app.listen({ port: env.port, host: "0.0.0.0" });
  console.log(`SafetyLens server listening on :${env.port}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
