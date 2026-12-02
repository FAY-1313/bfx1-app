import { Capacitor } from '@capacitor/core';
import type { CSSProperties } from 'react';

/**
 * 全屏浮层统一安全区填充（替代 `position:fixed; inset:0`）。
 * fixed 元素不受 #root 的 padding 影响、从视口 y=0 起，会被状态栏/灵动岛盖住。
 * 用 CSS 变量把四边都收进安全区，iOS + Android 沉浸式状态栏一并兼容。
 * 用法：<div style={{ ...FULLSCREEN_SAFE_STYLE, zIndex: 60, ... }}>…</div>
 */
export const FULLSCREEN_SAFE_STYLE: CSSProperties = {
  position: 'fixed',
  top: 'var(--sa-top, 0px)',
  bottom: 'var(--sa-bottom, 0px)',
  left: 'var(--sa-left, 0px)',
  right: 'var(--sa-right, 0px)',
};

/**
 * ★ 2026-11-11（用户反馈「上方与 iOS 系统 UI 重叠，显示不了也点不到」）：
 * WKWebView 在「内容延伸到状态栏」模式下偶尔会把 env(safe-area-inset-*) 报成 0，
 * 顶栏就被灵动岛/刘海压住、底部 Dock 被 Home 指示条盖住。
 *
 * 这里启动时实测一次 env()，若在 iOS 上拿到 0，就按屏幕逻辑高度兜底：
 *   ≥840 → 灵动岛机型（59 / 34）
 *   ≥780 → 刘海机型（47 / 34）
 *   ≥700 → 老机型状态栏（20 / 0）
 * 结果写进 --sa-*，index.css 的 #root padding 直接消费这些变量。
 */
export function applySafeAreaInsets(): void {
  if (typeof document === 'undefined') return;

  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
    'padding-top:env(safe-area-inset-top,0px);' +
    'padding-bottom:env(safe-area-inset-bottom,0px);' +
    'padding-left:env(safe-area-inset-left,0px);' +
    'padding-right:env(safe-area-inset-right,0px);';
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  let top = parseFloat(cs.paddingTop) || 0;
  let bottom = parseFloat(cs.paddingBottom) || 0;
  const left = parseFloat(cs.paddingLeft) || 0;
  const right = parseFloat(cs.paddingRight) || 0;
  probe.remove();

  /* 横屏时顶部安全区本来就是 0（刘海 / 灵动岛转到了侧边），不是 env() 失效，不能套兜底值 */
  const landscape = window.innerWidth > window.innerHeight;
  if (Capacitor.getPlatform() === 'ios' && top === 0 && !landscape) {
    /* ★★ 2026-11-17（v4.20 · 按宽度+高度联合判机型，根治 iPhone 13 显示不全）：
       旧逻辑只按高度 h>=840 判灵动岛(59)，而 iPhone 13=844、13 Pro=852、
       13 Pro Max=926 全都 >=840 → 被误判成灵动岛、顶部多留 12px、底部留白、
       内容被压缩显示不全。真实逻辑分辨率：
         SE(1/2/3) 375x667 / 老机型 ~667-700 → 状态栏 20、无 Home 条 padding
         iPhone X/XS/11 Pro 375x812 → 刘海 47 / 34
         iPhone 13/13 Pro/14 390x844、393x852 → 刘海 47 / 34
         iPhone 13/14 Pro Max 428x926、430x932 → 刘海/灵动岛 47~59 / 34
         iPhone 14 Pro/15 系列（灵动岛）→ 59 / 34
       单靠高度无法区分 13 Pro(852) 与 14 Pro(852)、13 Pro Max(926) 与 15 Pro Max(932)。
       故联合宽度判断，并对「灵动岛 vs 刘海同高」的边界取更稳妥的 47（宁可少留、不遮挡）。
       注意：这段只是 env()==0 时的兜底；env 正常时优先用真值。 */
    /* ★★ 2026-12-02（13 及以上机型排查 · 兜底表按真实逻辑分辨率重写）：
       上面那段注释里「13 Pro(852) 与 14 Pro(852) 同高」是错的 —— 刘海机和灵动岛机的
       逻辑分辨率其实不重叠，可以精确区分（竖屏，宽 x 高，顶 / 底安全区）：
         刘海：  375x812  X / XS / 11 Pro / 12 mini / 13 mini        → 47~50 / 34
                 390x844  12 / 12 Pro / 13 / 13 Pro / 14 / 16e         → 47 / 34
                 414x896  XR / 11 / XS Max / 11 Pro Max                 → 44~48 / 34
                 428x926  12 Pro Max / 13 Pro Max / 14 Plus             → 47 / 34
         灵动岛：393x852  14 Pro / 15 / 15 Pro / 16                     → 59 / 34
                 430x932  14 Pro Max / 15 Plus / 15 Pro Max / 16 Plus   → 59 / 34
                 402x874  16 Pro / 17 / 17 Pro                          → 62 / 34
                 420x912  iPhone Air                                    → 68 / 34
                 440x956  16 Pro Max / 17 Pro Max                       → 62 / 34
       旧表只认 430x932 一档是灵动岛，其余灵动岛机型（15 / 15 Pro / 16 / 16 Pro / 17 全系）
       在 env()==0 时只留 47，顶栏会顶到灵动岛下沿。
       横屏时 screen.width / height 在 iOS 上不随方向变，这里统一取长边当高。
       注意：这段只是 env()==0 时的兜底；env 正常时优先用真值。 */
    const sw = window.screen.width || 0;
    const sh = window.screen.height || 0;
    const w = Math.min(sw, sh);
    const h = Math.max(sw, sh);
    const iPad = w >= 700;               // iPad 全系竖屏宽度 ≥744
    const NOTCH_H = new Set([812, 844, 896, 926]);
    if (iPad) {
      /* iPad：状态栏 24（全面屏）/ 20（带 Home 键）；全面屏底部手势条 20。
         env() 正常时不会进这里；这里只是 env=0 的兜底。 */
      top = top || 24;
      bottom = bottom || 0;
    } else if (h >= 852 && !NOTCH_H.has(h)) {
      /* 灵动岛机型；未来出现表里没有的更高分辨率也按灵动岛处理（多留不遮挡） */
      top = h === 852 || h === 932 ? 59 : h === 912 ? 68 : 62;
      bottom = bottom || 34;
    } else if (h >= 780) {
      top = 47; bottom = bottom || 34;   // 刘海机型
    } else if (h >= 640) {
      top = 20; bottom = bottom || 0;    // SE（667）/ iPad 上的 iPhone 兼容模式
    }
  }

  /* ★★ 2026-11-17（v4.22 · 安卓恢复原有布局）：
     Android 端由 MainActivity 主动关闭 edge-to-edge（WindowCompat.setDecorFitsSystemWindows=true），
     WebView 回到状态栏/导航栏下方 —— 顶栏/底栏都回到原生位置，不需要 JS 侧安全区注入。
     若这里再注入就会被推下、出现空白带（用户报「顶栏不对」）。故安卓 --sa-* 保持 0。 */

  const root = document.documentElement.style;
  root.setProperty('--sa-top', `${top}px`);
  root.setProperty('--sa-bottom', `${bottom}px`);
  root.setProperty('--sa-left', `${left}px`);
  root.setProperty('--sa-right', `${right}px`);
}
