// QR コードモード (/qr/) の設定値。parser とエディタが読むので、uqr には依存させない。

export type QrEcc = "L" | "M" | "Q" | "H";

export const QR_DEFAULT_ECC: QrEcc = "M";

/** w / h を指定しないときの一辺 (px)。QR は正方形なので通常アイコンの 600×400 は使わない */
export const QR_DEFAULT_SIZE = 400;

/**
 * 規格 (JIS X 0510 / ISO/IEC 18004) が求める周囲の余白 (クワイエットゾーン) のモジュール数。
 * padding とは別に必ず確保する。padding を 0 にしても読み取れるようにするため。
 */
export const QR_QUIET_ZONE = 4;

const ECC_ALIASES: Record<string, QrEcc> = {
  l: "L",
  low: "L",
  m: "M",
  medium: "M",
  q: "Q",
  quartile: "Q",
  h: "H",
  high: "H",
};

/** `ecc-H` などの値を誤り訂正レベルへ。不明な値は null */
export function parseEcc(v: string): QrEcc | null {
  return ECC_ALIASES[v.trim().toLowerCase()] ?? null;
}
