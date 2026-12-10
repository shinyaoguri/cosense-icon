import { describe, expect, it } from "vitest";
import {
  buildXIntentUrl,
  chooseShareRoute,
  pasteShortcut,
  PngCache,
} from "../src/editor/xshare";

describe("buildXIntentUrl", () => {
  it("投稿画面の Intent に url だけを付ける", () => {
    const u = new URL(buildXIntentUrl("https://icon.soui.dev/Hello"));
    expect(u.origin + u.pathname).toBe("https://x.com/intent/post");
    expect([...u.searchParams.keys()]).toEqual(["url"]);
    expect(u.searchParams.get("url")).toBe("https://icon.soui.dev/Hello");
  });

  it("日本語・区切り文字・& を含むエディタ URL も崩さずに渡す", () => {
    const page = "https://icon.soui.dev/bg:red,fg:white/size:72/B4ゼミ&研究?x=1#y";
    const intent = buildXIntentUrl(page);
    // 生の & / ? / # が残ると Intent 側でパラメータが切れる
    expect(intent.slice(intent.indexOf("?") + 1)).not.toMatch(/[&#]/);
    expect(new URL(intent).searchParams.get("url")).toBe(page);
  });
});

describe("chooseShareRoute", () => {
  const base = { coarsePointer: false, canShareFiles: false, canWriteClipboardImage: false };

  it("タッチ端末でファイルを共有できるなら共有シート", () => {
    expect(
      chooseShareRoute({ ...base, coarsePointer: true, canShareFiles: true, canWriteClipboardImage: true }),
    ).toBe("share-sheet");
  });

  it("デスクトップは共有シートが使えてもクリップボード経由", () => {
    expect(
      chooseShareRoute({ ...base, canShareFiles: true, canWriteClipboardImage: true }),
    ).toBe("clipboard");
  });

  it("タッチ端末でもファイルを共有できなければクリップボード経由", () => {
    expect(
      chooseShareRoute({ ...base, coarsePointer: true, canWriteClipboardImage: true }),
    ).toBe("clipboard");
  });

  it("どちらも使えなければ保存してから開く", () => {
    expect(chooseShareRoute(base)).toBe("download");
  });
});

describe("PngCache", () => {
  const png = (label: string) => new Blob([label], { type: "image/png" });

  it("同じキーなら作りかけの Promise を使い回し、作り直さない", async () => {
    const cache = new PngCache();
    let calls = 0;
    const make = async () => {
      calls++;
      return png("a");
    };
    const p1 = cache.get("/a.svg", make);
    const p2 = cache.get("/a.svg", make);
    expect(p2).toBe(p1);
    await p1;
    await cache.get("/a.svg", make);
    expect(calls).toBe(1);
  });

  it("出来上がるまで peek は null、出来上がったら同期的に返す", async () => {
    const cache = new PngCache();
    const blob = png("a");
    const p = cache.get("/a.svg", async () => blob);
    expect(cache.peek("/a.svg")).toBeNull();
    await p;
    expect(cache.peek("/a.svg")).toBe(blob);
    expect(cache.peek("/b.svg")).toBeNull();
  });

  it("キーが変わったら作り直し、前のキーの結果は返さない", async () => {
    const cache = new PngCache();
    await cache.get("/a.svg", async () => png("a"));
    const b = png("b");
    await cache.get("/b.svg", async () => b);
    expect(cache.peek("/a.svg")).toBeNull();
    expect(cache.peek("/b.svg")).toBe(b);
  });

  it("古いキーの生成が後から終わっても新しいキーの結果を上書きしない", async () => {
    const cache = new PngCache();
    let resolveA!: (b: Blob) => void;
    const slowA = cache.get("/a.svg", () => new Promise<Blob>(r => (resolveA = r)));
    const b = png("b");
    await cache.get("/b.svg", async () => b);
    resolveA(png("a"));
    await slowA;
    expect(cache.peek("/b.svg")).toBe(b);
    expect(cache.peek("/a.svg")).toBeNull();
  });

  it("失敗したら次の呼び出しで作り直す", async () => {
    const cache = new PngCache();
    await expect(cache.get("/a.svg", async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    const blob = png("a");
    await expect(cache.get("/a.svg", async () => blob)).resolves.toBe(blob);
  });
});

describe("pasteShortcut", () => {
  it("Apple 端末は ⌘V、それ以外は Ctrl+V", () => {
    expect(pasteShortcut("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe("⌘V");
    expect(pasteShortcut("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("Ctrl+V");
  });
});
