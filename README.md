# cosense-icon

Cosense 用のページアイコンを URL のパスから動的に生成する Cloudflare Worker。

本番URL: https://icon.soui.dev/ (ビジュアルエディタ)

## 使い方

末尾セグメントがテキスト (`.svg` 拡張子は任意)、それ以前のセグメントがオプション。

```
https://icon.soui.dev/B4ゼミ.svg
https://icon.soui.dev/bg-1e293b/fg-fff/B4ゼミ.svg
https://icon.soui.dev/bg:red,fg:white/size:72/Hello.svg
https://icon.soui.dev/bg-111/fg-fae/radius-24/B4\nゼミ.svg
```

- オプションは `/` でも `,` でも区切れる
- key-value の区切りは `-` / `=` / `:` のどれでもOK
- 未知のキーは無視される
- テキスト中の `\n` (バックスラッシュ + n) は改行
- `.svg` を外すと、その状態をフォームに復元したエディタが開く (URL = ステート)

トップページ (`/`) は色・サイズ・フォント等を編集してコントラスト比をリアルタイム確認しながら URL を組み立てるビジュアルエディタ。プレビューは PowerPoint/Keynote 風のハンドル UI で幅・高さ・余白・角丸を直接操作でき、ランダム配色は WCAG AA (4.5:1) を満たす配色を自動生成する。

## サポートキー

| キー | エイリアス | デフォルト | 説明 |
| --- | --- | --- | --- |
| `bg` | `background`, `背景` | `#ffffff` | 背景色 |
| `fg` | `color`, `text`, `文字色` | `#000000` | 文字色 |
| `w` | `width`, `幅` | `600` | 幅 (px) |
| `h` | `height`, `高さ` | `400` | 高さ (px) |
| `size` | `font-size`, `文字サイズ` | 自動 | フォントサイズ (未指定なら viewport にフィット) |
| `weight` | `font-weight`, `bold` | `700` | フォントの太さ |
| `font` | `font-family`, `family` | `sans` | フォントファミリー |
| `padding` | `p` | `24` | 余白 |
| `radius` | `r`, `rounded`, `border-radius` | `0` | 角丸半径 |
| `lh` | `line-height` | `1.2` | 行高倍率 |
| `ls` | `letter-spacing` | `0` | 字間 |
| `align` | `text-align` | `center` | `left` / `center` / `right` / `justify` |
| `rotate` | `rot` | `0` | 90° 単位の回転 (`0` / `90` / `180` / `270`) |
| `shadow` | `shadow-color` | (off) | 影色を指定すると有効化 (例: `shadow-000`) |
| `blur` | `shadow-blur` | `4` | 影のぼかし半径 |
| `stroke` | `outline` | (off) | 縁取り色 |
| `stroke-w` | `stroke-width` | `0` | 縁取り幅 (px) |
| `grad` | `grad-to`, `to` | (off) | グラデーション終点色 (`bg` を始点に) |
| `angle` | `grad-angle` | `135` | グラデーションの角度 (deg) |
| `tz` | `timezone`, `タイムゾーン` | 自動判定 | 動的キーワードの基準TZ |
| `date` | `target`, `基準日` | (なし) | `countdown` / `countup` の基準日 (`YYYY-MM-DD`) |
| `ecc` | | `M` | QR コードの誤り訂正レベル (`L` / `M` / `Q` / `H`)。`/qr/` のときだけ効く |

色は `#` 付き/なしの 3/4/6/8 桁 hex、CSS 色名、`rgb()` / `hsl()` に対応。

### フォントショートカット

`font` には以下のキーワードでフォントスタックを展開できる。任意のフォント名も指定可能 (ただしカンマは使えない)。

| キー | 内容 |
| --- | --- |
| `sans` / `gothic` | ゴシック系 (Hiragino Sans, Noto Sans JP 等) |
| `serif` / `mincho` | 明朝系 (Hiragino Mincho ProN, Noto Serif JP 等) |
| `rounded` | 丸ゴシック系 (Hiragino Maru Gothic ProN 等) |
| `mono` | 等幅 (ui-monospace, SFMono-Regular 等) |

## ランダム配色

