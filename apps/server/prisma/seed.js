import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const ZONES = [
    { code: "TURBINE", name: "터빈동" },
    { code: "BOILER", name: "보일러동" },
    { code: "YARD", name: "야외설비" },
];
const WORK_TYPES = [
    {
        code: "GENERAL",
        name: "일반 작업",
        description: "특수 위험요인이 없는 통상적인 현장 작업",
        requirements: [
            { itemCode: "HELMET", itemName: "안전모", severity: "critical", description: "턱끈을 포함해 안전모를 정상 착용했는지 확인" },
            { itemCode: "SAFETY_SHOES", itemName: "안전화", severity: "critical", description: "선심이 보강된 안전화 착용 여부" },
            { itemCode: "SAFETY_VEST", itemName: "안전조끼", severity: "warning", description: "고시인성 안전조끼 착용 여부" },
        ],
    },
    {
        code: "HEIGHT",
        name: "고소작업",
        description: "2m 이상 고소에서 수행하는 작업",
        requirements: [
            { itemCode: "HELMET", itemName: "안전모", severity: "critical", description: "턱끈 포함 정상 착용" },
            { itemCode: "HARNESS", itemName: "안전대/안전고리", severity: "critical", description: "안전대를 착용하고 안전고리가 구조물에 체결되어 있는지 확인" },
            { itemCode: "SAFETY_SHOES", itemName: "안전화", severity: "critical", description: "미끄럼 방지 안전화 착용 여부" },
        ],
    },
    {
        code: "CONFINED",
        name: "밀폐작업",
        description: "탱크, 맨홀 등 밀폐공간 출입 작업",
        requirements: [
            { itemCode: "HELMET", itemName: "안전모", severity: "critical", description: "턱끈 포함 정상 착용" },
            { itemCode: "SUPPLIED_AIR_RESPIRATOR", itemName: "송기마스크", severity: "critical", description: "송기마스크 또는 공기호흡기 착용 여부" },
        ],
    },
    {
        code: "HOT_WORK",
        name: "화기작업",
        description: "용접, 절단 등 불꽃/고열이 발생하는 작업",
        requirements: [
            { itemCode: "SAFETY_GOGGLES", itemName: "보안경/용접면", severity: "critical", description: "차광 보안경 또는 용접면 착용 여부" },
        ],
    },
    {
        code: "LIFTING",
        name: "기중작업",
        description: "크레인, 호이스트 등을 이용한 인양 작업",
        requirements: [
            { itemCode: "HELMET", itemName: "안전모", severity: "critical", description: "턱끈 포함 정상 착용" },
            { itemCode: "SAFETY_SHOES", itemName: "안전화", severity: "critical", description: "선심 보강 안전화 착용 여부" },
        ],
    },
    {
        code: "MEWP",
        name: "고소작업대 작업",
        description: "고소작업대(차량탑재형 등) 이용 작업",
        requirements: [
            { itemCode: "HELMET", itemName: "안전모", severity: "critical", description: "턱끈 포함 정상 착용" },
            { itemCode: "HARNESS", itemName: "안전대(작업대 난간 체결)", severity: "critical", description: "안전대 고리가 작업대 난간에 체결되어 있는지 확인" },
            { itemCode: "SAFETY_SHOES", itemName: "안전화", severity: "warning", description: "미끄럼 방지 안전화 착용 여부" },
        ],
    },
    {
        code: "EXCAVATION",
        name: "굴착작업",
        description: "터파기, 굴착 관련 작업",
        requirements: [
            { itemCode: "HELMET", itemName: "안전모", severity: "critical", description: "턱끈 포함 정상 착용" },
            { itemCode: "SAFETY_SHOES", itemName: "안전화", severity: "critical", description: "선심 보강 안전화 착용 여부" },
        ],
    },
];
async function main() {
    for (const zone of ZONES) {
        await prisma.zone.upsert({ where: { code: zone.code }, update: {}, create: zone });
    }
    for (const wt of WORK_TYPES) {
        const created = await prisma.workType.upsert({
            where: { code: wt.code },
            update: { name: wt.name, description: wt.description },
            create: { code: wt.code, name: wt.name, description: wt.description },
        });
        for (const req of wt.requirements) {
            const existing = await prisma.ppeRequirement.findFirst({
                where: { workTypeId: created.id, itemCode: req.itemCode },
            });
            if (existing) {
                await prisma.ppeRequirement.update({
                    where: { id: existing.id },
                    data: { itemName: req.itemName, severity: req.severity, description: req.description },
                });
            }
            else {
                await prisma.ppeRequirement.create({
                    data: { workTypeId: created.id, ...req },
                });
            }
        }
    }
    await prisma.systemSetting.upsert({
        where: { key: "default_ai_model" },
        update: {},
        create: { key: "default_ai_model", value: "claude-haiku-4-5" },
    });
    await prisma.systemSetting.upsert({
        where: { key: "image_retention_days" },
        update: {},
        create: { key: "image_retention_days", value: "14" },
    });
    console.log("시드 완료: 구역 %d개, 작업유형 %d개", ZONES.length, WORK_TYPES.length);
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
