import { describe, expect, it } from "vitest";
import {
  checkOgImage,
  fitIntoOg,
  normalizeOgPath,
  OG_HEIGHT,
  OG_IMAGE_PATH_RE,
  OG_MARGIN,
  OG_MAX_BYTES,
  OG_WIDTH,
  ogHash,
  ogImagePath,
  readPngSize,
} from "../src/ogimage";

/** シグネチャ + IHDR (幅・高さだけ埋めた最小の先頭部分) */
function pngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set([0x49, 0x48, 0x44, 0x52], 12); // "IHDR"
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

describe("normalizeOgPath", () => {
  it("ブラウザ側 (生の日本語) と Worker 側 (エンコード済み) で同じキーになる", () => {
    const fromBrowser = normalizeOgPath("/bg-111/B4ゼミ");
    const fromWorker = normalizeOgPath("/bg-111/B4%E3%82%BC%E3%83%9F");
    expect(fromBrowser).toBe("/bg-111/B4%E3%82%BC%E3%83%9F");
    expect(fromWorker).toBe(fromBrowser);
  });

  it("画像 URL (.svg) とエディタ URL、末尾の / を同一視する", () => {
    const base = normalizeOgPath("/bg-111/Hello");
    expect(normalizeOgPath("/bg-111/Hello.svg")).toBe(base);
    expect(normalizeOgPath("/bg-111/Hello.SVG")).toBe(base);
    expect(normalizeOgPath("/bg-111/Hello/")).toBe(base);
  });

  it("テキスト中のエンコード済み / は区切りに戻さない", () => {
    expect(normalizeOgPath("/a%2Fb")).toBe("/a%2Fb");
    expect(normalizeOgPath("/a%2Fb")).not.toBe(normalizeOgPath("/a/b"));
  });

  it("トップ (/) はキーにしない", () => {
    expect(normalizeOgPath("/")).toBeNull();
    expect(normalizeOgPath("")).toBeNull();
    expect(normalizeOgPath("/.svg")).toBeNull();
  });
});

describe("ogHash / ogImagePath", () => {
  it("32 桁の 16 進で、配信パスのルーティングに一致する", async () => {
    const hash = await ogHash("/bg-111/Hello");
    expect(hash).toMatch(/^[0-9a-f]{32}$/);
    expect(OG_IMAGE_PATH_RE.exec(ogImagePath(hash))?.[1]).toBe(hash);
    expect(await ogHash("/bg-111/Hello")).toBe(hash);
    expect(await ogHash("/bg-222/Hello")).not.toBe(hash);
  });
});

describe("readPngSize", () => {
  it("IHDR から幅と高さを読む", () => {
    expect(readPngSize(pngHeader(1200, 630))).toEqual({ width: 1200, height: 630 });
  });

  it("シグネチャが違えば null", () => {
    const bytes = pngHeader(1200, 630);
    bytes[1] = 0x00;
    expect(readPngSize(bytes)).toBeNull();
  });

  it("最初のチャンクが IHDR でなければ null", () => {
    const bytes = pngHeader(1200, 630);
    bytes.set([0x49, 0x44, 0x41, 0x54], 12); // "IDAT"
    expect(readPngSize(bytes)).toBeNull();
  });

  it("短すぎれば null", () => {
    expect(readPngSize(pngHeader(1200, 630).slice(0, 23))).toBeNull();
    expect(readPngSize(new Uint8Array())).toBeNull();
  });
});

describe("checkOgImage", () => {
  it("1200×630 の PNG だけを受け付ける", () => {
    expect(checkOgImage(pngHeader(OG_WIDTH, OG_HEIGHT))).toEqual({ ok: true });
    expect(checkOgImage(pngHeader(1200, 800))).toMatchObject({ ok: false, status: 400 });
    expect(checkOgImage(new TextEncoder().encode("<svg></svg>".padEnd(40)))).toMatchObject({
      ok: false,
      status: 400,
      message: "not a png",
    });
  });

  it("上限を超えたら 413", () => {
    const big = new Uint8Array(OG_MAX_BYTES + 1);
    big.set(pngHeader(OG_WIDTH, OG_HEIGHT), 0);
    expect(checkOgImage(big)).toMatchObject({ ok: false, status: 413 });
  });
});

describe("fitIntoOg", () => {
  const inner = { w: OG_WIDTH - OG_MARGIN * 2, h: OG_HEIGHT - OG_MARGIN * 2 };

  function expectInsideAndCentered(box: ReturnType<typeof fitIntoOg>): void {
    expect(box.x).toBeGreaterThanOrEqual(OG_MARGIN);
    expect(box.y).toBeGreaterThanOrEqual(OG_MARGIN);
    expect(box.x + box.width).toBeLessThanOrEqual(OG_WIDTH - OG_MARGIN);
    expect(box.y + box.height).toBeLessThanOrEqual(OG_HEIGHT - OG_MARGIN);
    expect(Math.abs(box.x * 2 + box.width - OG_WIDTH)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.y * 2 + box.height - OG_HEIGHT)).toBeLessThanOrEqual(1);
  }

  it("既定の 600×400 は高さいっぱいに拡大し、縦横比を保つ", () => {
    const box = fitIntoOg(600, 400);
    expect(box.height).toBe(inner.h);
    expect(box.width / box.height).toBeCloseTo(1.5, 2);
    expectInsideAndCentered(box);
  });

  it("正方形・縦長も切れずに収まる", () => {
    for (const [w, h] of [[400, 400], [300, 900]] as const) {
      const box = fitIntoOg(w, h);
      expect(box.height).toBe(inner.h);
      expect(box.width / box.height).toBeCloseTo(w / h, 2);
      expectInsideAndCentered(box);
    }
  });

  it("極端に横長なら幅いっぱい", () => {
    const box = fitIntoOg(3000, 300);
    expect(box.width).toBe(inner.w);
    expectInsideAndCentered(box);
  });
});
