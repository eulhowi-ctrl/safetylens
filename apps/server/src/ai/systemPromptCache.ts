import { prisma } from "../lib/prisma.js";
import { claude } from "./claudeClient.js";
import { buildPpeCriteriaSystemPrompt } from "./ppeCriteriaPrompt.js";
import { env } from "../lib/env.js";

// Haiku 4.5는 프롬프트 캐싱 최소 토큰이 4096, Sonnet 5는 512 (모델별로 다름).
// 작업유형별 기준표를 통째로 하나의 system prompt로 합쳐서 캐싱 대상 프리픽스를 구성한다.
const HAIKU_CACHE_MIN_TOKENS = 4096;

let cachedPromptText: string | null = null;

export async function refreshSystemPromptCache(): Promise<string> {
  const workTypes = await prisma.workType.findMany({
    where: { active: true },
    include: { ppeRequirements: { where: { isActive: true } } },
  });

  const promptText = buildPpeCriteriaSystemPrompt(workTypes);
  cachedPromptText = promptText;

  try {
    const count = await claude.messages.countTokens({
      model: env.defaultAiModel,
      messages: [{ role: "user", content: "warmup" }],
      system: [{ type: "text", text: promptText }],
    });
    if (env.defaultAiModel === "claude-haiku-4-5" && count.input_tokens < HAIKU_CACHE_MIN_TOKENS) {
      console.warn(
        `[systemPromptCache] system prompt가 ${count.input_tokens}토큰으로 Haiku 캐싱 최소치(${HAIKU_CACHE_MIN_TOKENS})에 못 미칩니다. ` +
          `작업유형/기준을 더 추가하거나 claude-sonnet-5(최소 512토큰)로 전환을 고려하세요.`,
      );
    } else {
      console.log(`[systemPromptCache] system prompt ${count.input_tokens}토큰으로 빌드 완료 (캐싱 적용 가능)`);
    }
  } catch (err) {
    console.warn("[systemPromptCache] 토큰 카운트 확인 실패(무시하고 진행):", err);
  }

  return promptText;
}

export function getCachedSystemPromptText(): string {
  if (!cachedPromptText) {
    throw new Error("system prompt가 아직 빌드되지 않았습니다. refreshSystemPromptCache()를 먼저 호출하세요.");
  }
  return cachedPromptText;
}