パスに `/random/` セグメントを含めると、**テキストから決定的に生成したランダム配色** (WCAG AA 4.5:1 準拠) で bg/fg が埋まる。

```
/random/hoge.svg
/random/radius-24/size-72/hoge.svg   # 他オプションと併用可
/bg-red/random/hoge.svg              # 明示指定した bg/fg は尊重される
```

- 同じテキストなら常に同じ色になる (ハッシュベース)。同じ URL を再訪すれば必ず同じ色に戻る
- 位置は任意 (先頭でも途中でも可)、大文字小文字を区別しない
- 明示された `bg` / `fg` はランダムで上書きされない

## 動的キーワード (常に最新)

以下のパスは**アクセス時点**の情報に書き換わる。キャッシュされない (`no-store`)。

| パス | ビジュアル |
| --- | --- |
| `/today.svg` (`/今日.svg`) | `MM/DD` を大きく、下に小さく `(曜日)` |
| `/week.svg` (`/今週.svg`) | 月曜〜日曜の7セル表、今日のセルを反転塗り |
| `/month.svg` (`/今月.svg`) | 6週×7日のカレンダーグリッド、今日ハイライト、隣接月は薄色 |
| `/year.svg` (`/今年.svg`) | 53週×7日のヒートマップ。経過日は濃色、本日は縁取り、未来は薄色 |

通常のオプションと組み合わせられる: `/bg-1e40af/fg-fff/radius-24/today.svg`

週は ISO 8601 準拠 (月曜始まり)。

## カウントダウン / カウントアップ

パスに `/countdown/` または `/countup/` セグメントを含めると、`date` オプションで指定した
**基準日までの残り日数 / 経過日数**を、テキスト中のプレースホルダ `{d}` に埋め込む。
`today` 等と同じくアクセス時点で計算され、キャッシュされない (`no-store`)。

```
/countdown/date-2026-12-31/締切まであと{d}日.svg   # 「締切まであと165日」
/countup/date-2026-04-01/プロジェクト{d}日目.svg    # 「プロジェクト109日目」
/countdown/date-2025-12-25/{d}.svg                  # 数字だけ
/bg-1e40af/fg-fff/radius-24/countdown/date-2026-12-31/あと{d}日.svg   # 装飾と併用
```

- **数え方**: 当日 = `0`。countdown は基準日を過ぎても `0` で下げ止め、countup は基準日前は `0`。
  - countdown = `max(0, 基準日 − 今日)` / countup = `max(0, 今日 − 基準日)`
- **プレースホルダ**: `{d}` を主とし、`{}` / `{n}` / `{days}` も同じく日数へ置換 (複数出現も全て)。
  1 つも書かなければ末尾にスペース区切りで数値を付加する。
- **既存機能と併用可**: 置換後は通常テキストとして描画されるので、`bg`/`fg`/`size`/`font`/`radius`/
  `/vertical/` (縦書き) / `/wrap/` (自動改行) などがそのまま効く。
- **基準日**: `date-YYYY-MM-DD` (絶対日付のみ)。エイリアス `target` / `基準日`。未指定・不正時は日数 `0`。
- タイムゾーンは動的キーワードと同じ優先度 (`tz` 明示 > 自動判定 > `Asia/Tokyo`) で「今日」を決める。
- **Google Fonts も使える** (グリフパック方式。後述)。未登録の場合は `<text>` フォールバックに
  「エディタで再生成」チップが付き、クリックで登録フローが起動する。
- 数式モード (`/math/`) との併用は非対応 (右下に「数式未対応」チップが付く)。

エディタ (`/`) では 📅 ボタンでカウント種別 (ダウン / アップ) と基準日を選べる。`.svg` を外した
URL からフォームを復元でき (URL = ステート)、プレビューにも即反映される。

Google Fonts を選んだ場合、**プレビューはその場でブラウザが組む** (日数を埋め、配信時と同じ
グリフパック経由で描く)。R2 への登録はコピー / ダウンロードのボタンを押したときだけなので、
登録前から実際のフォントで確認できる。ここで組んだパックはキャッシュされ、ボタンを押したときに
再利用される。

### タイムゾーン

優先度は **明示指定 > 自動判定 > `Asia/Tokyo` デフォルト**。

