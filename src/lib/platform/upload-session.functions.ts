import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * جلسات الرفع القابلة للاستئناف (Resumable Upload).
 * ملاحظة مهمة: «أجزاء الرفع» (Upload Chunks) منفصلة تمامًا عن
 * «دفعات المعالجة» (Processing Chunks) في محرك الاستيراد — الأولى بايتات
 * للملف، والثانية صفوف تُكتب في قاعدة البيانات.
 */

const sha256Hex = async (bytes: Uint8Array): Promise<string> => {
  const { createHash } = await import("node:crypto");
  return createHash("sha256").update(Buffer.from(bytes)).digest("hex");
};

export interface BeginUploadInput {
  fileName: string;
  fileSize: number;
  fileHash: string;
  chunkSize: number;
}

export interface BeginUploadResult {
  sessionId: string;
  /** أرقام الأجزاء المؤكدة سابقًا — الاستئناف يبدأ بعد آخرها */
  confirmed: number[];
  totalChunks: number;
  resumed: boolean;
  completed: boolean;
}

export const beginUploadSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: BeginUploadInput) => d)
  .handler(async ({ data, context }): Promise<BeginUploadResult> => {
    const supabase = context.supabase;
    const userId = context.userId;
    const totalChunks = Math.max(1, Math.ceil(data.fileSize / data.chunkSize));

    const { data: existing } = await supabase
      .from("import_upload_sessions")
      .select("id, status, total_chunks")
      .eq("user_id", userId)
      .eq("file_hash", data.fileHash)
      .eq("file_size", data.fileSize)
      .eq("chunk_size", data.chunkSize)
      .in("status", ["active", "completed"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (existing) {
      const { data: chunks } = await supabase
        .from("import_upload_chunks")
        .select("chunk_index")
        .eq("session_id", existing.id)
        .order("chunk_index");
      return {
        sessionId: existing.id,
        confirmed: (chunks ?? []).map((c: any) => c.chunk_index),
        totalChunks: existing.total_chunks,
        resumed: true,
        completed: existing.status === "completed",
      };
    }

    const { data: created, error } = await supabase
      .from("import_upload_sessions")
      .insert({
        user_id: userId,
        file_name: data.fileName,
        file_size: data.fileSize,
        file_hash: data.fileHash,
        chunk_size: data.chunkSize,
        total_chunks: totalChunks,
        status: "active",
      })
      .select("id")
      .single();
    if (error || !created) throw new Error(error?.message ?? "upload_session_failed");

    return { sessionId: created.id, confirmed: [], totalChunks, resumed: false, completed: false };
  });

export interface PutChunkInput {
  sessionId: string;
  index: number;
  /** محتوى الجزء بترميز base64 */
  data: string;
  /** بصمة الجزء كما حسبها العميل */
  sha256: string;
}

export const putUploadChunk = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: PutChunkInput) => d)
  .handler(async ({ data, context }): Promise<{ index: number; confirmed: number }> => {
    const supabase = context.supabase;
    const bytes = new Uint8Array(Buffer.from(data.data, "base64"));
    const digest = await sha256Hex(bytes);
    if (digest !== data.sha256) throw new Error("CHUNK_CHECKSUM_MISMATCH: بصمة الجزء غير مطابقة.");

    const { error } = await supabase
      .from("import_upload_chunks")
      .upsert(
        { session_id: data.sessionId, chunk_index: data.index, byte_size: bytes.length, sha256: digest, data: data.data },
        { onConflict: "session_id,chunk_index" },
      );
    if (error) throw new Error(error.message);

    const { count } = await supabase
      .from("import_upload_chunks")
      .select("chunk_index", { count: "exact", head: true })
      .eq("session_id", data.sessionId);

    return { index: data.index, confirmed: count ?? 0 };
  });

export interface CompleteUploadResult {
  ok: boolean;
  hash: string;
  size: number;
  expectedHash: string;
}

export const completeUploadSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { sessionId: string }) => d)
  .handler(async ({ data, context }): Promise<CompleteUploadResult> => {
    const supabase = context.supabase;
    const { data: session, error: sErr } = await supabase
      .from("import_upload_sessions")
      .select("id, file_hash, file_size, total_chunks")
      .eq("id", data.sessionId)
      .maybeSingle();
    if (sErr || !session) throw new Error("upload_session_not_found");

    const { data: chunks } = await supabase
      .from("import_upload_chunks")
      .select("chunk_index, data")
      .eq("session_id", data.sessionId)
      .order("chunk_index");
    const list = chunks ?? [];
    if (list.length !== session.total_chunks)
      throw new Error(`UPLOAD_INCOMPLETE: ${list.length}/${session.total_chunks} جزء مؤكد.`);

    const buf = Buffer.concat(list.map((c: any) => Buffer.from(c.data, "base64")));
    const hash = await sha256Hex(new Uint8Array(buf));
    const ok = hash === session.file_hash && buf.length === Number(session.file_size);

    await supabase
      .from("import_upload_sessions")
      .update({
        status: ok ? "completed" : "failed",
        verified_hash: hash,
        completed_at: new Date().toISOString(),
      })
      .eq("id", data.sessionId);

    if (!ok) throw new Error("UPLOAD_CHECKSUM_MISMATCH: بصمة الملف بعد الرفع غير مطابقة.");
    return { ok, hash, size: buf.length, expectedHash: session.file_hash };
  });
