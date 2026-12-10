import type { IconOpts } from "../pathrender";
import { computeDayCount, DEFAULT_TZ, isDynamicKeyword } from "../dynamic";
import { QR_DEFAULT_ECC } from "../qroptions";
import { $input, $select, $textarea } from "./dom";

export interface Defaults {
  bg: string;
  fg: string;
  w: number;
  h: number;
  weight: string;
  padding: number;
  radius: number;
  align: string;
  lh: number;
  ls: number;
  font: string;
  rotate: number;
}

export const defaults: Defaults = {
  bg: "#ffffff",
  fg: "#000000",
  w: 600,
  h: 400,
  weight: "700",
  padding: 24,
  radius: 0,
  align: "center",
  lh: 1.2,
  ls: 0,
  font: "sans",
  rotate: 0,
};

export interface InitialValues extends Defaults {
  text: string;
  sizeAuto: boolean;
  size: number;
  fontCustom: string;
}

export const initial: InitialValues = {
  ...defaults,
  text: "",
  sizeAuto: true,
  size: 160,
  fontCustom: "",
};

// 組版側と共有する型なので正本は src/pathrender.ts。従来どおりここから import できる。
export type { IconOpts } from "../pathrender";

export function collectIconOpts(): IconOpts {
  const r = (+$input("rotate").value || 0) as IconOpts["rotate"];
  const shadowOn = $input("shadow").checked;
  const strokeOn = $input("stroke").checked;
  return {
    width: +$input("w").value,
    height: +$input("h").value,
    padding: +$input("padding").value,
    radius: +$input("radius").value,
    lh: +$input("lh").value,
    bg: $input("bg").value,
    fg: $input("fg").value,
    align: $select("align").value as IconOpts["align"],
    size: $input("sizeAuto").checked ? null : +$input("size").value,
    rotate: r,
    shadow: shadowOn ? "on" : undefined,
    shadowBlur: +$input("shadowBlur").value || 4,
    shadowColor: $input("shadowColor").value,
    stroke: strokeOn ? $input("strokeColor").value : undefined,
    strokeWidth: +$input("strokeWidth").value || 0,
    gradTo: $input("grad").checked ? $input("gradColor").value : undefined,
    gradAngle: +$input("gradAngle").value || 135,
  };
}

export function currentFontValue(): string {
  const v = $select("font").value;
  if (v === "custom") return $input("fontCustom").value.trim();
  return v;
}

export function isMathMode(): boolean {
  const inp = document.getElementById("math") as HTMLInputElement | null;
  return !!inp?.checked;
}

export function isVerticalMode(): boolean {
  const inp = document.getElementById("vertical") as HTMLInputElement | null;
  return !!inp?.checked;
}

export function isWrapMode(): boolean {
  const inp = document.getElementById("wrap") as HTMLInputElement | null;
  return !!inp?.checked;
}

export function isQrMode(): boolean {
  const inp = document.getElementById("qr") as HTMLInputElement | null;
  return !!inp?.checked;
}

export function isCountMode(): boolean {
  const inp = document.getElementById("count") as HTMLInputElement | null;
  return !!inp?.checked;
}

/**
 * URL に載る実際のテキスト行。build() と同じく、空なら "sample" に落ちる。
 * サーバが同じ文字集合を導けるよう、パック登録はこれを見る。
 */
export function effectiveTextLines(): string[] {
  const raw = $textarea("text").value;
  return (raw.length ? raw : "sample").split(/\r?\n/);
}

/** 現在のテキストが動的キーワード (today / week / month / year) ならそれを返す */
export function currentDynamicKeyword(): string | null {
  return isDynamicKeyword(effectiveTextLines());
}

/**
 * アクセス時点で内容が決まるアイコンか (countdown / countup / today 等)。
 * この種のパスは毎回サーバで描き直されるので、エディタが Path 化した SVG を
 * R2 に登録しても引かれない。
 */
export function isLiveContent(): boolean {
  return isCountMode() || currentDynamicKeyword() !== null;
}

/**
 * プレビューに埋める日数。サーバと同じ computeDayCount を、ブラウザのタイムゾーンで呼ぶ。
 * サーバはアクセス元 IP から TZ を推定するので、エディタを開いている本人にとっては
 * ブラウザの TZ が同じ答えを返す。
 */
export function currentDayCount(): number {
  const kind = $select("countMode").value === "countup" ? "up" : "down";
  const date = $input("countDate").value || undefined;
  return computeDayCount(kind, date, new Date(), browserTimezone());
}

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || DEFAULT_TZ;
  } catch {
    return DEFAULT_TZ;
  }
}

/**
 * QR モードの URL。QR が使うオプション (色・サイズ・余白・角丸・誤り訂正) だけを載せる。
 * 中身は `\n` に変換せず、改行も含めてそのまま encodeURIComponent する
 * (サーバは QR の中身を末尾セグメントのデコード結果そのままで読む)。
 * w / h は既定値でも必ず載せる: QR モードのサーバ既定は正方形で、エディタの既定 600×400 と違うため。
 */
