// 𝕏 へのシェア。
//
// 𝕏 の Web Intent (x.com/intent/post) は画像を添付できず、og:image の SVG もカードに出ない。
// そこでブラウザでカード用の PNG を作って Worker へ上げ (R2 に置かれる)、エディタ URL を付けて
// Intent を開く。𝕏 がその URL を取りに来ると、エディタ HTML の og:image が上げた PNG を指している。
// アップロードは register.ts の uploadOgImage。ここは DOM に依存しない部分だけを置く (テスト用)。

/** 投稿画面を開く Intent URL。本文は空で、URL だけを付ける */
export function buildXIntentUrl(pageUrl: string): string {
  const u = new URL("https://x.com/intent/post");
  u.searchParams.set("url", pageUrl);
  return u.toString();
}
