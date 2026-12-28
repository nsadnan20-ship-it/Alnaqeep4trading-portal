/**
 * عميل الرفع القابل للاستئناف — يعمل مع جلسات الرفع الخادمية.
 * الأجزاء المؤكدة لا تُعاد، والاستئناف يبدأ من أول جزء غير مؤكد،
 * ويُتحقق من بصمة الملف الكاملة (SHA-256) بعد اكتمال الرفع.
 */
import {
  beginUploadSession,
  putUploadChunk,
  completeUploadSession,
} from "./upload-session.functions";

/** حجم جزء الرفع الافتراضي (بايت) — منفصل عن حجم دفعة المعالجة. */
export const UPLOAD_CHUNK_SIZE = 512 * 1024;

const toHex = (buf: ArrayBuffer) =>
  Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

/** SHA-256 لأي بيانات ثنائية. */
export async function sha256Bytes(bytes: ArrayBuffer): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", bytes));
}

/** SHA-256 للملف كاملاً — مفتاح كشف التكرار. */
export async function sha256File(file: Blob): Promise<string> {
  return sha256Bytes(await file.arrayBuffer());
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) {
    s += String.fromCharCode(...bytes.subarray(i, i + CH));
  }
  return btoa(s);
}

export interface ResumableUploadResult {
  sessionId: string;
  hash: string;
  size: number;
  resumed: boolean;
  uploadedChunks: number;
  skippedChunks: number;
  totalChunks: number;
}

export async function uploadFileResumable(
  file: File,
  opts: {
    chunkSize?: number;
    fileHash?: string;
    signal?: AbortSignal;
    onProgress?: (p: { done: number; total: number }) => void;
  } = {},
): Promise<ResumableUploadResult> {
  const chunkSize = opts.chunkSize ?? UPLOAD_CHUNK_SIZE;
  const hash = opts.fileHash ?? (await sha256File(file));

  const session = await beginUploadSession({
    data: { fileName: file.name, fileSize: file.size, fileHash: hash, chunkSize },
  });

  const total = session.totalChunks;
  const confirmed = new Set(session.confirmed);
  let uploaded = 0;

  for (let i = 0; i < total; i++) {
    if (opts.signal?.aborted) throw new Error("upload_aborted");
    if (confirmed.has(i)) {
      opts.onProgress?.({ done: i + 1, total });
      continue;
    }
    const blob = file.slice(i * chunkSize, Math.min((i + 1) * chunkSize, file.size));
    const buf = await blob.arrayBuffer();
    const bytes = new Uint8Array(buf);
    await putUploadChunk({
      data: {
        sessionId: session.sessionId,
        index: i,
        data: toBase64(bytes),
        sha256: await sha256Bytes(buf),
      },
    });
    uploaded++;
    opts.onProgress?.({ done: i + 1, total });
  }

  const done = await completeUploadSession({ data: { sessionId: session.sessionId } });

  return {
    sessionId: session.sessionId,
    hash: done.hash,
    size: done.size,
    resumed: session.resumed,
    uploadedChunks: uploaded,
    skippedChunks: total - uploaded,
    totalChunks: total,
  };
}
