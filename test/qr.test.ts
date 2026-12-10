import { describe, it, expect } from "vitest";
import jsQR from "jsqr";
import { parsePath } from "../src/parser";
import {
  encodeQr,
  renderQrErrorSvg,
  renderQrMatrixSvg,
  renderQrSvg,
  type QrMatrix,
} from "../src/qr";
import { parseEcc, QR_QUIET_ZONE } from "../src/qroptions";

// 行列をクワイエットゾーン付きの RGBA ピクセルにして jsQR で読む。
// 生成した QR が実際に読めて、中身が元の文字列と一致することを確かめるため。
function decodeMatrix(matrix: QrMatrix, scale = 4): string | null {
  const n = matrix.length + QR_QUIET_ZONE * 2;
  const px = n * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255);
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const ox = (x + QR_QUIET_ZONE) * scale + dx;
          const oy = (y + QR_QUIET_ZONE) * scale + dy;
          const i = (oy * px + ox) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }),
  );
  return jsQR(data, px, px)?.data ?? null;
}

// renderQrMatrixSvg の path (行ごとの run: `M{x} {y}h{len}v1h-{len}z`) を行列へ戻す
function matrixFromSvg(svg: string, size: number): QrMatrix {
  const d = svg.match(/ d="([^"]*)"/)![1]!;
  const out: QrMatrix = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );
  for (const m of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    const [x, y, len] = [Number(m[1]), Number(m[2]), Number(m[3])];
    for (let i = 0; i < len; i++) out[y]![x + i] = true;
  }
  return out;
}

const OPTS = {
  width: 400,
  height: 400,
  padding: 24,
  radius: 0,
  bg: "#ffffff",
  fg: "#000000",
};

describe("encodeQr", () => {
  it.each([
    ["URL", "https://scrapbox.io/project/ページ?q=1#frag"],
    ["日本語", "こんにちは、世界"],
    ["改行入り", "1行目\n2行目"],
    ["絵文字", "🎉 party"],
  ])("%s を読み戻すと元の文字列になる", (_label, text) => {
    const matrix = encodeQr(text, "M")!;
    expect(decodeMatrix(matrix)).toBe(text);
  });

  it("誤り訂正レベルが高いほど同じ中身でも行列が大きくなる", () => {
    const text = "https://example.com/some/long/path/for/testing";
    const l = encodeQr(text, "L")!.length;
    const h = encodeQr(text, "H")!.length;
    expect(h).toBeGreaterThan(l);
    expect(decodeMatrix(encodeQr(text, "H")!)).toBe(text);
  });

  it("容量 (バージョン 40) を超えると null", () => {
    expect(encodeQr("a".repeat(3000), "L")).toBeNull();
    // 境界: L のバイトモード上限 2953 バイトは収まる
    expect(encodeQr("a".repeat(2953), "L")).not.toBeNull();
  });

  it("UTF-8 にできない孤立サロゲートは null (例外にしない)", () => {
    expect(encodeQr("\uD800", "M")).toBeNull();
  });
});

describe("renderQrMatrixSvg", () => {
  it("path が行列と一致する", () => {
    const matrix = encodeQr("https://example.com", "M")!;
    const svg = renderQrMatrixSvg(matrix, OPTS);
    expect(matrixFromSvg(svg, matrix.length)).toEqual(matrix);
  });

  it("クワイエットゾーン込みで min(w, h) - 2*padding の正方形に収め、中央に置く", () => {
    const matrix = encodeQr("x", "M")!; // バージョン 1 = 21 モジュール
    expect(matrix.length).toBe(21);
    const svg = renderQrMatrixSvg(matrix, {
      ...OPTS,
      width: 600,
      height: 400,
      padding: 0,
    });
    // 一辺 400 を (21 + 8) モジュールで割る
    const module = 400 / (21 + QR_QUIET_ZONE * 2);
    const codeSide = module * 21;
    const m = svg.match(/translate\(([\d.]+) ([\d.]+)\) scale\(([\d.]+)\)/)!;
    expect(Number(m[3])).toBeCloseTo(module, 2);
    expect(Number(m[1])).toBeCloseTo((600 - codeSide) / 2, 2);
    expect(Number(m[2])).toBeCloseTo((400 - codeSide) / 2, 2);
  });

  it("色と角丸を反映し、色の値はエスケープする", () => {
    const matrix = encodeQr("x", "M")!;
    const svg = renderQrMatrixSvg(matrix, {
      ...OPTS,
      radius: 16,
      bg: "#fef3c7",
      fg: 'red"/><script>',
    });
    expect(svg).toContain('rx="16"');
    expect(svg).toContain('fill="#fef3c7"');
    expect(svg).not.toContain("<script>");
  });

  it("padding が一辺の半分以上でも壊れない", () => {
    const svg = renderQrSvg("x", "M", { ...OPTS, padding: 1000 })!;
    expect(svg).toMatch(/scale\([\d.]+\)/);
    expect(svg).not.toContain("NaN");
  });
});

describe("renderQrErrorSvg", () => {
  it("メッセージをエスケープして載せる", () => {
    const svg = renderQrErrorSvg(OPTS, "<長すぎ>");
    expect(svg).toContain("&lt;長すぎ&gt;");
  });
});

describe("parseEcc", () => {
  it("大文字小文字と別名を受け付け、不明な値は null", () => {
    expect(parseEcc("h")).toBe("H");
    expect(parseEcc("Quartile")).toBe("Q");
    expect(parseEcc("x")).toBeNull();
  });
});

describe("parsePath (QR モード)", () => {
  it("/qr/ で QR モード。既定は誤り訂正 M・400×400", () => {
    const r = parsePath("/qr/hello.svg")!;
    expect(r.qr).toBe(true);
    expect(r.qrEcc).toBe("M");
    expect(r.options.width).toBe(400);
    expect(r.options.height).toBe(400);
  });

  it("QR でなければ従来どおり (600×400)", () => {
    const r = parsePath("/hello.svg")!;
    expect(r.qr).toBe(false);
    expect(r.options.width).toBe(600);
    expect(r.options.height).toBe(400);
  });

  it("幅か高さの片方だけ指定したら正方形に揃える", () => {
    expect(parsePath("/qr/w-200/x.svg")!.options.height).toBe(200);
    expect(parsePath("/qr/h-300/x.svg")!.options.width).toBe(300);
    const both = parsePath("/qr/w-500/h-300/x.svg")!.options;
    expect([both.width, both.height]).toEqual([500, 300]);
  });

  it("ecc を読み、不明な値は既定のまま", () => {
    expect(parsePath("/qr/ecc-H/x.svg")!.qrEcc).toBe("H");
    expect(parsePath("/qr/ecc:low/x.svg")!.qrEcc).toBe("L");
    expect(parsePath("/qr/ecc-zz/x.svg")!.qrEcc).toBe("M");
  });

  it("%2F でエンコードした URL を 1 セグメントの中身として読む", () => {
    const url = "https://example.com/a/b?q=1#x";
    const r = parsePath("/qr/" + encodeURIComponent(url) + ".svg")!;
    expect(r.rawText).toBe(url);
  });

  it("中身の \\n は改行に読み替えない (rawText)", () => {
    const r = parsePath("/qr/" + encodeURIComponent("C:\\new") + ".svg")!;
    expect(r.rawText).toBe("C:\\new");
  });

  it("末尾が .svg の中身も 1 回だけ外す", () => {
    const r = parsePath("/qr/" + encodeURIComponent("https://x.dev/a.svg") + ".svg")!;
    expect(r.rawText).toBe("https://x.dev/a.svg");
  });
});
