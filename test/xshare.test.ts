import { describe, expect, it } from "vitest";
import { buildXIntentUrl } from "../src/editor/xshare";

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
