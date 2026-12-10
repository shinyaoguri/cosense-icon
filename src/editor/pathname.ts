import { $, $input, $select, $textarea } from "./dom";
import { parseEcc, QR_DEFAULT_ECC, QR_DEFAULT_SIZE, type QrEcc } from "../qroptions";
import { BUILTIN_FONTS, isGoogleFont } from "./fonts";

const KEY_ALIASES: Record<string, string> = {
  bg: "bg",
  background: "bg",
  "background-color": "bg",
  "背景": "bg",
  fg: "fg",
  color: "fg",
  text: "fg",
  foreground: "fg",
  "文字色": "fg",
  w: "w",
  width: "w",
  "幅": "w",
  h: "h",
  height: "h",
  "高さ": "h",
  size: "size",
  fontsize: "size",
  "font-size": "size",
  "文字サイズ": "size",
  font: "font",
  "font-family": "font",
  family: "font",
  weight: "weight",
  "font-weight": "weight",
  bold: "weight",
  padding: "padding",
  p: "padding",
  radius: "radius",
  r: "radius",
  rounded: "radius",
  "border-radius": "radius",
  lh: "lh",
  "line-height": "lh",
  lineheight: "lh",
  ls: "ls",
  "letter-spacing": "ls",
  spacing: "ls",
  align: "align",
  "text-align": "align",
  rotate: "rotate",
  rot: "rotate",
  shadow: "shadow",
  blur: "shadowBlur",
  "shadow-blur": "shadowBlur",
  stroke: "stroke",
  outline: "stroke",
  "stroke-w": "strokeWidth",
  "stroke-width": "strokeWidth",
  grad: "grad",
  "grad-to": "grad",
  to: "grad",
  angle: "gradAngle",
  "grad-angle": "gradAngle",
  date: "date",
  target: "date",
  "基準日": "date",
};

function applySingleOpt(k: string, v: string): void {
  switch (k) {
    case "bg":
    case "fg": {
      const hex = /^#?[0-9a-fA-F]{3,8}$/.test(v)
        ? v.startsWith("#") ? v : "#" + v
        : v;
      $input(k).value = hex;
      $input(k + "Hex").value = hex;
      return;
    }
    case "w":
    case "h":
    case "padding":
    case "radius":
    case "lh":
    case "ls": {
      const n = Number(v);
      if (!isFinite(n)) return;
      $input(k).value = String(n);
      const rng = document.getElementById(k + "Range") as HTMLInputElement | null;
      if (rng) rng.value = String(n);
      return;
    }
    case "size": {
      const n = Number(v);
      if (!isFinite(n)) return;
      $input("sizeAuto").checked = false;
      $input("size").disabled = false;
      $input("sizeRange").disabled = false;
      $input("size").value = String(n);
      $input("sizeRange").value = String(n);
      return;
    }
    case "weight":
      $select("weight").value = v;
      return;
    case "align":
      $select("align").value = v;
      return;
    case "rotate": {
      const n = ((Number(v) % 360) + 360) % 360;
      if (n === 0 || n === 90 || n === 180 || n === 270) {
        $input("rotate").value = String(n);
      }
      return;
    }
    case "shadow": {
      const lower = v.toLowerCase();
      const off = !lower || lower === "off" || lower === "none" || lower === "0";
      $input("shadow").checked = !off;
      const hex = /^#?[0-9a-fA-F]{3,8}$/.test(v)
        ? v.startsWith("#") ? v : "#" + v
        : "";
      if (hex) $input("shadowColor").value = hex;
      return;
    }
    case "shadowBlur": {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) $input("shadowBlur").value = String(n);
      return;
    }
    case "stroke": {
      const lower = v.toLowerCase();
      const off = !lower || lower === "off" || lower === "none" || lower === "0";
      $input("stroke").checked = !off;
      const hex = /^#?[0-9a-fA-F]{3,8}$/.test(v)
        ? v.startsWith("#") ? v : "#" + v
        : "";
      if (hex) $input("strokeColor").value = hex;
      return;
    }
    case "strokeWidth": {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) $input("strokeWidth").value = String(n);
      return;
    }
    case "grad": {
      const lower = v.toLowerCase();
      const off = !lower || lower === "off" || lower === "none" || lower === "0";
      $input("grad").checked = !off;
      const hex = /^#?[0-9a-fA-F]{3,8}$/.test(v)
        ? v.startsWith("#") ? v : "#" + v
        : "";
      if (hex) {
        $input("gradColor").value = hex;
        const ghx = document.getElementById("gradColorHex") as HTMLInputElement | null;
        if (ghx) ghx.value = hex;
      }
      return;
    }
    case "gradAngle": {
      const n = Number(v);
      if (Number.isFinite(n)) $input("gradAngle").value = String(n);
      return;
    }
    case "date": {
      // "YYYY-MM-DD" のみ受け付け、input[type=date] へ設定
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
        const inp = document.getElementById("countDate") as HTMLInputElement | null;
        if (inp) inp.value = v;
      }
      return;
    }
    case "font": {
      const low = v.toLowerCase();
      if ((BUILTIN_FONTS as readonly string[]).includes(low)) {
        $select("font").value = low;
        $("customFontWrap").classList.remove("show");
      } else if (isGoogleFont(v)) {
        $select("font").value = v;
        $("customFontWrap").classList.remove("show");
      } else {
        $select("font").value = "custom";
        $input("fontCustom").value = v;
        $("customFontWrap").classList.add("show");
      }
      if (window._updateFontPickerBtn) window._updateFontPickerBtn();
      return;
    }
  }
}

