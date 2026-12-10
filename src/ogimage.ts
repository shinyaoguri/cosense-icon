// 共有カード (og:image) 用の PNG。
//
// 𝕏 は og:image の SVG をカードに出さないので PNG が要る。ただし Worker で描くと 1 枚
// 数十 ms の CPU とフォント取得が要るため、PNG はエディタ (ブラウザ) で作ってアップロードし、
// Worker は R2 へ置いて返すだけにする。このモジュールは Worker とエディタの両方から使う
// 純粋関数だけを持つ (Worker 固有の型は持ち込まない)。

/** カード画像の大きさ。𝕏 の大きいカード (約 1.91:1) に合わせた固定サイズ */
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
/** アイコンの周りに取る余白 (px) */
export const OG_MARGIN = 48;
/** アイコンの外側を埋める色 (エディタの背景と同じ明るいグレー) */
export const OG_BACKGROUND = "#efefef";
/** アップロードの上限。1200×630 の PNG なら通常 100KB 前後で、これを超えるのは異常 */
export const OG_MAX_BYTES = 5_000_000;

// R2 キーの prefix。画像の形 (サイズ・余白・背景) を変えたら bump する
export const OG_KEY_VERSION = "og1";

/**
 * エディタ URL のパスを、キーにする形へ揃える。
 * WHATWG の URL パーサに通すので、ブラウザの location.pathname と Worker の url.pathname の
 * どちらから来ても同じ文字列になる。末尾の `.svg` と `/` は落とす (画像 URL とエディタ URL を同一視)。
 * トップ (`/`) や解釈できない入力は null。
 */
export function normalizeOgPath(pathname: string): string | null {
  let p: string;
  try {
    p = new URL(pathname, "https://og.invalid").pathname;
  } catch {
    return null;
  }
  p = p.replace(/\.svg$/i, "").replace(/\/+$/, "");
  return p.length > 1 ? p : null;
}

/** 正規化済みパスのハッシュ (SHA-256 の先頭 32 桁) */
export async function ogHash(normalizedPath: string): Promise<string> {
  const buf = new TextEncoder().encode(`${OG_KEY_VERSION}|${normalizedPath}`);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  let hex = "";
  for (const b of digest) hex += b.toString(16).padStart(2, "0");
  return hex.slice(0, 32);
}

export function ogR2Key(hash: string): string {
  return `${OG_KEY_VERSION}/${hash}.png`;
}

/** 画像を配信するパス。Worker のルーティングは OG_IMAGE_PATH_RE で受ける */
export function ogImagePath(hash: string): string {
  return `/og/${hash}.png`;
}

export const OG_IMAGE_PATH_RE = /^\/og\/([0-9a-f]{32})\.png$/;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * PNG の幅と高さを読む。シグネチャと、最初のチャンクが IHDR であることを確かめる。
 * PNG でなければ null。中身の妥当性 (CRC・画素) までは見ない
 */
export function readPngSize(bytes: Uint8Array): { width: number; height: number } | null {
  // シグネチャ 8 + 長さ 4 + "IHDR" 4 + 幅 4 + 高さ 4
  if (bytes.length < 24) return null;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13) return null;
  const type = String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!);
  if (type !== "IHDR") return null;
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

export type OgUploadCheck =
  | { ok: true }
  | { ok: false; status: number; message: string };

/** アップロードされた画像がカード画像として受け付けられるか */
export function checkOgImage(bytes: Uint8Array): OgUploadCheck {
  if (bytes.length > OG_MAX_BYTES) {
    return { ok: false, status: 413, message: "image too large" };
  }
  const size = readPngSize(bytes);
  if (!size) return { ok: false, status: 400, message: "not a png" };
  if (size.width !== OG_WIDTH || size.height !== OG_HEIGHT) {
    return {
      ok: false,
      status: 400,
      message: `png must be ${OG_WIDTH}x${OG_HEIGHT} (got ${size.width}x${size.height})`,
    };
  }
  return { ok: true };
}

/**
 * w×h のアイコンを、カード画像に余白付きで収める配置。縦横比は保ち、中央に置く。
 * 小さいアイコンも枠いっぱいまで拡大する (カードで小さく見えないように)
 */
export function fitIntoOg(
  w: number,
  h: number,
): { x: number; y: number; width: number; height: number } {
  const boxW = OG_WIDTH - OG_MARGIN * 2;
  const boxH = OG_HEIGHT - OG_MARGIN * 2;
  const scale = Math.min(boxW / w, boxH / h);
  const width = Math.round(w * scale);
  const height = Math.round(h * scale);
  return {
    x: Math.round((OG_WIDTH - width) / 2),
    y: Math.round((OG_HEIGHT - height) / 2),
    width,
    height,
  };
}
