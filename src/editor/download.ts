// SVG / PNG ダウンロード
// プレビュー用に既に SVG が <img id="preview"> の objectURL or 直リンク URL になっている

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeBaseName(text: string): string {
  // ファイル名として使える形に。空なら "icon"
  const cleaned = text
    .replace(/[\\/:*?"<>|\r\n\t]/g, "")
    .trim()
    .slice(0, 40);
  return cleaned || "icon";
}

export async function downloadSvg(svgText: string, baseName: string): Promise<void> {
  const blob = new Blob([svgText], { type: "image/svg+xml" });
  triggerDownload(blob, `${safeBaseName(baseName)}.svg`);
}

/**
 * SVG テキストを Canvas に描いて PNG の Blob にする。
 * outerW / outerH は回転を反映した出力サイズ (px)。scale 倍で描く
 */
export async function svgToPngBlob(
  svgText: string,
  outerW: number,
  outerH: number,
  scale = 1,
): Promise<Blob> {
  const svgBlob = new Blob([svgText], { type: "image/svg+xml" });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("SVG の読み込みに失敗しました"));
      img.src = svgUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(outerW * scale);
    canvas.height = Math.round(outerH * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context 取得失敗");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(res =>
      canvas.toBlob(b => res(b), "image/png"),
    );
    if (!blob) throw new Error("PNG 生成失敗");
    return blob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

/** PNG のファイル名。テキストをファイル名に使える形にし、倍率を接尾辞に付ける */
export function pngFileName(baseName: string, scale = 1): string {
  const suffix = scale === 1 ? "" : `@${scale}x`;
  return `${safeBaseName(baseName)}${suffix}.png`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  triggerDownload(blob, filename);
}

export async function downloadPng(
  svgText: string,
  outerW: number,
  outerH: number,
  scale: number,
  baseName: string,
): Promise<void> {
  const blob = await svgToPngBlob(svgText, outerW, outerH, scale);
  triggerDownload(blob, pngFileName(baseName, scale));
}
