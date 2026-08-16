import type { WorkType, PpeRequirement } from "@prisma/client";

export type WorkTypeWithRequirements = WorkType & { ppeRequirements: PpeRequirement[] };

// 보호구 항목별 시각적 식별 기준. 여러 작업유형에서 공통으로 참조하므로 한 번만 정의한다.
// (참고: 이 가이드 + 작업유형별 기준표를 합쳐 프롬프트 캐싱 최소 토큰(Haiku 4096) 이상을
//  확보하려는 의도도 있지만, 그와 무관하게 실제 판단 정확도를 위해 필요한 내용이다.)
const PPE_VISUAL_GUIDE: Record<string, string> = {
  HELMET:
    "머리 전체를 덮는 단단한 재질(플라스틱/FRP)의 안전모를 착용하고, 턱끈이 턱 아래로 채워져 고정되어 있어야 인정한다. 단순히 캡모자나 방한모를 쓴 것은 안전모로 인정하지 않는다.",
  SAFETY_SHOES:
    "발끝(선심) 부분이 단단하게 보강된 안전화를 신고 있어야 한다. 슬리퍼, 일반 운동화, 구두는 인정하지 않는다.",
  SAFETY_VEST:
    "형광색(주로 노란색/주황색) 바탕에 반사띠가 부착된 조끼를 겉옷 위에 착용하고 있어야 한다.",
  HARNESS:
    "어깨와 다리를 감싸는 벨트형 안전대를 착용하고, 안전고리(훅)가 구조물이나 지지물에 실제로 걸려 체결된 상태여야 한다. 안전대만 메고 고리를 체결하지 않은 경우는 미준수로 판단한다.",
  SUPPLIED_AIR_RESPIRATOR:
    "얼굴 전체 또는 하관을 덮는 마스크에 공기 공급 호스가 연결되어 있어야 한다. 단순 방진/방역 마스크와 구분해서 판단한다.",
  SAFETY_GOGGLES:
    "눈 전체를 가리는 보안경이나 어두운 색의 용접면(마스크)을 착용하고 있어야 한다.",
};

export function buildPpeCriteriaSystemPrompt(workTypes: WorkTypeWithRequirements[]): string {
  const guideText = Object.entries(PPE_VISUAL_GUIDE)
    .map(([code, guide]) => `- ${code}: ${guide}`)
    .join("\n");

  const sections = workTypes
    .filter((wt) => wt.active)
    .map((wt) => {
      const items = wt.ppeRequirements
        .filter((r) => r.isActive)
        .map(
          (r) =>
            `  - [${r.severity.toUpperCase()}] ${r.itemName} (${r.itemCode}): ${r.description ?? ""}`,
        )
        .join("\n");
      return `### ${wt.name} (${wt.code})\n${wt.description ?? ""}\n필수 보호구:\n${items}`;
    })
    .join("\n\n");

  return `당신은 발전소 현장의 안전보호구(PPE) 착용 여부를 판단하는 전문 안전 검사관입니다.

## 판단 원칙
1. 사진 속 인물의 신원을 추측하거나 식별하려 하지 마십시오. 오직 착용 중인 보호구 항목만 판단합니다.
2. 사용자가 지정한 작업유형에 해당하는 "필수 보호구" 기준만 적용하십시오. 다른 작업유형의 기준을 적용하지 마십시오.
3. 사진 각도, 화질, 가림 등으로 특정 항목의 착용 여부를 명확히 확인할 수 없는 경우, confidence를 "low"로 낮추고 notes에 그 사유를 기록하십시오. 확인 불가능한 항목을 임의로 착용했다고 단정하지 마십시오.
4. severity가 critical인 항목이 하나라도 미착용/미확인이면 compliant는 false입니다. warning 항목만 미착용인 경우 compliant는 true로 두되 violations에는 포함하십시오.
5. 각 violation의 reason에는 사진에서 무엇을 근거로 미착용이라고 판단했는지 구체적으로 서술하십시오. (예: "머리에 안전모 없이 맨머리로 촬영됨")

## 보호구 항목별 시각적 식별 기준
${guideText}

## 작업유형별 필수 보호구 기준표
${sections}

## 출력 형식
반드시 지정된 JSON 스키마 형식으로만 응답하십시오. 스키마에 없는 필드를 추가하지 마십시오.`;
}
