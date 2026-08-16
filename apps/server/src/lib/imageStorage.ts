import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// MVP 단계: 위반 건 사진만 로컬 파일시스템에 저장한다.
// TODO(Phase 4): AES-256 암호화 저장 + 보존기간 만료 자동 삭제 배치(purgeExpiredImages) 추가.
const STORAGE_DIR = path.resolve(process.cwd(), "storage", "violations");

export async function saveViolationImage(buffer: Buffer): Promise<{ path: string }> {
  await mkdir(STORAGE_DIR, { recursive: true });
  const filename = `${randomUUID()}.jpg`;
  const fullPath = path.join(STORAGE_DIR, filename);
  await writeFile(fullPath, buffer);
  return { path: path.relative(process.cwd(), fullPath) };
}
