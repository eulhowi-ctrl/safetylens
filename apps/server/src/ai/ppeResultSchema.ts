// Claude output_config.format 에 전달하는 JSON 스키마.
// 스키마 제약: additionalProperties는 반드시 false, 재귀/수치 제약(min/max) 미지원.
export const PPE_RESULT_SCHEMA = {
  type: "object",
  properties: {
    compliant: {
      type: "boolean",
      description: "critical 등급 보호구를 모두 착용했으면 true, 하나라도 미착용/미확인이면 false",
    },
    detected_ppe: {
      type: "array",
      items: { type: "string" },
      description: "사진에서 명확히 식별된 보호구 항목 코드 목록 (예: HELMET, HARNESS)",
    },
    violations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          item_code: { type: "string" },
          item_name: { type: "string" },
          severity: { type: "string", enum: ["critical", "warning"] },
          reason: {
            type: "string",
            description: "사진 속 어떤 근거로 미착용/미확인으로 판단했는지 구체적 설명",
          },
        },
        required: ["item_code", "item_name", "severity", "reason"],
        additionalProperties: false,
      },
      description: "미착용하거나 확인 불가능한 보호구 항목 목록",
    },
    confidence: {
      type: "string",
      enum: ["high", "medium", "low"],
      description: "판단의 확신도. 사진 화질/각도/가림으로 판단이 어려우면 low",
    },
    notes: {
      type: "string",
      description: "판단이 애매하거나 추가 설명이 필요한 경우의 부연 설명(선택)",
    },
  },
  required: ["compliant", "detected_ppe", "violations", "confidence"],
  additionalProperties: false,
} as const;
