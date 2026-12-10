import { encode } from "uqr";
import { QR_QUIET_ZONE, type QrEcc } from "./qroptions";
import { escapeXml } from "./svg";

// QR コードモード (/qr/) の描画。入力だけで見た目が決まるので、Worker がその場で SVG を組む
// (数式モードのようなブラウザ描画 + R2 登録は要らない)。
// 設定値の解釈は依存の無い qroptions.ts に分けてある (エディタのバンドルに uqr を入れないため)。

/** true = 暗モジュール。外周のクワイエットゾーンは含まない */
export type QrMatrix = boolean[][];

/**
 * 文字列を QR の行列にする。容量 (バージョン 40) を超える、または UTF-8 に
 * できない文字 (孤立サロゲート) を含む場合は null。
 */
export function encodeQr(text: string, ecc: QrEcc): QrMatrix | null {
  try {
    return encode(text, { ecc, border: 0 }).data;
  } catch {
    return null;
  }
}

export interface QrRenderOptions {
  width: number;
  height: number;
  padding: number;
  radius: number;
  bg: string;
  fg: string;
}

// 暗モジュールを行ごとの連続区間 (run) にまとめた 1 本の path。
// モジュール単位の整数座標で書き、外側の transform で拡大する。
function matrixPath(matrix: QrMatrix): string {
  const parts: string[] = [];
  matrix.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (!row[x]) {
        x++;
        continue;
      }
      const start = x;
      while (x < row.length && row[x]) x++;
      parts.push(`M${start} ${y}h${x - start}v1h${start - x}z`);
    }
  });
  return parts.join("");
}

function fmt(n: number): string {
  return String(Math.round(n * 1000) / 1000);
}

/**
 * 行列を w×h のキャンバス中央に置いた SVG。QR 本体 + クワイエットゾーンが
 * `min(w, h) - 2 * padding` の正方形に収まるようモジュール寸法を決める。
 */
export function renderQrMatrixSvg(matrix: QrMatrix, opts: QrRenderOptions): string {
  const { width, height, bg, fg } = opts;
  const n = matrix.length;
  const side = Math.max(1, Math.min(width, height) - opts.padding * 2);
  const module = side / (n + QR_QUIET_ZONE * 2);
  const codeSide = module * n;
  const x0 = (width - codeSide) / 2;
  const y0 = (height - codeSide) / 2;
  const radius = Math.max(0, Math.min(opts.radius, width / 2, height / 2));
  const rx = radius > 0 ? ` rx="${fmt(radius)}" ry="${fmt(radius)}"` : "";

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}"${rx} fill="${escapeXml(bg)}"/>` +
    `<path transform="translate(${fmt(x0)} ${fmt(y0)}) scale(${fmt(module)})" fill="${escapeXml(fg)}" shape-rendering="crispEdges" d="${matrixPath(matrix)}"/>` +
    `</svg>`
  );
}

/** 文字列から SVG まで。エンコードできない場合は null */
export function renderQrSvg(
  text: string,
  ecc: QrEcc,
  opts: QrRenderOptions,
): string | null {
  const matrix = encodeQr(text, ecc);
  return matrix ? renderQrMatrixSvg(matrix, opts) : null;
}

/** エンコードできなかったときに返す画像。壊れた画像アイコンより理由が分かる */
export function renderQrErrorSvg(opts: QrRenderOptions, message: string): string {
  const { width, height } = opts;
  const fontSize = Math.max(10, Math.min(width, height) / 16);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="${width}" height="${height}" fill="#fef2f2"/>` +
    `<text x="50%" y="50%" text-anchor="middle" dominant-baseline="central" font-family="sans-serif" font-size="${fmt(fontSize)}" fill="#b91c1c">${escapeXml(message)}</text>` +
    `</svg>`
  );
}
