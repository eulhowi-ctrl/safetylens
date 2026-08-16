import "dotenv/config";

export const env = {
  port: Number(process.env.PORT ?? 4000),
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  defaultAiModel: (process.env.DEFAULT_AI_MODEL ?? "claude-haiku-4-5") as
    | "claude-haiku-4-5"
    | "claude-sonnet-5",
  imageRetentionDays: Number(process.env.IMAGE_RETENTION_DAYS ?? 14),
};
