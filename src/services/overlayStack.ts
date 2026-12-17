/**
 * ══════════════════════════════════════════════════════════════════════════
 * 弹层栈 + 首页屏蔽（2026-12-08 全页面界面测试后的统一整改）
 *
 * 解决两类现场问题，所有弹层共用这一处机制，不再逐个打补丁：
 *
 *   ① 安卓返回键不认识新加的弹层 —— `Index.tsx` 的 `onBack` 只认它自己知道的几层，
 *      首页的型号选择器 / 效果预设、退出框、更新提示、音色库确认框、社区二级页……
 *      按返回都直接弹「退出」。现在：谁打开谁 `pushOverlay`，返回键永远先关栈顶。
 *
 *   ② 点击穿透 —— 弹层关闭那一次触摸剩下的 pointerup / 合成 click 会落到下面的首页
 *      （噪声门 / 激励标题就是开关，一点旋钮就归零并写硬件）。现在：弹层打开期间给
 *      首页层打上 `pointer-events:none`，并且**关闭后再保持 350ms**，把同一次触摸的
 *      尾巴全部吞掉。不管某个弹层是按下关、抬起关还是点击关，首页都收不到。
 *
 * 屏蔽范围（由 `src/index.css` 里的两条规则消费）：
 *   · 'tone' —— 只屏蔽音色首页（面板宿主里的面板打开时用：顶栏 / 底栏仍可切换面板）
 *   · 'all'  —— 顶栏 + 音色首页 + 底栏（整屏弹层打开时用）
 * ══════════════════════════════════════════════════════════════════════════
 */

export type HomeBlockScope = 'tone' | 'all';

/** 关闭后继续屏蔽首页的时长：盖住同一次触摸剩余的 pointerup / click（含 300ms 合成点击） */
const RELEASE_DELAY_MS = 350;

const counts: Record<HomeBlockScope, number> = { tone: 0, all: 0 };
const ATTR: Record<HomeBlockScope, string> = { tone: 'data-block-tone', all: 'data-block-all' };

function syncAttr(scope: HomeBlockScope): void {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  if (counts[scope] > 0) el.setAttribute(ATTR[scope], '1');
  else el.removeAttribute(ATTR[scope]);
}

/**
 * 屏蔽首页层。返回的函数用来解除 —— 解除会延迟 350ms 生效。
 * 可重入：多个弹层同时打开时按引用计数，全部解除后才真正放开。
 */
export function acquireHomeBlock(scope: HomeBlockScope): () => void {
  counts[scope] += 1;
  syncAttr(scope);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    window.setTimeout(() => {
      counts[scope] = Math.max(0, counts[scope] - 1);
      syncAttr(scope);
    }, RELEASE_DELAY_MS);
  };
}

/* ── 返回键栈 ─────────────────────────────────────────────────────────── */

/** 返回 false 表示「这一层不处理返回键」（如强制更新提示），继续交给下一层 / 默认逻辑 */
export type OverlayBackHandler = () => void | boolean;

interface Entry { id: number; onBack: OverlayBackHandler }

const stack: Entry[] = [];
let seq = 0;

/** 登记一个可被返回键关闭的层；返回注销函数 */
export function pushOverlay(onBack: OverlayBackHandler): () => void {
  const id = ++seq;
  stack.push({ id, onBack });
  return () => {
    const i = stack.findIndex((e) => e.id === id);
    if (i >= 0) stack.splice(i, 1);
  };
}

/**
 * 返回键入口：从栈顶往下找第一个肯处理的层。
 * @returns true = 已有弹层吃掉了这次返回键
 */
export function closeTopOverlay(): boolean {
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    if (stack[i].onBack() !== false) return true;
  }
  return false;
}

/** 当前登记的层数（调试 / 测试用） */
export function overlayDepth(): number {
  return stack.length;
}