- **明示指定**: `/tz-<tz>/today.svg`。`/` は `%2F` でエンコード (例: `/tz-Asia%2FTokyo/today.svg`)、またはショートカットを使う
- **自動判定**: Cloudflare がアクセス元IPから推定したタイムゾーン (`request.cf.timezone`)
- **デフォルト**: `Asia/Tokyo`

ショートカット: `jst` / `utc` / `et`(`est`/`edt`) / `pt`(`pst`/`pdt`) / `ct` / `mt` / `cet` / `gmt` / `bst` / `ist` / `kst`

例: `/tz-et/today.svg`, `/tz-utc/month.svg`

## QR コード

パスに `/qr/` を含めると、末尾セグメントの文字列や URL を **QR コード**にして返す。

```
/qr/hello.svg
/qr/https%3A%2F%2Fscrapbox.io%2Fmyproject.svg
/qr/fg-1e293b/bg-fef3c7/radius-24/ecc-H/https%3A%2F%2Fexample.com%2F%3Fq%3D1.svg
```

- **中身はエンコードして書く**: 末尾セグメントがそのまま QR の中身になるので、`/` `?` `#` `%` は
  `encodeURIComponent` でエンコードする (`%2F` 等)。エディタで組めば自動でエンコードされる。
  ほかのモードと違い、`\n` は改行に読み替えない (URL を壊さないため)
- **効くオプション**: `bg` (背景) / `fg` (モジュールの色) / `w` / `h` / `padding` / `radius` / `random`。
  書体・回転・影・縁取り・グラデーションなどは無視する
- **誤り訂正 `ecc`**: `L` (7%) / `M` (15%、既定) / `Q` (25%) / `H` (30%)。上げるほど汚れや欠けに強くなり、
  模様は細かくなる
- **サイズ**: 未指定なら 400×400 の正方形。片方だけ指定したらもう片方も揃える。`w` と `h` が違うときは
  短辺に収めて中央に置く
- **余白**: 規格が求める 4 モジュール分の余白 (クワイエットゾーン) を `padding` とは別に常に確保する
- **容量**: 中身は UTF-8 で最大 2953 バイト (`ecc-L` のとき。上げるほど減る)。超えると
  「文字列が長すぎます」の画像を返す
- 読み取りやすさは **暗い `fg` × 明るい `bg`** が最も確実 (白黒反転の QR を読めないリーダーもある)
- `/qr/` は動的キーワードや countdown より優先される (`/qr/today.svg` は「today」という文字列の QR)

