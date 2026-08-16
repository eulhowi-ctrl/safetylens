import type { PpeViolation, RecheckTargetDto, ScanResponse } from "@safetylens/shared-types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";

export function getDashboardWsUrl(): string {
  return `${BASE_URL.replace(/^http/, "ws")}/ws/dashboard`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `요청 실패 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export interface PpeRequirementDto {
  id: string;
  itemCode: string;
  itemName: string;
  severity: "critical" | "warning";
  description?: string | null;
}

export interface WorkTypeDto {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  ppeRequirements: PpeRequirementDto[];
}

export interface DashboardToday {
  date: string;
  sessionCount: number;
  totalScans: number;
  violationCount: number;
  workTypeBreakdown: { code: string; name: string; count: number }[];
  majorRiskWorks: { code: string; name: string; count: number }[];
  participatingWorkers: number;
  participatingWorkersIsEstimate: boolean;
  weather: { season: string; temperatureC: number; weatherText: string };
}

export type RecheckTargetItem = RecheckTargetDto;

interface ScanSessionDto {
  id: string;
  status: "in_progress" | "completed";
  startedAt: string;
}

export interface ScanLogDto {
  id: string;
  compliant: boolean;
  missingItems: PpeViolation[];
  scannedAt: string;
  worker: { name: string } | null;
  workType: { name: string };
}

export const api = {
  getDashboardToday: () => request<DashboardToday>("/api/dashboard/today"),

  getWorkTypes: () => request<WorkTypeDto[]>("/api/work-types"),

  createScanSession: () =>
    request<ScanSessionDto>("/api/scan-sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }),

  postScan: ({
    sessionId,
    workTypeId,
    imageBlob,
  }: {
    sessionId: string;
    workTypeId: string;
    imageBlob: Blob;
  }) => {
    const form = new FormData();
    form.append("sessionId", sessionId);
    form.append("workTypeId", workTypeId);
    form.append("file", imageBlob, "capture.jpg");
    return request<ScanResponse>("/api/scans", { method: "POST", body: form });
  },

  endScanSession: (sessionId: string) =>
    request<{ sessionId: string; recheckTargetCount: number }>(
      `/api/scan-sessions/${sessionId}/end`,
      { method: "POST" },
    ),

  getRecheckList: (sessionId: string) =>
    request<RecheckTargetItem[]>(`/api/scan-sessions/${sessionId}/recheck-list`),

  getRecentViolations: () => request<ScanLogDto[]>("/api/scan-logs?compliant=false"),
};
