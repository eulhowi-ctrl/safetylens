import type { PpeJudgementResult } from "@safetylens/shared-types";
import { claude } from "./claudeClient.js";
import { PPE_RESULT_SCHEMA } from "./ppeResultSchema.js";

export interface JudgeParams {
  imageBase64: string;
  mediaType: "image/jpeg" | "image/png" | "image/webp";
  workTypeCode: string;
  workTypeName: string;
  systemPromptText: string;
  model?: "claude-haiku-4-5" | "claude-sonnet-5";
}

export interface JudgeResult {
  result: PpeJudgementResult;
  modelUsed: string;
  cacheHit: boolean;
  latencyMs: number;
  rawResponseText: string;
}

export async function judgePpeCompliance(params: JudgeParams): Promise<JudgeResult> {
  const model = params.model ?? "claude-haiku-4-5";
  const startedAt = Date.now();

  const response = await claude.messages.create({
    model,
    max_tokens: 1024,
    system: [
      {
        type: "text",
        text: params.systemPromptText,
        cache_control: { type: "ephemeral", ttl: "1h" },
      },
    ],
    output_config: {
      format: { type: "json_schema", schema: PPE_RESULT_SCHEMA },
    },
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: params.mediaType,
              data: params.imageBase64,
            },
          },
          {
            type: "text",
            text: `작업유형: ${params.workTypeName} (${params.workTypeCode})\n위 작업유형 기준으로 이 작업자의 안전보호구 착용 여부를 판단하세요.`,
          },
        ],
      },
    ],
  });

  const latencyMs = Date.now() - startedAt;

  if (response.stop_reason === "refusal") {
    throw new Error("AI가 이미지 판단을 거부했습니다. 다른 사진으로 다시 시도해주세요.");
  }

  const textBlock = response.content.find((b) => b.type === "text") as
    | { type: "text"; text: string }
    | undefined;

  if (!textBlock) {
    throw new Error("AI 응답에서 판단 결과 텍스트를 찾을 수 없습니다.");
  }

  const result = JSON.parse(textBlock.text) as PpeJudgementResult;
  const cacheHit = (response.usage.cache_read_input_tokens ?? 0) > 0;

  return { result, modelUsed: model, cacheHit, latencyMs, rawResponseText: textBlock.text };
}