入力だけで見た目が決まるので、Worker がその場で SVG を組み、通常の SVG と同じく immutable で
キャッシュする (R2 への登録は要らない)。QR の行列は [uqr](https://github.com/unjs/uqr) で作り、
SVG は行ごとの連続区間を 1 本の path にまとめて組む ([src/qr.ts](src/qr.ts))。

エディタ (`/`) ではテキスト欄の QR ボタンで切り替え、誤り訂正レベルを選べる。QR に効かない設定欄は隠れる。

## Google Fonts 対応

`font` にエディタの Google Fonts リストから選んだファミリ名を指定すると、**エディタでブラウザ側 Path 化した SVG** が R2 に登録され、URL 経由でどこからでも同じ見た目で配信される。

- エディタで対象フォントを選び「コピー」を押す → Turnstile 認証 → R2 登録 → クリップボードに URL
- 以降、同じ URL は R2 から配信される (Cache API でエッジキャッシュも作る)
- R2 miss 時は `<text>` フォールバックで描画し、右下に**「エディタで再生成」のチップマーカー**を付与 (短 TTL)。クリックでエディタが開いて自動で登録フローが起動する (`/?regen=base64(pathname)` 形式)
- 対応ファミリは [src/editor/fonts.ts](src/editor/fonts.ts) の `GOOGLE_FONTS` 定数で管理

### 内容が毎回変わるアイコン: グリフパック方式

`countdown` / `countup` と動的キーワード (`today` / `week` / `month` / `year`) は内容がアクセスの
たびに変わるので、「1 URL = 完成 SVG 1 枚」を R2 に置く上記の仕組みには乗らない。
そこで**キャッシュの単位をグリフまで下げる**。文字列は毎日変わっても、**文字集合は変わらない**。

- エディタが登録するのは SVG ではなく、`(ファミリ, ウェイト, 文字集合)` に対する
  **グリフパック** (各グリフの path・advance・カーニング・縦書き置換を持つ小さな JSON)。
  R2 キーは `pk1/<hash>.json` で、完成 SVG の `v1/<hash>.svg` とは名前空間が分かれている
- 文字集合は countdown なら「テキストからプレースホルダを除いた文字 + 数字と空白」、
  動的キーワードなら 4 種が描きうる文字の和集合 ([src/charset.ts](src/charset.ts))
- Worker は日数や日付を計算してから、そのパックでその場で組む。日数の桁数が変わっても
  実グリフの advance で自動フィットするので、閲覧側にフォントが無くても崩れない
- パックはキーごとに不変なので Cache API に載る。R2 GET は初回だけ
- 色・サイズ・余白を変えてもパックは変わらないため、登録し直しは不要

パックが未登録なら従来どおり `<text>` フォールバック + 「エディタで再生成」チップになる。

### 𝕏 シェアのカード画像

𝕏 はカードに `og:image` の SVG を出さない。PNG を Worker で描くと 1 枚あたり数十 ms の CPU とフォント取得が要るので、**PNG はエディタ (ブラウザ) で作り、Worker は R2 へ置いて返すだけ**にしている。

- 𝕏 ボタンを押すと、エディタが 1200×630 のカード画像 (アイコン全体を余白付きで中央に置き、周りを `#efefef` で埋めたもの) を作り、Turnstile を通して `POST /api/og` で上げる。その後 `x.com/intent/post?url=<エディタ URL>` を開く
- Worker は「1200×630 の PNG か」と 5MB の上限だけを確かめ、R2 の `og1/<hash>.png` に置く。キーはエディタ URL のパス (`.svg` と末尾の `/` を落とした WHATWG の正規形) のハッシュ ([src/ogimage.ts](src/ogimage.ts))
- エディタ HTML は R2 を `head` し、カード画像があれば `og:image` / `twitter:image` を `/og/<hash>.png` に、無ければ従来どおりその状態の SVG にする
- 中身がパスと一致するかはサーバーで検証できない (SVG の登録と同じく Turnstile で機械的な投入を止める)。同じパスへ上げ直すと上書きされる
- 𝕏 はカードを URL ごとにキャッシュするので、ボタンを使う前にその URL が一度 𝕏 に貼られていると、しばらく画像の無いカードが出ることがある

`src/pathrender.ts` の組版コードは `src/fonttypes.ts` の `OpenTypeFont` インターフェース
だけに依存しており、ブラウザの opentype.js と [createPackFont](src/glyphpack.ts) を
区別しない。だから同じ組版がブラウザと Worker の両方で動く。

登録されたパックは外から届くので、[validatePack](src/glyphpack.ts) が形と path データを
検証する (path は絶対座標の `M` / `L` / `Q` / `C` / `Z` と数値のみ許可)。これが SVG 側の
`sanitizeSvg` に相当する防御。

フォントは [Google Fonts](https://fonts.google.com/) から CSS2 API 経由で取得し、ブラウザ上で [opentype.js](https://github.com/opentypejs/opentype.js) と [wawoff2](https://github.com/fontello/wawoff2) を使って Path に変換する。ライセンスは配信元の OFL / Apache 2.0。

## ビジュアルエディタの機能

`/` または `.svg` 拡張子なしの任意のパスでアクセスするとエディタ HTML が返る。主な機能:

- **URL ↔ ステートの双方向同期**: 編集中はブラウザ URL が `history.replaceState` で更新され、URL を共有すれば誰でも同じ状態を再現できる
- **Keynote 風塗りインスペクタ**: 単色 / グラデーションをセグメントコントロールで切替。グラデは「開始 / 終了」を縦並び + ジョイスティック式の角度ダイヤルで直感操作 (Shift で 1° 刻み、デフォルトは 15° スナップ、矢印キー対応)
- **プレビュー直接操作**: PowerPoint 風の 8 ハンドル + 余白ハンドル + 角丸ハンドルで幅・高さ・余白・角丸をドラッグ。回転状態にも追従
- **影・縁取り**: SVG `feDropShadow` + `paint-order: stroke fill` でリッチな表現
- **シェアドロップダウン**: ヘッダーから URL / Cosense 記法 / Markdown のコピー、SVG / PNG / PNG @2x / PNG @3x のダウンロードを 1 つのメニューに統合
- **𝕏 シェア**: コピーバー右端の 𝕏 ボタンで、エディタ URL を付けた投稿画面を開く。カードには画像が出る (下の「𝕏 シェアのカード画像」)
- **お気に入り (右ペイン)**: 現在の状態を `localStorage` に保存して再利用。サムネ + ラベル + 削除ボタン付きで、ペインの開閉状態も保存される
- **絵文字ピッカー**: ~1000 絵文字をカテゴリタブ + キーワード検索付きでテキスト中に挿入
- **Undo / Redo**: デバウンス付きスナップショットで `⌘Z` / `⌘⇧Z`
- **キーボードショートカット**: `R` 配色ランダム / `F` フォントランダム / `[` `]` 回転 / `⌘±` 字サイズ / `?` ヘルプ
- **ランダム配色 / フォント**: WCAG AA を満たすペアの自動生成 + ダイス UI
- **トースト通知**: 画面上部中央。Google Fonts 登録の各段階 (フォント取得 → Path 化 → Turnstile → R2 登録) を逐次表示
- **localStorage 保存**: 最後の編集状態と開閉ペイン状態を `cosense-icon:lastPath` / `cosense-icon:favorites` / `cosense-icon:favPaneOpen` に保持
- **OGP メタ動的化**: アクセスされた URL に対応する SVG を `og:image` として埋め込む (Cosense / Discord 等の SNS 用)
- **検索エンジン向け**: 索引するのはトップ (`/`) だけ。状態付きのエディタ URL には `X-Robots-Tag: noindex` を付け、`/robots.txt` で `/api/` のクロールを止める ([src/seo.ts](src/seo.ts))
- **PWA**: `/manifest.webmanifest` + `/sw.js` を Worker が配信、ホーム画面追加とオフラインキャッシュに対応 (詳細は後述)

エディタのテンプレートは [src/editor/editor.template.html](src/editor/editor.template.html)、ロジックは [src/editor/](src/editor/) 配下の TypeScript モジュール群。`scripts/build-editor.mjs` が `main.ts` を esbuild で IIFE バンドルし、`<!-- BUNDLE -->` プレースホルダに差し込んで `src/editor.html` を生成する。`src/editor.html` は Worker 起動時に文字列としてインポートされる。

## キャッシュ戦略

- 通常の SVG: `cache-control: public, max-age=31536000, immutable`。さらに Cloudflare の Cache API でエッジキャッシュに書き込み、2 回目以降のリクエストは Worker 実行を経由せず返る
- R2 登録済みの Google Fonts SVG: 同じく immutable + Cache API
- R2 未登録時のフォールバック: `public, max-age=15, stale-while-revalidate=45`。Cache API には書き込まない (再登録後すぐ切り替わるように)
- 動的キーワード: `cache-control: no-store`, `cdn-cache-control: no-store` でブラウザ・CDN・Cache API すべてを回避
- エディタ HTML: `public, max-age=300`
- 𝕏 シェアのカード画像 (`/og/<hash>.png`): `public, max-age=86400` + Cache API。上げ直したときは Cache API の同キーを消す
- マニフェスト: `public, max-age=3600`
- Service Worker (`/sw.js`): `no-cache, max-age=0, must-revalidate`

### Google Fonts 登録の伝播ウインドウ

未登録 URL を Cosense 等で先に共有 → その後エディタで登録した場合、登録版に切り替わるまでのおおよその所要時間:

| 視聴環境 | 切り替えタイミング |
| --- | --- |
| エディタ本人 (登録直後) | 即時 (`?_=timestamp` でキャッシュバスト) |
| 一般ブラウザ (Cosense / Slack 等の埋め込み) | 最大 60 秒 (`max-age=15` + `SWR=45`) |
| エディタを PWA 化したクライアント | 即時 (アイコン SVG は SW で network-first) |
| Discord 等の独自画像プロキシ | 不定 (相手側の TTL に依存。日単位のことも) |

未登録時は `<text>` フォールバック SVG の右下に「エディタで再生成」のチップマーカーが付き、クリックするとエディタが開いて自動で登録フローが起動する ([buildRegenUrl](src/registry.ts) の `/?regen=base64(pathname)`)。

### KEY_VERSION の運用

[src/registry.ts](src/registry.ts) の `KEY_VERSION` は R2 キーと Cache API キーの prefix。SVG レンダリング仕様 ([src/svg.ts](src/svg.ts) / [src/dynamic.ts](src/dynamic.ts)) を変更して「同じオプション集合でも見た目が変わる」非互換変更を入れる場合は必ず bump (`v1` → `v2`)。新オプションを追加するだけならハッシュに含まれるため bump 不要。

カード画像の R2 キー prefix は [src/ogimage.ts](src/ogimage.ts) の `OG_KEY_VERSION`。カード画像の形 (サイズ・余白・背景) を変えたら bump する。

### PACK_KEY_VERSION の運用

[src/registry.ts](src/registry.ts) の `PACK_KEY_VERSION` はグリフパックの R2 キー prefix。
パックの JSON 形式を非互換に変えるときだけ bump する ([src/glyphpack.ts](src/glyphpack.ts) の
`PACK_VERSION` も同時に上げる)。完成 SVG 側の `KEY_VERSION` とは独立していて、
片方を上げてももう片方には影響しない。

## PWA

Worker が以下を配信する。

- `/manifest.webmanifest` — `name` / `short_name` / `icons` / `theme_color` 等
- `/sw.js` — Service Worker (シェル + フォント CDN を cache-first、HTML を network-first → cache fallback)
- `/cosense-icon.svg` — favicon / icon (`purpose: any`)
- `/cosense-icon-maskable.svg` — Android 用 maskable アイコン

`main.ts` 末尾で `navigator.serviceWorker.register("/sw.js")` を呼び出し、初回訪問でシェルがキャッシュされる。以後はオフラインでもエディタが起動し、過去に取得した SVG プレビューも復元できる。

## 開発

```bash
npm install
npm run dev               # ローカル http://localhost:8787 (build:editor:dev も同時実行)
npm test                  # parser / svg / dynamic / registry / random + editor ビルド検証
npm run typecheck         # ルート + tsconfig.editor.json の両方
npm run build:editor      # 本番用 (minify) で src/editor.html を生成
npm run build:editor:dev  # dev 用 (sourcemap, no minify)
npm run deploy            # Cloudflare に手動デプロイ (通常は GitHub Actions)
```

### エディタビルドの検証 (dev/prod 差異の事故防止)

エディタ JS は [editor.template.html](src/editor/editor.template.html) の `<!-- BUNDLE -->` に
inline 展開される。この埋め込みで **minify 版だけ壊れる** 事故 (String.replace の `$&` 等の
特殊置換パターンで JS が改変され SyntaxError) が起きうるため、[test/editor-build.test.ts](test/editor-build.test.ts)
が `npm test` の中で **dev / prod 両ビルド**を実行し、次を検証する:

- 埋め込み後の inline script が JS として構文的に有効 (`new Function` で parse)
- bundle が HTML に**逐語的に**埋め込まれている (改変されていない)

`npm run dev` は非 minify なので、この事故はローカルの目視だけでは見逃しやすい。テストと
CI で **本番と同じ minify ビルド**を必ず通すことで、デプロイ前に検出する。

## 自動デプロイ

`.github/workflows/deploy.yml` の `test` job は **PR と `main` への push の両方**で走り
(typecheck → test → 本番 minify ビルド)、`deploy` job は `main` への push のときだけ実行される。
つまり壊れたビルドは PR の時点で CI が検出し、`main` にマージされるまでデプロイされない。

### 事前設定

1. Cloudflare に `soui.dev` ゾーンを登録して DNS を Cloudflare 経由にする
2. Cloudflare ダッシュボードで API トークンを発行 (`Edit Cloudflare Workers` テンプレート)
3. GitHub リポジトリの Secrets に以下を設定
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. 初回デプロイ後、`wrangler.toml` の `routes` で `icon.soui.dev` がカスタムドメインとして紐付く
5. **R2 バケット**: Cloudflare ダッシュボードで `cosense-icon-paths` を作成 ([wrangler.toml](wrangler.toml) の `bucket_name` と一致させる)
6. **Turnstile**: ダッシュボードの Turnstile で widget を追加 (ドメインに `icon.soui.dev` を登録)。site key を [src/editor/turnstile.ts](src/editor/turnstile.ts) の `TURNSTILE_SITE_KEY_PROD` 定数に、secret key を `wrangler secret put TURNSTILE_SECRET` で登録する
7. **ローカル開発用 secret**: `.dev.vars` に `TURNSTILE_SECRET=1x0000000000000000000000000000000AA` (Cloudflare 公式の test secret) を書く。エディタは `localhost` アクセス時に自動で test site key へ切り替わる

## ディレクトリ構成

```
src/
├─ index.ts            Worker エントリ。ルーティング (SVG / エディタ / API / マニフェスト / SW)
├─ parser.ts           URL パスから IconOptions へ
├─ svg.ts              IconOptions から SVG 文字列を生成 (回転 / 影 / 縁取り / グラデ)
├─ dynamic.ts          today / week / month / year のレンダラ
├─ random.ts           テキスト → ハッシュ → WCAG AA 配色
├─ qr.ts               QR コードモードの SVG 生成 (uqr で行列 → path)
├─ qroptions.ts        QR の設定値 (誤り訂正レベル等)。uqr に依存させずエディタと共有
├─ seo.ts              robots.txt / エディタ URL の X-Robots-Tag
├─ registry.ts         R2 キー / 警告マーカー / sanitize / Turnstile 検証
├─ ogimage.ts          𝕏 シェアのカード画像 (パスの正規化・キー・PNG の検証・配置)。エディタと共有
├─ editor.html         build スクリプトで生成される HTML (Git 管理対象)
└─ editor/             エディタの TypeScript モジュール群
   ├─ editor.template.html  HTML テンプレート (CSS 含む)
   ├─ main.ts          エントリ。各モジュールの配線と update() ループ
   ├─ state.ts         フォーム値の読み取り / URL 生成
   ├─ pathname.ts      URL → フォーム復元
   ├─ preview.ts       プレビュー画像更新
   ├─ previewResize.ts ハンドル・余白・角丸の操作
   ├─ pathify.ts       Google Fonts → SVG パス
   ├─ register.ts      R2 登録 (フォント取得 → Path 化 → Turnstile → POST)、𝕏 シェアのカード画像のアップロード
   ├─ turnstile.ts     Turnstile widget の管理 (modal 表示)
   ├─ favorites.ts     お気に入り (localStorage)
   ├─ history.ts       Undo / Redo
   ├─ emoji.ts         絵文字ピッカー
   ├─ toast.ts         トースト通知
   ├─ download.ts      SVG / PNG ダウンロード、𝕏 シェアのカード画像の合成 (Canvas 経由)
   ├─ xshare.ts        𝕏 シェアの Intent URL
   ├─ fontPicker.ts    フォントピッカー UI
   ├─ fonts.ts         GOOGLE_FONTS リスト + フォントスタック展開
   ├─ colors.ts        コントラスト比計算 / ランダム配色
   ├─ presets.ts       色 / フォント適用
   └─ dom.ts           DOM ヘルパ ($, $input, $select, $textarea)

scripts/
└─ build-editor.mjs   esbuild で main.ts をバンドル → editor.html
                      (buildEditorHtml をエクスポートしテストと共有)

test/
├─ *.test.ts          parser / svg / dynamic / registry / random / seo / qr / xshare / ogimage
└─ editor-build.test.ts  dev/prod 両ビルドの inline 構文 + 埋め込み忠実性を検証
```

## ライセンス

[MIT License](LICENSE) — Copyright (c) 2026 Shinya Oguri

サービス (https://icon.soui.dev/) の利用条件は [利用規約](TERMS.md) を参照。エディタのフッターからもリンクしている。

このプロジェクトが利用している主な OSS:

- [opentype.js](https://github.com/opentypejs/opentype.js) (MIT)
- [wawoff2](https://github.com/fontello/wawoff2) (MIT)
- [Google Fonts](https://fonts.google.com/) ファミリ各種 (OFL / Apache 2.0)
<!-- 確認用 -->
