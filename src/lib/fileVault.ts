import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { DATA_DIR } from "@/lib/db";

export type VaultCategory = "tuition" | "dossier" | "exam" | "ticket";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB

export function detectMagicMime(buf: Buffer): { ok: true; ext: string; mime: string } | { ok: false } {
  if (buf.length < 4) return { ok: false };
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ok: true, ext: "png", mime: "image/png" };
  }
  // JPG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ok: true, ext: "jpg", mime: "image/jpeg" };
  }
  // PDF: 25 50 44 46 (%PDF)
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
    return { ok: true, ext: "pdf", mime: "application/pdf" };
  }
  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ok: true, ext: "webp", mime: "image/webp" };
  }
  return { ok: false };
}

export async function saveToPrivateVault(params: {
  category: VaultCategory;
  ownerId: string;
  base64Content: string;
}): Promise<{ ok: true; fileId: string; sizeKb: number; mime: string } | { ok: false; error: string }> {
  const rawBase64 = params.base64Content.replace(/^data:[^;]+;base64,/, "");
  const buf = Buffer.from(rawBase64, "base64");
  if (buf.length === 0 || buf.length > MAX_FILE_BYTES) {
    return { ok: false, error: "حجم فایل نامعتبر است (حداکثر ۵ مگابایت)." };
  }

  const magic = detectMagicMime(buf);
  if (!magic.ok) {
    return { ok: false, error: "فرمت فایل مجاز نیست (فقط PNG، JPG، WEBP یا PDF)." };
  }

  const uuid = crypto.randomUUID();
  const dir = path.join(DATA_DIR, "uploads", params.category);
  await fs.mkdir(dir, { recursive: true });
  const fileName = `${uuid}.${magic.ext}`;
  const fullPath = path.join(dir, fileName);
  await fs.writeFile(fullPath, buf);

  // Store lightweight metadata sidecar for ownership & mime verification
  await fs.writeFile(
    path.join(dir, `${uuid}.meta.json`),
    JSON.stringify({
      id: uuid,
      category: params.category,
      ownerId: params.ownerId,
      mime: magic.mime,
      fileName,
      createdAt: new Date().toISOString(),
    }),
    "utf8"
  );

  return {
    ok: true,
    fileId: `${params.category}__${uuid}`,
    sizeKb: Math.max(1, Math.round(buf.length / 1024)),
    mime: magic.mime,
  };
}
