// SVG / PNG ダウンロード
// プレビュー用に既に SVG が <img id="preview"> の objectURL or 直リンク URL になっている
import { fitIntoOg, OG_BACKGROUND, OG_HEIGHT, OG_WIDTH } from "../ogimage";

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

/** SVG テキストを <img> に読み込み、描き終えたら objectURL を片付ける */
async function withSvgImage<T>(
  svgText: string,
  draw: (img: HTMLImageElement) => Promise<T>,
): Promise<T> {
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
    return await draw(img);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      b => (b ? resolve(b) : reject(new Error("PNG 生成失敗"))),
      "image/png",
    ),
  );
}

function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context 取得失敗");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return ctx;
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
  return withSvgImage(svgText, async img => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(outerW * scale);
    canvas.height = Math.round(outerH * scale);
    context2d(canvas).drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvasToPng(canvas);
  });
}

/**
 * 共有カード用の PNG (OG_WIDTH×OG_HEIGHT 固定)。アイコン全体を余白付きで中央に置き、
 * 周りを OG_BACKGROUND で埋める。𝕏 のカードで上下が切れないようにするため
 */
export async function svgToOgPngBlob(
  svgText: string,
  outerW: number,
  outerH: number,
): Promise<Blob> {
  return withSvgImage(svgText, async img => {
    const canvas = document.createElement("canvas");
    canvas.width = OG_WIDTH;
    canvas.height = OG_HEIGHT;
    const ctx = context2d(canvas);
    ctx.fillStyle = OG_BACKGROUND;
    ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
    const box = fitIntoOg(outerW, outerH);
    ctx.drawImage(img, box.x, box.y, box.width, box.height);
    return canvasToPng(canvas);
  });
}

/** PNG のファイル名。テキストをファイル名に使える形にし、倍率を接尾辞に付ける */
function pngFileName(baseName: string, scale = 1): string {
  const suffix = scale === 1 ? "" : `@${scale}x`;
  return `${safeBaseName(baseName)}${suffix}.png`;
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
