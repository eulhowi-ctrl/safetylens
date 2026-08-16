import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "../lib/env.js";

// API 키가 없으면(데모 모드) SDK 생성자가 바로 던지지 않도록 더미 키를 넣어둔다.
// 실제 호출은 scans.routes.ts에서 데모 모드일 때 이 클라이언트를 아예 쓰지 않도록 분기한다.
export const claude = new Anthropic({ apiKey: env.anthropicApiKey || "demo-mode-no-key" });
