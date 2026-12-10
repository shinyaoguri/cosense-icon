import { charsetForCount, DYNAMIC_CHARSET, normalizeCharset } from "./charset";
import {
  computeDayCount,
  isDynamicKeyword,
  renderDynamicSvg,
  resolveTimezone,
} from "./dynamic";
import editorHtml from "./editor.html";
import {
  createPackFont,
  validatePack,
  type GlyphPack,
} from "./glyphpack";
import {
  isGoogleFontCandidate,
  parsePath,
  substituteCountToken,
  type ParsedPath,
} from "./parser";
import {
  buildSvgFromFont,
  buildVerticalSvgFromFont,
  toIconOpts,
} from "./pathrender";
import { deterministicPalette } from "./random";
import {
  buildRegenUrl,
  computeKey,
  MATH_UNSUPPORTED_MARKER,
  packKey,
  packR2Key,
  r2Key,
  sanitizeSvg,
  verifyTurnstile,
  withEditorLink,
  withErrorMarker,
  withMarker,
  type RegistryEnv,
} from "./registry";
import { editorRobotsTag, ROBOTS_TXT } from "./seo";
import { renderSvg, renderVerticalSvg } from "./svg";
import { packTextDrawer } from "./textdraw";
import { renderQrErrorSvg, renderQrSvg } from "./qr";
import {
  checkOgImage,
  normalizeOgPath,
  OG_IMAGE_PATH_RE,
  OG_MAX_BYTES,
  ogHash,
  ogImagePath,
  ogR2Key,
} from "./ogimage";

const NO_STORE_HEADERS = {
  "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
  "cdn-cache-control": "no-store",
  pragma: "no-cache",
  expires: "0",
};

// Google Fonts 未登録時のフォールバック SVG 用。
// 登録が完了してから外部埋め込み (Cosense 等) で警告マーカーが消えるまでの
// 最大ウインドウは max-age + stale-while-revalidate = 60 秒。
const FALLBACK_CACHE_CONTROL =
  "public, max-age=15, stale-while-revalidate=45";
const IMMUTABLE_CACHE_CONTROL =
  "public, max-age=31536000, immutable";
const SVG_CONTENT_TYPE = "image/svg+xml; charset=utf-8";

const MAX_REGISTER_BYTES = 2_000_000;

const UA_MODERN_CHROME =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

