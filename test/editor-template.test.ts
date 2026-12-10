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
