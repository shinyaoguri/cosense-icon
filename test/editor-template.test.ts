import { describe, expect, it } from "vitest";
import template from "../src/editor/editor.template.html?raw";

// エディタの配色は :root のデザイントークンだけで決める。
// 直書きの色が散ると、テーマを差し替えるたびに取りこぼしが出る (#32)。
// このテストは直書きの色が :root の外へ戻ってくるのを防ぐ。

/** 16 進の色・rgb()・hsl() を拾う。`#fmGrad` のような ID 参照は拾わない */
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}(?![\w-])|\b(?:rgba?|hsla?)\(/g;

function findColorLiterals(source: string): string[] {
  return source.match(COLOR_LITERAL) ?? [];
}

function extractStyle(html: string): string {
  const start = html.indexOf("<style>");
  const end = html.indexOf("</style>");
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return html.slice(start + "<style>".length, end);
}

/** 先頭の `:root { ... }` ブロック (トークン定義) を取り除いた CSS */
function stripRootBlock(css: string): string {
  const m = /:root\s*\{[^}]*\}/.exec(css);
  expect(m, ":root ブロックが見つからない").not.toBeNull();
  return css.replace(m![0], "");
}

/** 見た目を指定する属性の値 (style / fill / stroke / stop-color) */
function presentationAttributes(html: string): string[] {
  const body = html.slice(html.indexOf("<body"));
  const re = /\s(?:style|fill|stroke|stop-color)="([^"]*)"/g;
  const values: string[] = [];
  for (const m of body.matchAll(re)) values.push(m[1]!);
  return values;
}

describe("editor template の配色", () => {
  it("CSS の色は :root のトークン定義にだけ書かれている", () => {
    const css = stripRootBlock(extractStyle(template));
    expect(findColorLiterals(css)).toEqual([]);
  });

  it("マークアップの style / fill / stroke に直書きの色が無い", () => {
    const offenders = presentationAttributes(template).filter(
      v => findColorLiterals(v).length > 0,
    );
    expect(offenders).toEqual([]);
  });

  it("検出器そのものが色を拾い、ID 参照は拾わない", () => {
    expect(findColorLiterals("color: #fff; fill: url(#fmGrad)")).toEqual(["#fff"]);
    expect(findColorLiterals("background: rgba(0, 0, 0, 0.5)")).toEqual(["rgba("]);
    expect(findColorLiterals("#gradAngleNeedle { }")).toEqual([]);
  });
});

// ---- スクリプトが参照する要素 ----
// `$("id")` は要素が無いと例外を投げ、エディタの初期化がそこで止まる。
// マークアップを組み替えたときに参照だけが残るのを防ぐ (#32 でヘッダーとコピー欄を作り替えた)。
import colorsSrc from "../src/editor/colors.ts?raw";
import emojiSrc from "../src/editor/emoji.ts?raw";
import fontPickerSrc from "../src/editor/fontPicker.ts?raw";
import mainSrc from "../src/editor/main.ts?raw";
import pathnameSrc from "../src/editor/pathname.ts?raw";
import presetsSrc from "../src/editor/presets.ts?raw";
import previewSrc from "../src/editor/preview.ts?raw";
import previewResizeSrc from "../src/editor/previewResize.ts?raw";
import registerSrc from "../src/editor/register.ts?raw";
import stateSrc from "../src/editor/state.ts?raw";

const SCRIPTS: Record<string, string> = {
  "colors.ts": colorsSrc,
  "emoji.ts": emojiSrc,
  "fontPicker.ts": fontPickerSrc,
  "main.ts": mainSrc,
  "pathname.ts": pathnameSrc,
  "presets.ts": presetsSrc,
  "preview.ts": previewSrc,
  "previewResize.ts": previewResizeSrc,
  "register.ts": registerSrc,
  "state.ts": stateSrc,
};

/** `$("x")` / `$input("x")` / `$textarea("x")` / `$select("x")` の ID を拾う */
const STRICT_REF = /\$(?:input|textarea|select)?\("([\w-]+)"\)/g;

function strictRefs(source: string): string[] {
  return [...source.matchAll(STRICT_REF)].map(m => m[1]!);
}

function templateIds(html: string): Set<string> {
  return new Set([...html.matchAll(/\bid="([\w-]+)"/g)].map(m => m[1]!));
}

describe("editor template の要素", () => {
  it("スクリプトが $() で参照する ID はすべてマークアップにある", () => {
    const ids = templateIds(template);
    const missing: string[] = [];
    for (const [file, src] of Object.entries(SCRIPTS)) {
      for (const id of strictRefs(src)) {
        if (!ids.has(id)) missing.push(`${file}: #${id}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("検出器は $ 系の呼び出しだけを拾う", () => {
    const src = `$("a"); $input("b"); $textarea("c"); $select("d"); document.getElementById("e");`;
    expect(strictRefs(src)).toEqual(["a", "b", "c", "d"]);
  });
});

// ---- フッターの利用規約リンク ----
// リンク先は GitHub 上の TERMS.md。ファイル名を変えたときにリンクだけ取り残されるのを防ぐ。
// TERMS.md が無いとこの import 自体が失敗してテストが落ちる。
import terms from "../TERMS.md?raw";

const TERMS_URL = "https://github.com/shinyaoguri/cosense-icon/blob/main/TERMS.md";

function footerOf(html: string): string {
  const start = html.indexOf("<footer>");
  const end = html.indexOf("</footer>");
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return html.slice(start, end);
}

describe("editor template のフッター", () => {
  it("利用規約のリンクが GitHub 上の TERMS.md を指している", () => {
    const m = /<a href="([^"]+)"[^>]*>利用規約<\/a>/.exec(footerOf(template));
    expect(m, "フッターに利用規約のリンクが無い").not.toBeNull();
    expect(m![1]).toBe(TERMS_URL);
  });

  it("リンク先の TERMS.md がリポジトリにあり、利用規約の本文である", () => {
    expect(terms.startsWith("# 利用規約")).toBe(true);
  });
});
