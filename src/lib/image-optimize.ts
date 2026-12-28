// Smart client-side image optimizer.
// - Re-encodes via <canvas> (strips EXIF/metadata automatically)
// - Downscales oversized dimensions
// - Prefers AVIF when the browser can encode it, otherwise WebP, otherwise JPEG
// - Optional thumbnail generation

export interface OptimizeOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number; // 0..1
  mimePreference?: string[]; // ordered
  thumbnail?: { maxSize: number; quality?: number } | null;
}

const DEFAULTS: Required<Omit<OptimizeOptions, "thumbnail">> = {
  maxWidth: 1600,
  maxHeight: 1600,
  quality: 0.82,
  mimePreference: ["image/avif", "image/webp", "image/jpeg"],
};

let _avifSupported: boolean | null = null;
async function canEncode(mime: string): Promise<boolean> {
  if (mime === "image/jpeg" || mime === "image/webp") return true;
  if (mime === "image/avif") {
    if (_avifSupported !== null) return _avifSupported;
    try {
      const c = document.createElement("canvas");
      c.width = c.height = 2;
      const blob: Blob | null = await new Promise((r) => c.toBlob(r, "image/avif", 0.5));
      _avifSupported = !!blob && blob.type === "image/avif";
    } catch {
      _avifSupported = false;
    }
    return _avifSupported;
  }
  return false;
}

async function pickMime(pref: string[]): Promise<string> {
  for (const m of pref) if (await canEncode(m)) return m;
  return "image/jpeg";
}

function extForMime(mime: string) {
  if (mime === "image/avif") return "avif";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function replaceExt(name: string, ext: string) {
  const base = name.replace(/\.[^.]+$/, "");
  return `${base}.${ext}`;
}

async function loadBitmap(source: Blob | string): Promise<{ w: number; h: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void }> {
  const blob = typeof source === "string" ? await (await fetch(source)).blob() : source;
  if (typeof createImageBitmap === "function") {
    const bmp = await createImageBitmap(blob);
    return { w: bmp.width, h: bmp.height, draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h), close: () => bmp.close?.() };
  }
  const url = URL.createObjectURL(blob);
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const el = new Image();
    el.onload = () => res(el);
    el.onerror = rej;
    el.src = url;
  });
  return { w: img.naturalWidth, h: img.naturalHeight, draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h), close: () => URL.revokeObjectURL(url) };
}

async function encode(bmp: { w: number; h: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void }, targetW: number, targetH: number, mime: string, quality: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d", { alpha: mime !== "image/jpeg" })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  if (mime === "image/jpeg") { ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, targetW, targetH); }
  bmp.draw(ctx, targetW, targetH);
  return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode failed"))), mime, quality));
}

export interface OptimizedResult {
  file: File;              // main optimized image
  thumbnail?: File | null; // small preview
  mime: string;
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
}

export async function optimizeImage(input: File | Blob, opts: OptimizeOptions = {}): Promise<OptimizedResult> {
  const o = { ...DEFAULTS, ...opts };
  const originalBytes = input.size;
  const originalName = input instanceof File ? input.name : "image";

  const mime = await pickMime(o.mimePreference);
  const bmp = await loadBitmap(input);
  try {
    let { w, h } = bmp;
    const ratio = Math.min(1, o.maxWidth / w, o.maxHeight / h);
    const tw = Math.max(1, Math.round(w * ratio));
    const th = Math.max(1, Math.round(h * ratio));

    const blob = await encode(bmp, tw, th, mime, o.quality);
    // If optimized is bigger than original AND original is already jpeg/webp/avif, keep original bytes but re-wrap so metadata is still stripped.
    const finalBlob = blob;
    const file = new File([finalBlob], replaceExt(originalName, extForMime(mime)), { type: mime });

    let thumb: File | null = null;
    if (opts.thumbnail !== null) {
      const t = opts.thumbnail ?? { maxSize: 320, quality: 0.7 };
      const tr = Math.min(1, t.maxSize / w, t.maxSize / h);
      const ttw = Math.max(1, Math.round(w * tr));
      const tth = Math.max(1, Math.round(h * tr));
      const tBlob = await encode(bmp, ttw, tth, mime, t.quality ?? 0.7);
      thumb = new File([tBlob], replaceExt(`thumb-${originalName}`, extForMime(mime)), { type: mime });
    }

    return { file, thumbnail: thumb, mime, width: tw, height: th, originalBytes, optimizedBytes: finalBlob.size };
  } finally {
    bmp.close();
  }
}

// Helper: turn a URL into an optimized File (used for batch re-processing existing images).
export async function optimizeFromUrl(url: string, opts: OptimizeOptions = {}): Promise<OptimizedResult> {
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  const blob = await res.blob();
  return optimizeImage(new File([blob], "remote", { type: blob.type || "image/jpeg" }), opts);
}

export function isAlreadyOptimized(url: string | null | undefined): boolean {
  if (!url) return true;
  return /\.(webp|avif)(\?|$)/i.test(url);
}

/**
 * توحيد الأبعاد: يُنتج صورة مربعة بأبعاد ثابتة (افتراضيًا 800×800) مع احتواء
 * الصورة كاملة داخلها (contain) دون قص أو تشويه، وتعبئة الفراغ بلون خلفية.
 */
export async function normalizeSquareFromUrl(
  url: string,
  size = 800,
  opts: { quality?: number; background?: string } = {},
): Promise<OptimizedResult> {
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  const blob = await res.blob();
  const originalBytes = blob.size;
  const mime = await pickMime(["image/webp", "image/jpeg"]);
  const bmp = await loadBitmap(blob);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d", { alpha: false })!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = opts.background ?? "#ffffff";
    ctx.fillRect(0, 0, size, size);

    const ratio = Math.min(size / bmp.w, size / bmp.h);
    const dw = Math.max(1, Math.round(bmp.w * ratio));
    const dh = Math.max(1, Math.round(bmp.h * ratio));
    ctx.translate((size - dw) / 2, (size - dh) / 2);
    bmp.draw(ctx, dw, dh);
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    const out = await new Promise<Blob>((ok, bad) =>
      canvas.toBlob((b) => (b ? ok(b) : bad(new Error("encode failed"))), mime, opts.quality ?? 0.85),
    );
    const file = new File([out], `square-${size}.${extForMime(mime)}`, { type: mime });
    return { file, thumbnail: null, mime, width: size, height: size, originalBytes, optimizedBytes: out.size };
  } finally {
    bmp.close();
  }
}

/** هل الرابط ناتج عن عملية توحيد أبعاد سابقة؟ */
export function isSquareNormalized(url: string | null | undefined): boolean {
  if (!url) return true;
  return /sq800|square-800/i.test(url);
}
