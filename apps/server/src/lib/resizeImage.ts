import sharp from "sharp";

// Claude Vision 토큰 비용 절감을 위해 장변 1568px로 리사이즈 (Haiku/Sonnet 표준 해상도 상한)
export async function resizeForVision(
  buffer: Buffer,
): Promise<{ buffer: Buffer; mediaType: "image/jpeg" }> {
  const resized = await sharp(buffer)
    .rotate() // EXIF 방향 정보 반영 (회전된 사진 방지)
    .resize({ width: 1568, height: 1568, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 85 })
    .toBuffer();

  return { buffer: resized, mediaType: "image/jpeg" };
}