function buildQr(): string {
  const opts: string[] = ["qr"];
  const bg = $input("bg").value.toLowerCase();
  if (bg !== defaults.bg) opts.push("bg-" + bg.replace("#", ""));
  const fg = $input("fg").value.toLowerCase();
  if (fg !== defaults.fg) opts.push("fg-" + fg.replace("#", ""));
  opts.push("w-" + Number($input("w").value));
  opts.push("h-" + Number($input("h").value));
  const padding = Number($input("padding").value);
  if (padding !== defaults.padding) opts.push("padding-" + padding);
  const radius = Number($input("radius").value);
  if (radius !== defaults.radius) opts.push("radius-" + radius);
  const ecc = $select("qrEcc").value;
  if (ecc !== QR_DEFAULT_ECC) opts.push("ecc-" + ecc);
  const raw = $textarea("text").value;
  const segText = encodeURIComponent(raw.length ? raw : "sample") + ".svg";
  return "/" + [...opts.map(encodeURIComponent), segText].join("/");
}

export function build(): string {
  if (isQrMode()) return buildQr();
  const opts: string[] = [];
  const bg = $input("bg").value.toLowerCase();
  if (bg !== defaults.bg) opts.push("bg-" + bg.replace("#", ""));
  const fg = $input("fg").value.toLowerCase();
  if (fg !== defaults.fg) opts.push("fg-" + fg.replace("#", ""));
  const w = Number($input("w").value);
  if (w !== defaults.w) opts.push("w-" + w);
  const h = Number($input("h").value);
  if (h !== defaults.h) opts.push("h-" + h);
  if (!$input("sizeAuto").checked) opts.push("size-" + Number($input("size").value));
  const weight = $select("weight").value;
  if (weight !== defaults.weight) opts.push("weight-" + weight);
  const padding = Number($input("padding").value);
  if (padding !== defaults.padding) opts.push("padding-" + padding);
  const radius = Number($input("radius").value);
  if (radius !== defaults.radius) opts.push("radius-" + radius);
  const align = $select("align").value;
  if (align !== defaults.align) opts.push("align-" + align);
  const lh = Number($input("lh").value);
  if (lh !== defaults.lh) opts.push("lh-" + lh);
  const ls = Number($input("ls").value);
  if (ls !== defaults.ls) opts.push("ls-" + ls);
  const rotate = Number($input("rotate").value);
  if (rotate !== defaults.rotate) opts.push("rotate-" + rotate);

  if ($input("shadow").checked) {
    const sc = $input("shadowColor").value;
    if (sc) opts.push("shadow-" + sc.replace("#", ""));
    else opts.push("shadow-on");
    const sb = +$input("shadowBlur").value || 4;
    if (sb !== 4) opts.push("blur-" + sb);
  }
  if ($input("stroke").checked) {
    const stColor = $input("strokeColor").value;
    const sw = +$input("strokeWidth").value || 0;
    if (stColor && sw > 0) {
      opts.push("stroke-" + stColor.replace("#", ""));
      opts.push("stroke-w-" + sw);
    }
  }
  if ($input("grad").checked) {
    const gc = $input("gradColor").value;
    if (gc) opts.push("grad-" + gc.replace("#", ""));
    const ga = +$input("gradAngle").value || 135;
    if (ga !== 135) opts.push("angle-" + ga);
  }
  // 数式モード: 末尾近くに /math/ セグメントを挿入 (オプションと並列)
  const mathInp = document.getElementById("math") as HTMLInputElement | null;
  if (mathInp?.checked) opts.push("math");
  // 縦書きモード: 同様に /vertical/ セグメントを挿入
  const vertInp = document.getElementById("vertical") as HTMLInputElement | null;
  if (vertInp?.checked) opts.push("vertical");
  // 自動改行モード: /wrap/
  const wrapInp = document.getElementById("wrap") as HTMLInputElement | null;
  if (wrapInp?.checked) opts.push("wrap");
  // カウントダウン/アップ: /countdown/ or /countup/ + date-<基準日>
  const countInp = document.getElementById("count") as HTMLInputElement | null;
  if (countInp?.checked) {
    const mode = $select("countMode").value; // "countdown" | "countup"
    opts.push(mode === "countup" ? "countup" : "countdown");
    const dv = $input("countDate").value;
    if (dv) opts.push("date-" + dv);
  }

  const fontSel = $select("font").value;
  if (fontSel === "custom") {
    const custom = $input("fontCustom").value.trim().replace(/,/g, "");
    if (custom) opts.push("font-" + custom);
  } else if (fontSel !== defaults.font) {
    opts.push("font-" + fontSel);
  }

  const text = $textarea("text").value.replace(/\r?\n/g, "\\n");
  const safeText = text.length ? text : "sample";
  const segText = encodeURIComponent(safeText) + ".svg";
  return "/" + [...opts.map(encodeURIComponent), segText].join("/");
}
