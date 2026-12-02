/**
 * ★ 2026-12-02（iPhone 13 及以上机型兼容 · iOS 15.0–15.3）
 *
 * Tailwind v4 把基础重置（box-sizing / margin / 按钮重置…）和工具类都包在 `@layer` 里。
 * `@layer` 要 iOS 15.4 才支持；iPhone 13 出厂是 iOS 15.0，没升级过的机器上整个
 * `@layer {…}` 块会被 WebView 直接丢掉 —— 基础重置失效，布局会乱。
 *
 * 这里在不支持 `@layer` 的系统上，把样式表里各层的内容「拆掉外壳」后重新注入一份，
 * 放在原样式表**之前**（层内规则本来就比层外规则优先级低，放前面最接近原语义）。
 * 支持 `@layer` 的系统（iOS 15.4+ / Android）直接返回，什么都不做。
 */

/** 取出所有 `@layer name { … }` 块的内容并拼起来（`@layer a, b;` 这种纯声明跳过）。 */
export function unwrapCssLayers(css: string): string {
  let out = '';
  let i = 0;
  const n = css.length;
  while (i < n) {
    const at = css.indexOf('@layer', i);
    if (at < 0) break;
    /* 找到这条 @layer 的第一个 `{` 或 `;` */
    let j = at + 6;
    while (j < n && css[j] !== '{' && css[j] !== ';') j++;
    if (j >= n) break;
    if (css[j] === ';') { i = j + 1; continue; }
    /* 花括号配对（跳过字符串和注释里的括号） */
    let depth = 0;
    let k = j;
    let quote = '';
    for (; k < n; k++) {
      const ch = css[k];
      if (quote) {
        if (ch === '\\') k++;
        else if (ch === quote) quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") { quote = ch; continue; }
      if (ch === '/' && css[k + 1] === '*') {
        const end = css.indexOf('*/', k + 2);
        k = end < 0 ? n : end + 1;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) break; }
    }
    if (depth !== 0) break;              // 括号不配对：宁可不注入，也不注入半截样式
    const inner = css.slice(j + 1, k);
    out += (inner.includes('@layer') ? unwrapCssLayers(inner) || inner : inner) + '\n';
    i = k + 1;
  }
  return out;
}

export function applyLegacyCssFallback(): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  /* CSSLayerBlockRule 与 @layer 同一批进浏览器（Safari 15.4 / Chrome 99） */
  if (typeof (window as unknown as { CSSLayerBlockRule?: unknown }).CSSLayerBlockRule !== 'undefined') return;
  const links = Array.from(document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
  for (const link of links) {
    if (!link.href) continue;
    fetch(link.href)
      .then((r) => (r.ok ? r.text() : ''))
      .then((css) => {
        const flat = unwrapCssLayers(css);
        if (!flat.trim()) return;
        const st = document.createElement('style');
        st.setAttribute('data-legacy-layers', '1');
        st.textContent = flat;
        link.parentNode?.insertBefore(st, link);
      })
      .catch(() => { /* 取不到就保持现状 */ });
  }
}