export function applyPathname(pathname: string): void {
  const trimmed = pathname.replace(/^\/+/, "");
  if (!trimmed) return;
  const segs = trimmed
    .split("/")
    .map(s => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    })
    .filter(s => s.length);
  if (segs.length === 0) return;

  const last = segs[segs.length - 1]!;
  const textRaw = last.replace(/\.svg$/i, "");
  // QR モードの中身は `\n` を改行に読み替えない (サーバも末尾セグメントをそのまま QR にする)
  const qr = segs.slice(0, -1).some(seg => seg.toLowerCase() === "qr");
  if (textRaw) {
    $textarea("text").value = qr ? textRaw : textRaw.replace(/\\n/g, "\n");
  }

  // /math/ または /tex/ セグメントの有無で数式モードを切替
  // /vertical/ /tate/ /v/ セグメントの有無で縦書きモードを切替
  // /wrap/ セグメントの有無で自動改行モードを切替
  let math = false;
  let vertical = false;
  let wrap = false;
  let countMode: "countdown" | "countup" | null = null;
  let ecc: QrEcc = QR_DEFAULT_ECC;
  let sawW = false;
  let sawH = false;
  segs.slice(0, -1).forEach(seg => {
    const segLower = seg.toLowerCase();
    if (segLower === "math" || segLower === "tex") {
      math = true;
      return;
    }
    if (segLower === "vertical" || segLower === "tate" || segLower === "v") {
      vertical = true;
      return;
    }
    if (segLower === "wrap") {
      wrap = true;
      return;
    }
    if (segLower === "countdown" || segLower === "countup") {
      countMode = segLower;
      return;
    }
    if (segLower === "random") return; // 既存処理は別 (random はサーバ判定だけで OK)
    if (segLower === "qr") return; // 上で判定済み
    seg.split(",").forEach(tok => {
      const m = tok.match(/^([^-=:]+)[-=:](.*)$/);
      if (!m) return;
      const k = m[1]!.toLowerCase();
      const val = m[2]!;
      if (k === "ecc") {
        ecc = parseEcc(val) ?? ecc;
        return;
      }
      const key = KEY_ALIASES[k];
      if (!key) return;
      if (key === "w") sawW = true;
      if (key === "h") sawH = true;
      applySingleOpt(key, val);
    });
  });
  const mathInp = document.getElementById("math") as HTMLInputElement | null;
  if (mathInp) mathInp.checked = math;
  const mathBtn = document.getElementById("mathBtn");
  if (mathBtn) mathBtn.setAttribute("aria-pressed", String(math));
  const vertInp = document.getElementById("vertical") as HTMLInputElement | null;
  if (vertInp) vertInp.checked = vertical;
  const vertBtn = document.getElementById("verticalBtn");
  if (vertBtn) vertBtn.setAttribute("aria-pressed", String(vertical));
  const wrapInp = document.getElementById("wrap") as HTMLInputElement | null;
  if (wrapInp) wrapInp.checked = wrap;
  const wrapBtn = document.getElementById("wrapBtn");
  if (wrapBtn) wrapBtn.setAttribute("aria-pressed", String(wrap));
  setQrMode(qr);
  $select("qrEcc").value = ecc;
  // サーバと同じく、QR でサイズ未指定なら正方形 (片方だけなら揃える)
  if (qr && !(sawW && sawH)) {
    const side = sawW
      ? $input("w").value
      : sawH
        ? $input("h").value
        : String(QR_DEFAULT_SIZE);
    applySingleOpt("w", side);
    applySingleOpt("h", side);
  }
  const countInp = document.getElementById("count") as HTMLInputElement | null;
  if (countInp) countInp.checked = countMode !== null;
  const countBtn = document.getElementById("countBtn");
  if (countBtn) countBtn.setAttribute("aria-pressed", String(countMode !== null));
  const countField = document.getElementById("countField");
  if (countField) countField.hidden = countMode === null;
  if (countMode) {
    const modeSel = document.getElementById("countMode") as HTMLSelectElement | null;
    if (modeSel) modeSel.value = countMode;
  }
}

/** QR モードの ON / OFF を、隠し checkbox・トグルボタン・設定欄・フォームの表示切替へまとめて反映する */
export function setQrMode(on: boolean): void {
  $input("qr").checked = on;
  $("qrBtn").setAttribute("aria-pressed", String(on));
  $("qrField").hidden = !on;
  $("form").classList.toggle("qr-mode", on);
}
