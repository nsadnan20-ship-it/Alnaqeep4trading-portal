/**
 * المرحلة 1 — بوابات DQS، كشف التكرار بـ SHA-256، والرفع القابل للاستئناف.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHash } from "node:crypto";
import { evaluateDqs } from "@/lib/platform/dqs";
import { decideImportGate, duplicateKey, type PriorJob } from "@/lib/platform/import-gate.logic";

// ─────────────────── خادم رفع وهمي داخل الذاكرة (يحاكي دوال الخادم) ───────────────────
type Session = { id: string; hash: string; size: number; chunkSize: number; total: number; status: string };
const sessions = new Map<string, Session>();
const chunks = new Map<string, Map<number, Buffer>>();
const byHash = new Map<string, string>();
let failNextChunk = false;

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

vi.mock("@/lib/platform/upload-session.functions", () => ({
  beginUploadSession: async ({ data }: any) => {
    const key = `${data.fileHash}:${data.fileSize}:${data.chunkSize}`;
    const existingId = byHash.get(key);
    if (existingId) {
      const s = sessions.get(existingId)!;
      return {
        sessionId: s.id,
        confirmed: [...(chunks.get(s.id)?.keys() ?? [])].sort((a, b) => a - b),
        totalChunks: s.total,
        resumed: true,
        completed: s.status === "completed",
      };
    }
    const id = `s${sessions.size + 1}`;
    const total = Math.max(1, Math.ceil(data.fileSize / data.chunkSize));
    sessions.set(id, { id, hash: data.fileHash, size: data.fileSize, chunkSize: data.chunkSize, total, status: "active" });
    chunks.set(id, new Map());
    byHash.set(key, id);
    return { sessionId: id, confirmed: [], totalChunks: total, resumed: false, completed: false };
  },
  putUploadChunk: async ({ data }: any) => {
    if (failNextChunk) {
      failNextChunk = false;
      throw new Error("network_down");
    }
    const buf = Buffer.from(data.data, "base64");
    if (sha(buf) !== data.sha256) throw new Error("CHUNK_CHECKSUM_MISMATCH");
    chunks.get(data.sessionId)!.set(data.index, buf);
    return { index: data.index, confirmed: chunks.get(data.sessionId)!.size };
  },
  completeUploadSession: async ({ data }: any) => {
    const s = sessions.get(data.sessionId)!;
    const map = chunks.get(s.id)!;
    if (map.size !== s.total) throw new Error("UPLOAD_INCOMPLETE");
    const buf = Buffer.concat([...map.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v));
    const hash = sha(buf);
    if (hash !== s.hash || buf.length !== s.size) throw new Error("UPLOAD_CHECKSUM_MISMATCH");
    s.status = "completed";
    return { ok: true, hash, size: buf.length, expectedHash: s.hash };
  },
}));

const { uploadFileResumable, sha256File } = await import("@/lib/platform/resumable-upload");

beforeEach(() => {
  failNextChunk = false;
});

describe("بوابات DQS", () => {
  it("95 → اعتماد", () => {
    const v = evaluateDqs(95);
    expect(v.decision).toBe("approve");
    expect(v.allowed).toBe(true);
  });
  it("80 → اعتماد مع تحذيرات", () => {
    const v = evaluateDqs(80);
    expect(v.decision).toBe("approve_with_warnings");
    expect(v.allowed).toBe(true);
  });
  it("60 → إيقاف لمراجعة بشرية", () => {
    const v = evaluateDqs(60);
    expect(v.decision).toBe("hold");
    expect(v.allowed).toBe(false);
    expect(v.requiresHumanReview).toBe(true);
  });
  it("40 → رفض", () => {
    const v = evaluateDqs(40);
    expect(v.decision).toBe("reject");
    expect(v.allowed).toBe(false);
  });
});

describe("تنفيذ البوابة في مسار الخادم", () => {
  const base = { humanApproved: false, hasHash: true, prior: [] as PriorJob[], action: null };
  it("يرفض <50 ولا يمكن تجاوزه بالاعتماد البشري", () => {
    expect(() => decideImportGate({ ...base, score: 40 })).toThrow(/DQS_REJECTED/);
    expect(() => decideImportGate({ ...base, score: 40, humanApproved: true })).toThrow(/DQS_REJECTED/);
  });
  it("يوقف 50–74 حتى الاعتماد البشري", () => {
    expect(() => decideImportGate({ ...base, score: 60 })).toThrow(/DQS_HOLD/);
    expect(decideImportGate({ ...base, score: 60, humanApproved: true }).proceed).toBe(true);
  });
  it("يمرر 75+ مباشرة", () => {
    expect(decideImportGate({ ...base, score: 80 }).proceed).toBe(true);
    expect(decideImportGate({ ...base, score: 95 }).dqs.decision).toBe("approve");
  });
});

describe("كشف التكرار بـ SHA-256", () => {
  const prior: PriorJob[] = [{ jobId: "j1", at: "2026-08-12", fileName: "a.xlsx", inserted: 10, updated: 2 }];
  it("مفتاح التكرار = بصمة الملف + الجدول", () => {
    expect(duplicateKey("abc", "products")).toBe("abc:products");
  });
  it("الرفع الأول يمر ثم الثاني يُكتشف كمكرر", () => {
    expect(decideImportGate({ score: 95, humanApproved: false, hasHash: true, prior: [], action: null }).duplicate).toBeNull();
    expect(() =>
      decideImportGate({ score: 95, humanApproved: false, hasHash: true, prior, action: null }),
    ).toThrow(/DUPLICATE_FILE/);
  });
  it("الخيارات الأربعة تعمل", () => {
    const run = (action: any) => decideImportGate({ score: 95, humanApproved: false, hasHash: true, prior, action });
    expect(run("ignore").proceed).toBe(false);
    expect(run("replace").proceed).toBe(true);
    expect(run("merge").proceed).toBe(true);
    const nv = run("new_version");
    expect(nv.proceed).toBe(true);
    expect(nv.version).toBe(2);
  });
});

describe("الرفع القابل للاستئناف", () => {
  const makeFile = (bytes: number) => {
    const data = new Uint8Array(bytes).map((_, i) => (i * 7) % 251);
    return new File([data], "big.csv", { type: "text/csv" });
  };

  it("يستأنف من آخر جزء مؤكد ويطابق البصمة النهائية", async () => {
    const file = makeFile(5000);
    const hash = await sha256File(file);
    expect(hash).toBe(sha(Buffer.from(await file.arrayBuffer())));

    // انقطاع أثناء الجزء الثاني
    failNextChunk = false;
    const chunkSize = 1000;
    let done = 0;
    await expect(
      (async () => {
        await uploadFileResumable(file, {
          chunkSize,
          fileHash: hash,
          onProgress: ({ done: d }) => {
            done = d;
            if (d === 2) failNextChunk = true;
          },
        });
      })(),
    ).rejects.toThrow(/network_down/);
    expect(done).toBeGreaterThanOrEqual(2);

    // الاستئناف: الأجزاء المؤكدة لا تُعاد
    const res = await uploadFileResumable(file, { chunkSize, fileHash: hash });
    expect(res.resumed).toBe(true);
    expect(res.skippedChunks).toBeGreaterThan(0);
    expect(res.uploadedChunks).toBeLessThan(res.totalChunks);
    expect(res.hash).toBe(hash);
    expect(res.size).toBe(5000);
  });
});
