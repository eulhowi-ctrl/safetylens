import path from "node:path";
import { fileURLToPath } from "node:url";
import * as ort from "onnxruntime-node";
import sharp from "sharp";
import type { PpeJudgementResult, PpeViolation } from "@safetylens/shared-types";

// YOLOv8n(6-class) PPE 탐지 모델. 학습 출처: Tanishjain9/yolov8n-ppe-detection-6classes (MIT).
// 감지 가능 클래스: Gloves, Vest, goggles, helmet, mask, safety_shoe
const MODEL_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../models/ppe-detector.onnx");
const INPUT_SIZE = 640;
const CONFIDENCE_THRESHOLD = 0.4;
const IOU_THRESHOLD = 0.5;
const LETTERBOX_COLOR = { r: 114, g: 114, b: 114 };

const CLASS_NAMES = ["Gloves", "Vest", "goggles", "helmet", "mask", "safety_shoe"] as const;

// 오프라인 모델이 감지 가능한 클래스 → PpeRequirement.itemCode 매핑.
// HARNESS(안전대 고리 체결 여부)는 이 모델의 클래스에 없어 오프라인으로 판단 불가.
// mask → SUPPLIED_AIR_RESPIRATOR는 근사치이며, 호스 연결 여부까지는 구분하지 못한다.
const CLASS_TO_ITEM_CODE: Partial<Record<(typeof CLASS_NAMES)[number], string>> = {
  helmet: "HELMET",
  Vest: "SAFETY_VEST",
  goggles: "SAFETY_GOGGLES",
  safety_shoe: "SAFETY_SHOES",
  mask: "SUPPLIED_AIR_RESPIRATOR",
};

export interface OfflineJudgeRequirement {
  itemCode: string;
  itemName: string;
  severity: "critical" | "warning";
}

export interface JudgeResult {
  result: PpeJudgementResult;
  modelUsed: string;
  cacheHit: boolean;
  latencyMs: number;
  rawResponseText: string;
}

interface Detection {
  classIndex: number;
  confidence: number;
  box: [number, number, number, number]; // cx, cy, w, h (모델 입력 픽셀 기준)
}

let sessionPromise: Promise<ort.InferenceSession> | null = null;

function getSession(): Promise<ort.InferenceSession> {
  if (!sessionPromise) {
    sessionPromise = ort.InferenceSession.create(MODEL_PATH);
  }
  return sessionPromise;
}

function iou(a: Detection, b: Detection): number {
  const [ax, ay, aw, ah] = a.box;
  const [bx, by, bw, bh] = b.box;
  const ax1 = ax - aw / 2;
  const ay1 = ay - ah / 2;
  const ax2 = ax + aw / 2;
  const ay2 = ay + ah / 2;
  const bx1 = bx - bw / 2;
  const by1 = by - bh / 2;
  const bx2 = bx + bw / 2;
  const by2 = by + bh / 2;

  const interW = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1));
  const interH = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1));
  const interArea = interW * interH;
  const unionArea = aw * ah + bw * bh - interArea;
  return unionArea <= 0 ? 0 : interArea / unionArea;
}

function nonMaxSuppression(detections: Detection[]): Detection[] {
  const sorted = [...detections].sort((a, b) => b.confidence - a.confidence);
  const kept: Detection[] = [];
  for (const det of sorted) {
    if (kept.some((k) => k.classIndex === det.classIndex && iou(k, det) > IOU_THRESHOLD)) continue;
    kept.push(det);
  }
  return kept;
}

// YOLO 표준 전처리: 원본 비율을 유지한 채 640x640 안에 맞추고 남는 여백은 회색(114)으로 채운다.
async function preprocess(imageBuffer: Buffer): Promise<Float32Array> {
  const { data } = await sharp(imageBuffer)
    .rotate()
    .resize(INPUT_SIZE, INPUT_SIZE, { fit: "contain", background: LETTERBOX_COLOR })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const plane = INPUT_SIZE * INPUT_SIZE;
  const chw = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    chw[i] = data[i * 3] / 255; // R
    chw[plane + i] = data[i * 3 + 1] / 255; // G
    chw[plane * 2 + i] = data[i * 3 + 2] / 255; // B
  }
  return chw;
}

async function runInference(imageBuffer: Buffer): Promise<Set<string>> {
  const session = await getSession();
  const inputData = await preprocess(imageBuffer);
  const inputTensor = new ort.Tensor("float32", inputData, [1, 3, INPUT_SIZE, INPUT_SIZE]);

  const feeds: Record<string, ort.Tensor> = { [session.inputNames[0]]: inputTensor };
  const outputMap = await session.run(feeds);
  const outputTensor = outputMap[session.outputNames[0]];
  const outputData = outputTensor.data as Float32Array;

  // 출력 형태: [1, 4+numClasses, numAnchors]
  const numClasses = CLASS_NAMES.length;
  const numAnchors = outputTensor.dims[2];

  const detections: Detection[] = [];
  for (let a = 0; a < numAnchors; a++) {
    let bestClass = -1;
    let bestScore = 0;
    for (let c = 0; c < numClasses; c++) {
      const score = outputData[(4 + c) * numAnchors + a];
      if (score > bestScore) {
        bestScore = score;
        bestClass = c;
      }
    }
    if (bestScore >= CONFIDENCE_THRESHOLD) {
      detections.push({
        classIndex: bestClass,
        confidence: bestScore,
        box: [
          outputData[0 * numAnchors + a],
          outputData[1 * numAnchors + a],
          outputData[2 * numAnchors + a],
          outputData[3 * numAnchors + a],
        ],
      });
    }
  }

  const kept = nonMaxSuppression(detections);
  return new Set(kept.map((d) => CLASS_NAMES[d.classIndex]));
}

export async function detectPpeOffline(params: {
  imageBuffer: Buffer;
  requirements: OfflineJudgeRequirement[];
}): Promise<JudgeResult> {
  const startedAt = Date.now();
  const detectedClasses = await runInference(params.imageBuffer);

  const violations: PpeViolation[] = [];
  const detectedPpe: string[] = [];
  const unverifiable: string[] = [];

  for (const req of params.requirements) {
    const modelClass = (Object.keys(CLASS_TO_ITEM_CODE) as (keyof typeof CLASS_TO_ITEM_CODE)[]).find(
      (cls) => CLASS_TO_ITEM_CODE[cls] === req.itemCode,
    );

    if (!modelClass) {
      unverifiable.push(req.itemName);
      continue;
    }

    if (detectedClasses.has(modelClass)) {
      detectedPpe.push(req.itemName);
    } else {
      violations.push({
        item_code: req.itemCode,
        item_name: req.itemName,
        severity: req.severity,
        reason: `사진에서 ${req.itemName} 착용이 감지되지 않았습니다. (오프라인 모델 판정)`,
      });
    }
  }

  const compliant = !violations.some((v) => v.severity === "critical");
  const notes =
    unverifiable.length > 0
      ? `오프라인 모드에서는 ${unverifiable.join(", ")} 항목을 판단할 수 없습니다. 정확한 확인이 필요하면 Claude 모드로 재검사하세요.`
      : undefined;

  const result: PpeJudgementResult = {
    compliant,
    detected_ppe: detectedPpe,
    violations,
    confidence: unverifiable.length > 0 ? "low" : "medium",
    notes,
  };

  return {
    result,
    modelUsed: "offline-yolov8n-ppe",
    cacheHit: false,
    latencyMs: Date.now() - startedAt,
    rawResponseText: JSON.stringify(result),
  };
}
