// 𝕏 へのシェア。
//
// 𝕏 の Web Intent (x.com/intent/post) は画像を添付できず、og:image の SVG もカードに出ない。
// そこでブラウザで PNG を作り、次のどれかで投稿に載せる:
//   - share-sheet: タッチ端末で Web Share API がファイルを渡せるなら共有シートから 𝕏 アプリへ
//   - clipboard:   PNG をクリップボードへ入れて Intent を開き、投稿欄で貼り付けてもらう
//   - download:    クリップボードに画像を書けないブラウザでは PNG を保存して Intent を開く
// 本文にはエディタ URL (.svg なし) を付ける。開けば同じ状態のエディタが復元される。

export type ShareRoute = "share-sheet" | "clipboard" | "download";

export interface ShareEnv {
  /** 主な入力がタッチ ((pointer: coarse)) */
  coarsePointer: boolean;
  /** navigator.canShare({ files: [png] }) が真 */
  canShareFiles: boolean;
  /** navigator.clipboard.write と ClipboardItem がある */
  canWriteClipboardImage: boolean;
}

/**
 * 経路を決める。共有シートはタッチ端末に限る — デスクトップの共有シートには
 * たいてい 𝕏 が出ず、クリップボード経由のほうが確実に投稿へ届くため
 */
export function chooseShareRoute(env: ShareEnv): ShareRoute {
  if (env.coarsePointer && env.canShareFiles) return "share-sheet";
  if (env.canWriteClipboardImage) return "clipboard";
  return "download";
}

/** 投稿画面を開く Intent URL。本文は空で、URL だけを付ける */
export function buildXIntentUrl(pageUrl: string): string {
  const u = new URL("https://x.com/intent/post");
  u.searchParams.set("url", pageUrl);
  return u.toString();
}

/**
 * 直近 1 件の PNG を持つキャッシュ。
 * 共有シートやポップアップはクリック直後 (transient activation) でないと拒否されるので、
 * 押される前に作り始めておき、押されたら同じ Promise / 出来上がった Blob を使う
 */
export class PngCache {
  private key: string | null = null;
  private pending: Promise<Blob> | null = null;
  private ready: Blob | null = null;

  /** key の PNG を返す。作りかけ・作り終えたものがあれば作り直さない。失敗したら次回作り直す */
  get(key: string, make: () => Promise<Blob>): Promise<Blob> {
    if (this.key === key && this.pending) return this.pending;
    this.key = key;
    this.ready = null;
    const p = make().then(
      blob => {
        if (this.pending === p) this.ready = blob;
        return blob;
      },
      (e: unknown) => {
        if (this.pending === p) {
          this.key = null;
          this.pending = null;
        }
        throw e;
      },
    );
    this.pending = p;
    return p;
  }

  /** key の PNG が出来上がっていれば同期的に返す */
  peek(key: string): Blob | null {
    return this.key === key ? this.ready : null;
  }
}

/** 貼り付けのショートカット表記 (案内文用) */
export function pasteShortcut(userAgent: string): string {
  return /Mac|iPhone|iPad|iPod/.test(userAgent) ? "⌘V" : "Ctrl+V";
}
