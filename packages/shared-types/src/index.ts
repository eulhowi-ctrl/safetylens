// 작업유형 코드 - 관리자가 DB에서 추가/수정 가능하지만, 초기 시드 값은 여기 고정
export const WORK_TYPE_CODES = [
  "GENERAL", // 일반 작업
  "HEIGHT", // 고소작업
  "CONFINED", // 밀폐작업
  "HOT_WORK", // 화기작업
  "LIFTING", // 기중작업
  "MEWP", // 고소작업대 작업
  "EXCAVATION", // 굴착작업
] as const;

export type WorkTypeCode = (typeof WORK_TYPE_CODES)[number];

export type PpeSeverity = "critical" | "warning";

export interface PpeViolation {
  item_code: string;
  item_name: string;
  severity: PpeSeverity;
  reason: string;
}

export interface PpeJudgementResult {
  compliant: boolean;
  detected_ppe: string[];
  violations: PpeViolation[];
  confidence: "high" | "medium" | "low";
  notes?: string;
}

export interface ScanRequestMeta {
  sessionId: string;
  workTypeId: string;
  zoneId?: string;
  workerId?: string;
}

export interface ScanResponse {
  scanLogId: string;
  result: PpeJudgementResult;
  modelUsed: string;
  cacheHit: boolean;
}

export interface RecheckTargetDto {
  id: string;
  workerName: string | null;
  workTypeName: string;
  missingItems: PpeViolation[];
  status: "pending" | "notified" | "rechecked" | "resolved";
  createdAt: string;
}