async function handleFontCss(url: URL): Promise<Response> {
  const family = url.searchParams.get("family");
  if (!family) return new Response("missing family", { status: 400 });
  const weight = url.searchParams.get("weight");
  const text = url.searchParams.get("text");

  const buildUpstream = (w: string | null, t: string | null): string => {
    const u = new URL("https://fonts.googleapis.com/css2");
    u.searchParams.set("family", w ? `${family}:wght@${w}` : family);
    if (t) u.searchParams.set("text", t);
    return u.toString();
  };

  const combos: Array<[string | null, string | null]> = [
    [weight, text],
    [null, text],
    [weight, null],
    [null, null],
  ];

  let last: Response | null = null;
  for (const [w, t] of combos) {
    const res = await fetch(buildUpstream(w, t), {
      headers: {
        "user-agent": UA_MODERN_CHROME,
        accept: "text/css,*/*;q=0.1",
      },
    });
    if (res.ok) {
      const body = await res.text();
      return new Response(body, {
        status: 200,
        headers: {
          "content-type": "text/css; charset=utf-8",
          "cache-control": "public, max-age=86400",
          "access-control-allow-origin": "*",
        },
      });
    }
    last = res;
  }
  const body = last ? await last.text() : "";
  return new Response(body, {
    status: last?.status ?? 502,
    headers: {
      "content-type": "text/css; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderEditorHtml(url: URL, ogPngPath: string | null): string {
  // 𝕏 シェアで PNG が上がっていればそれを、無ければその状態の SVG を OGP 画像に
  // (SVG は 𝕏 のカードには出ないが、Discord / Cosense などは表示する)。
  // それ以外（"/"）はトップページ用デフォルト画像
  const trimmed = url.pathname.replace(/^\/+/, "");
  const hasState = trimmed.length > 0;
  const ogPath = ogPngPath
    ? ogPngPath
    : hasState
      ? "/" + trimmed.replace(/\/$/, "") + ".svg"
      : "/cosense-icon.svg";
  const ogImage = url.origin + ogPath;
  const ogUrl = url.origin + url.pathname;
  return editorHtml
    .replace(/__OG_IMAGE__/g, escapeHtml(ogImage))
    .replace(/__OG_URL__/g, escapeHtml(ogUrl));
}

// 𝕏 シェアで上げたカード画像があれば、その配信パスを返す。R2 は head だけで本体は読まない
async function findOgPng(url: URL, env: RegistryEnv): Promise<string | null> {
  const normalized = normalizeOgPath(url.pathname);
  if (!normalized) return null;
  const hash = await ogHash(normalized);
  const head = await env.ICON_PATHS.head(ogR2Key(hash));
  return head ? ogImagePath(hash) : null;
}

async function editorResponse(url: URL, env: RegistryEnv): Promise<Response> {
  const headers: Record<string, string> = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "public, max-age=300",
  };
  const robots = editorRobotsTag(url.pathname);
  if (robots) headers["x-robots-tag"] = robots;
  const ogPng = await findOgPng(url, env);
  return new Response(renderEditorHtml(url, ogPng), { headers });
}

// favicon / OGP 用デフォルト画像 (cosense-icon ロゴ風)
const FAVICON_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
<rect width="600" height="600" rx="120" fill="#1e40af"/>
<text x="300" y="380" fill="#ffffff" font-family="system-ui,-apple-system,sans-serif" font-weight="700" font-size="280" text-anchor="middle">ic</text>
</svg>`;

// PWA 用 maskable アイコン (角丸なし。OS 側で形にマスク)
const FAVICON_MASKABLE_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">
<rect width="600" height="600" fill="#1e40af"/>
<text x="300" y="370" fill="#ffffff" font-family="system-ui,-apple-system,sans-serif" font-weight="700" font-size="240" text-anchor="middle">ic</text>
</svg>`;

const PWA_MANIFEST = JSON.stringify({
  name: "Cosense Icon Generator",
  short_name: "Cosense Icon",
  description: "テキストと色を URL に埋め込むだけで SVG アイコンが作れるエディタ",
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "any",
  background_color: "#efefef",
  theme_color: "#4b4b4b",
  lang: "ja",
  dir: "ltr",
  categories: ["productivity", "design", "utilities"],
  icons: [
    { src: "/cosense-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    { src: "/cosense-icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
  ],
});

// Service Worker (オフライン対応 + シェルキャッシュ)
const SW_SCRIPT = `// cosense-icon Service Worker
const CACHE = "cosense-icon-shell-v2";
const SHELL = ["/", "/cosense-icon.svg", "/manifest.webmanifest"];

self.addEventListener("install", e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map(u => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", e => {
  if (e.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  let url; try { url = new URL(req.url); } catch { return; }
  if (url.pathname.startsWith("/api/")) return;

  const accept = req.headers.get("accept") || "";
  const isNav = req.mode === "navigate" || accept.includes("text/html");

  // ナビゲーション: network-first / cache fallback
  if (isNav && url.origin === self.location.origin) {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh.ok) {
          const c = await caches.open(CACHE);
          c.put("/", fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch {
        const cached = await caches.match("/", { ignoreSearch: true });
        return cached || new Response("オフラインです。一度オンライン状態でアクセスするとキャッシュされます。", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
      }
    })());
    return;
  }

  // CDN / Google Fonts: cache-first
  if (url.host === "fonts.googleapis.com" || url.host === "fonts.gstatic.com" || url.host === "cdn.jsdelivr.net" || url.host === "challenges.cloudflare.com") {
    e.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res.ok) {
          const c = await caches.open(CACHE);
          c.put(req, res.clone()).catch(() => {});
        }
        return res;
      } catch {
        return cached || new Response("offline", { status: 503 });
      }
    })());
    return;
  }

  // 同一オリジン: アイコン SVG (動的生成) は network-first
  // 未登録 → 登録の遷移時にフォールバック chip 版が SW にキャッシュされて居座らないように
  const isGeneratedIcon =
    url.origin === self.location.origin &&
    url.pathname.endsWith(".svg") &&
    url.pathname !== "/cosense-icon.svg" &&
    url.pathname !== "/cosense-icon-maskable.svg";
  if (isGeneratedIcon) {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok) {
          // 1 年 immutable のものだけキャッシュ (フォールバックの短 TTL は除外)
          const cc = res.headers.get("cache-control") || "";
          if (cc.includes("immutable")) {
            const c = await caches.open(CACHE);
            c.put(req, res.clone()).catch(() => {});
          }
        }
        return res;
      } catch {
        const cached = await caches.match(req);
        return cached || new Response("offline", { status: 503 });
      }
    })());
    return;
  }

  // 同一オリジン静的: cache-first (manifest / favicon 等)
  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) {
        // バックグラウンド更新
        fetch(req).then(res => {
          if (res.ok) caches.open(CACHE).then(c => c.put(req, res.clone())).catch(() => {});
        }).catch(() => {});
        return cached;
      }
      try {
        const res = await fetch(req);
        if (res.ok) {
          const c = await caches.open(CACHE);
          c.put(req, res.clone()).catch(() => {});
        }
        return res;
      } catch {
        return new Response("offline", { status: 503 });
      }
    })());
  }
});
`;

function applyRandomPalette(parsed: ParsedPath): void {
  if (!parsed.random) return;
  const palette = deterministicPalette(parsed.text.join("\n"));
  if (!parsed.explicit.has("bg")) parsed.options.bg = palette.bg;
  if (!parsed.explicit.has("fg")) parsed.options.fg = palette.fg;
}

function editorUrlFor(url: URL): string {
  return url.origin + url.pathname.replace(/\.svg$/i, "");
}

// パックはキー (ファミリ + ウェイト + 文字集合) ごとに不変なので、Cache API に置いて
// R2 GET を初回だけにする。countdown は no-store で必ず Worker まで来るため、
// ここを毎回 R2 に行かせると 1 表示 1 GET になってしまう。
async function loadPack(
  env: RegistryEnv,
  ctx: ExecutionContext,
  family: string,
  weight: string,
  charset: string,
): Promise<GlyphPack | null> {
  const hash = await packKey(family, weight, charset);
  const cache = caches.default;
  const cacheKey = new Request(`https://pack.cosense-icon.invalid/${hash}`);

  const parse = (body: string): GlyphPack | null => {
    try {
      return validatePack(JSON.parse(body));
    } catch {
      return null;
    }
  };

  const hit = await cache.match(cacheKey);
  if (hit) return parse(await hit.text());

  const obj = await env.ICON_PATHS.get(packR2Key(hash));
  if (!obj) return null;
  const body = await obj.text();
  const pack = parse(body);
  if (!pack) return null;

  ctx.waitUntil(
    cache.put(
      cacheKey,
      new Response(body, {
        headers: {
          "content-type": "application/json; charset=utf-8",
          "cache-control": IMMUTABLE_CACHE_CONTROL,
        },
      }),
    ),
  );
  return pack;
}

// 内容がアクセスのたびに変わるパスで、グリフパックを使わずに描いたときの後始末。
//   - Google Fonts 指定: パック未登録なので「エディタで再生成」チップ → 登録フローへ
//   - 数式モード: 今も対応できない組み合わせなので理由を出す
//   - それ以外 (システムフォント): 何も足さない
function markLiveFallback(svg: string, parsed: ParsedPath, url: URL): string {
  const { width, height } = parsed.options;
  if (parsed.math) {
    const editorUrl = editorUrlFor(url);
    return withMarker(svg, width, height, editorUrl, MATH_UNSUPPORTED_MARKER);
  }
  if (!isGoogleFontCandidate(parsed.rawFontValue)) return svg;
  const regen = url.origin + buildRegenUrl(url.pathname);
  return withMarker(svg, width, height, regen);
}

// QR コードモード。内容は入力だけで決まるので、通常アイコンと同じく immutable で
// Cache API に載せる。today 等の動的キーワードや countdown より先に見るのは、
// /qr/today.svg を「today という文字列の QR」として扱うため。
async function handleQr(
  url: URL,
  parsed: ParsedPath,
  ctx: ExecutionContext,
): Promise<Response> {
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  applyRandomPalette(parsed);
  const { width, height, padding, radius, bg, fg } = parsed.options;
  const opts = { width, height, padding, radius, bg, fg };
  const svg = renderQrSvg(parsed.rawText, parsed.qrEcc, opts);
  if (!svg) {
    // 容量超過など。Cosense 等の埋め込みで壊れた画像にならないよう画像で理由を返す
    return new Response(renderQrErrorSvg(opts, "QR: 文字列が長すぎます"), {
      headers: {
        "content-type": SVG_CONTENT_TYPE,
        "cache-control": "public, max-age=300",
      },
    });
  }
  const response = new Response(withEditorLink(svg, editorUrlFor(url)), {
    headers: {
      "content-type": SVG_CONTENT_TYPE,
      "cache-control": IMMUTABLE_CACHE_CONTROL,
    },
  });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

async function handleIcon(
  url: URL,
  parsed: ParsedPath,
  env: RegistryEnv,
  request: Request,
  ctx: ExecutionContext,
): Promise<Response> {
  if (parsed.qr) return handleQr(url, parsed, ctx);

  const dynamic = isDynamicKeyword(parsed.text);
  if (dynamic) {
    const cfTz = (request as unknown as { cf?: { timezone?: string } }).cf
      ?.timezone;
    const tz = resolveTimezone(parsed.options.timezone, cfTz);
    applyRandomPalette(parsed);

    // Google Fonts 指定なら、登録済みのグリフパックから <use> で組む。
    // 4 キーワードが描きうる文字は固定なので、パックは 1 つを共有できる。
    const pack =
      isGoogleFontCandidate(parsed.rawFontValue) && !parsed.math
        ? await loadPack(
            env,
            ctx,
            parsed.rawFontValue!,
            parsed.options.fontWeight,
            DYNAMIC_CHARSET,
          )
        : null;
    const drawer = pack ? packTextDrawer(createPackFont(pack)) : undefined;
    const base = renderDynamicSvg(dynamic, new Date(), tz, parsed.options, drawer);
    const svg = drawer
      ? withEditorLink(base, editorUrlFor(url))
      : markLiveFallback(base, parsed, url);
    return new Response(svg, {
      headers: {
        "content-type": SVG_CONTENT_TYPE,
        ...NO_STORE_HEADERS,
      },
    });
  }

  // countdown / countup: 基準日までの残り or 経過日数をテキストのプレースホルダへ埋め込む。
  // today 同様アクセス時点で計算し no-store で返す (R2 / Cache API は通さない)。
  if (parsed.countdown || parsed.countup) {
    const cfTz = (request as unknown as { cf?: { timezone?: string } }).cf
      ?.timezone;
    const tz = resolveTimezone(parsed.options.timezone, cfTz);
    const n = computeDayCount(
      parsed.countdown ? "down" : "up",
      parsed.options.date,
      new Date(),
      tz,
    );
    const text = substituteCountToken(parsed.text, n);
    applyRandomPalette(parsed);

    // 文字集合は元テキスト (プレースホルダを除いたもの) + 数字なので、日数が
    // 何桁になっても同じパックで組める。桁数に応じた自動フィットは実グリフの
    // advance で計算されるため、システムフォント時のような見積もりずれも起きない。
    const pack =
      isGoogleFontCandidate(parsed.rawFontValue) && !parsed.math
        ? await loadPack(
            env,
            ctx,
            parsed.rawFontValue!,
            parsed.options.fontWeight,
            charsetForCount(parsed.text),
          )
        : null;

    let svg: string;
    if (pack) {
      const font = createPackFont(pack);
      const io = toIconOpts(parsed.options);
      const drawn = parsed.vertical
        ? buildVerticalSvgFromFont(font, text, io, parsed.wrap)
        : buildSvgFromFont(font, text, io, parsed.wrap);
      svg = withEditorLink(drawn, editorUrlFor(url));
    } else {
      const base = parsed.vertical
        ? renderVerticalSvg(text, parsed.options, parsed.wrap)
        : renderSvg(text, parsed.options, parsed.wrap);
      svg = markLiveFallback(base, parsed, url);
    }
    return new Response(svg, {
      headers: {
        "content-type": SVG_CONTENT_TYPE,
        ...NO_STORE_HEADERS,
      },
    });
  }

  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  applyRandomPalette(parsed);

  // R2 ルックアップが必要なケース:
  //   - Google Fonts 指定 (ブラウザ側で path 化したものを R2 に保存)
  //   - 数式モード (ブラウザ側で MathJax レンダリングしたものを R2 に保存)
  const needsPathLookup =
    isGoogleFontCandidate(parsed.rawFontValue) || parsed.math;

  // SVG 全体を <a href="<editor-url>"> でラップ。
  // 単独表示や object/iframe からクリックでエディタへ。
  const editorUrl = url.origin + url.pathname.replace(/\.svg$/i, "");

  if (needsPathLookup) {
    const hash = await computeKey(parsed);
    const key = r2Key(hash);
    const obj = await env.ICON_PATHS.get(key);
    if (obj) {
      const raw = await obj.text();
      const svg = withEditorLink(raw, editorUrl);
      const response = new Response(svg, {
        headers: {
          "content-type": SVG_CONTENT_TYPE,
          "cache-control": IMMUTABLE_CACHE_CONTROL,
        },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }
    // R2 未登録: chip マーカーを内部に挿入してから、外側を「自動再登録 URL」でラップ。
    // クリックすると /?regen=base64(...) → エディタが開いて自動で登録フローが走る。
    const baseSvg = parsed.vertical
      ? renderVerticalSvg(parsed.text, parsed.options, parsed.wrap)
      : renderSvg(parsed.text, parsed.options, parsed.wrap);
    const regen = url.origin + buildRegenUrl(url.pathname);
    const withChip = withErrorMarker(
      baseSvg,
      parsed.options.width,
      parsed.options.height,
      regen,
    );
    const svg = withEditorLink(withChip, regen);
    return new Response(svg, {
      headers: {
        "content-type": SVG_CONTENT_TYPE,
        "cache-control": FALLBACK_CACHE_CONTROL,
      },
    });
  }

  const baseSvg = parsed.vertical
    ? renderVerticalSvg(parsed.text, parsed.options, parsed.wrap)
    : renderSvg(parsed.text, parsed.options, parsed.wrap);
  const svg = withEditorLink(baseSvg, editorUrl);
  const response = new Response(svg, {
    headers: {
      "content-type": SVG_CONTENT_TYPE,
      "cache-control": IMMUTABLE_CACHE_CONTROL,
    },
  });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

// グリフパックの登録。Turnstile 検証は呼び出し元で済ませてある。
//
// キーはクライアントに決めさせず、(family, weight, charset) から Worker が
// 再計算する。charset も正規化し直すので、並びを変えて別キーを作ることはできない。
// パック本体は validatePack が形と path データを検めるので、sanitizeSvg と同じ
// 役割をここが担う。
async function registerPack(
  body: { family?: unknown; weight?: unknown; charset?: unknown; pack?: unknown },
  env: RegistryEnv,
): Promise<Response> {
  if (
    typeof body.family !== "string" ||
    typeof body.weight !== "string" ||
    typeof body.charset !== "string" ||
    !body.family ||
    !body.charset
  ) {
    return new Response("missing pack fields", { status: 400 });
  }
  if (!isGoogleFontCandidate(body.family)) {
    return new Response("family is a system font shortcut", { status: 400 });
  }

  let pack: GlyphPack;
  try {
    pack = validatePack(body.pack);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "invalid pack";
    return new Response("invalid pack: " + msg, { status: 400 });
  }

  const serialized = JSON.stringify(pack);
  if (serialized.length > MAX_REGISTER_BYTES) {
    return new Response("pack too large", { status: 413 });
  }

  const charset = normalizeCharset(body.charset);
  const hash = await packKey(body.family, body.weight, charset);
  await env.ICON_PATHS.put(packR2Key(hash), serialized, {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  return Response.json({ ok: true, key: hash });
}

async function handleRegister(
  request: Request,
  env: RegistryEnv,
): Promise<Response> {
  if (!env.TURNSTILE_SECRET) {
    return new Response("turnstile not configured", { status: 503 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return new Response("invalid json", { status: 400 });
  }

  const body = payload as
    | {
        kind?: unknown;
        pathname?: unknown;
        svg?: unknown;
        turnstileToken?: unknown;
        family?: unknown;
        weight?: unknown;
        charset?: unknown;
        pack?: unknown;
      }
    | null;
  if (!body || typeof body.turnstileToken !== "string") {
    return new Response("missing fields", { status: 400 });
  }

  const ip = request.headers.get("cf-connecting-ip") ?? undefined;
  const ok = await verifyTurnstile(body.turnstileToken, env.TURNSTILE_SECRET, ip);
  if (!ok) return new Response("turnstile failed", { status: 403 });

  if (body.kind === "pack") return registerPack(body, env);

  if (typeof body.pathname !== "string" || typeof body.svg !== "string") {
    return new Response("missing fields", { status: 400 });
  }
  if (body.svg.length > MAX_REGISTER_BYTES) {
    return new Response("svg too large", { status: 413 });
  }

  const parsed = parsePath(body.pathname);
  if (!parsed) return new Response("invalid pathname", { status: 400 });
  if (!isGoogleFontCandidate(parsed.rawFontValue) && !parsed.math) {
    return new Response("nothing to register (no google font / math)", {
      status: 400,
    });
  }

  const sanitized = sanitizeSvg(body.svg);
  const hash = await computeKey(parsed);
  const key = r2Key(hash);

  await env.ICON_PATHS.put(key, sanitized, {
    httpMetadata: { contentType: SVG_CONTENT_TYPE },
  });

  return Response.json({ ok: true, key: hash });
}

// 𝕏 シェアのカード画像を受け取って R2 へ置く。描画はエディタ (ブラウザ) が済ませているので、
// ここでは「1200×630 の PNG か」だけを確かめる (中身がパスと一致するかは検証できない。
// SVG の登録と同じく Turnstile で機械的な投入を止める)。
// 同じパスへの再アップロードは上書きする (today / countdown は共有した時点の絵になる)。
async function handleOgUpload(
  request: Request,
  env: RegistryEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  if (!env.TURNSTILE_SECRET) {
    return new Response("turnstile not configured", { status: 503 });
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > OG_MAX_BYTES + 64 * 1024) {
    return new Response("image too large", { status: 413 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response("invalid form", { status: 400 });
  }
  const pathname = form.get("pathname");
  const token = form.get("turnstileToken");
  const image = form.get("image");
  if (typeof pathname !== "string" || typeof token !== "string" || !(image instanceof File)) {
    return new Response("missing fields", { status: 400 });
  }

  const ip = request.headers.get("cf-connecting-ip") ?? undefined;
  const ok = await verifyTurnstile(token, env.TURNSTILE_SECRET, ip);
  if (!ok) return new Response("turnstile failed", { status: 403 });

  const normalized = normalizeOgPath(pathname);
  if (!normalized || !parsePath(normalized)) {
    return new Response("invalid pathname", { status: 400 });
  }

  const bytes = new Uint8Array(await image.arrayBuffer());
  const check = checkOgImage(bytes);
  if (!check.ok) return new Response(check.message, { status: check.status });

  const hash = await ogHash(normalized);
  await env.ICON_PATHS.put(ogR2Key(hash), bytes, {
    httpMetadata: { contentType: "image/png" },
  });
  const path = ogImagePath(hash);
  // 上書きしたときに古い絵がエッジに残らないように
  ctx.waitUntil(caches.default.delete(new URL(path, request.url).toString()));
  return Response.json({ ok: true, path });
}

async function handleOgImage(
  url: URL,
  hash: string,
  env: RegistryEnv,
  ctx: ExecutionContext,
): Promise<Response> {
  const cache = caches.default;
  const cacheKey = new Request(url.origin + url.pathname, { method: "GET" });
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  const obj = await env.ICON_PATHS.get(ogR2Key(hash));
  if (!obj) return new Response("Not Found", { status: 404 });
  const response = new Response(obj.body, {
    headers: {
      "content-type": "image/png",
      "cache-control": "public, max-age=86400",
    },
  });
  ctx.waitUntil(cache.put(cacheKey, response.clone()));
  return response;
}

export default {
  async fetch(
    request: Request,
    env: RegistryEnv,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "") {
      return editorResponse(url, env);
    }

    if (url.pathname === "/robots.txt") {
      return new Response(ROBOTS_TXT, {
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "public, max-age=86400",
        },
      });
    }

    if (url.pathname === "/api/register") {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405 });
      }
      return handleRegister(request, env);
    }

    if (url.pathname === "/api/og") {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405 });
      }
      return handleOgUpload(request, env, ctx);
    }

    const ogMatch = OG_IMAGE_PATH_RE.exec(url.pathname);
    if (ogMatch) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405 });
      }
      return handleOgImage(url, ogMatch[1]!, env, ctx);
    }

    if (url.pathname === "/api/font-css") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405 });
      }
      return handleFontCss(url);
    }

    if (url.pathname === "/favicon.ico" || url.pathname === "/cosense-icon.svg") {
      return new Response(FAVICON_SVG, {
        headers: {
          "content-type": "image/svg+xml; charset=utf-8",
          "cache-control": "public, max-age=86400",
        },
      });
    }

    if (url.pathname === "/cosense-icon-maskable.svg") {
      return new Response(FAVICON_MASKABLE_SVG, {
        headers: {
          "content-type": "image/svg+xml; charset=utf-8",
          "cache-control": "public, max-age=86400",
        },
      });
    }

    if (url.pathname === "/manifest.webmanifest") {
      return new Response(PWA_MANIFEST, {
        headers: {
          "content-type": "application/manifest+json; charset=utf-8",
          "cache-control": "public, max-age=3600",
        },
      });
    }

    if (url.pathname === "/sw.js") {
      return new Response(SW_SCRIPT, {
        headers: {
          "content-type": "text/javascript; charset=utf-8",
          // SW 自体はキャッシュさせず、最新を取得させる
          "cache-control": "no-cache, max-age=0, must-revalidate",
          "service-worker-allowed": "/",
        },
      });
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const parsed = parsePath(url.pathname);
    if (!parsed) {
      return new Response("Not Found", { status: 404 });
    }

    // 拡張子 .svg が無い場合はエディタを返す (URL = ステート の対応関係)
    const isSvgRequest = url.pathname.toLowerCase().endsWith(".svg");
    if (!isSvgRequest) {
      return editorResponse(url, env);
    }

    return handleIcon(url, parsed, env, request, ctx);
  },
} satisfies ExportedHandler<RegistryEnv>;
