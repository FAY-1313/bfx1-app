import { useCallback, useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react';
import { acquireHomeBlock, pushOverlay } from '../services/overlayStack';
import type { HomeBlockScope, OverlayBackHandler } from '../services/overlayStack';

/**
 * 弹层统一接入点（说明见 `services/overlayStack.ts`）。
 *
 *   useOverlay(open, onClose)                    // 接返回键 + 屏蔽整个首页层
 *   useOverlay(open, onClose, { block: 'tone' }) // 只屏蔽音色首页
 *   useOverlay(open, onClose, { block: false })  // 只接返回键（已经被别的层屏蔽时）
 *
 * `onBack` 返回 false 表示这一层不吃返回键（交给下一层）。
 * 回调用 ref 保存，调用方不需要 useCallback。
 */
export function useOverlay(
  open: boolean,
  onBack: OverlayBackHandler,
  opts?: { block?: HomeBlockScope | false },
): void {
  const cb = useRef(onBack);
  cb.current = onBack;
  const block = opts?.block === undefined ? 'all' : opts.block;

  useEffect(() => {
    if (!open) return;
    const pop = pushOverlay(() => cb.current());
    const release = block ? acquireHomeBlock(block) : null;
    return () => { pop(); release?.(); };
  }, [open, block]);
}

/**
 * 遮罩「点空白处关闭」的统一写法：**在 click 时关闭**，并且要求按下也落在遮罩本身。
 *
 * 旧写法是 `onPointerDown` 就关 —— 弹层在手指还没抬起时就卸载了，同一次触摸剩下的
 * pointerup / click 落到下面的首页控件上（点击穿透的根因之一）。
 * 只判 click 的 target 也不够：在弹层里按下、拖到遮罩上松手，click 会派发到公共祖先
 * （也就是遮罩），所以再记一下按下的位置。
 */
export function useBackdropClose(onClose: () => void): {
  onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
  onClick: (e: ReactMouseEvent<HTMLElement>) => void;
} {
  const downOnBackdrop = useRef(false);
  const cb = useRef(onClose);
  cb.current = onClose;
  const onPointerDown = useCallback((e: ReactPointerEvent<HTMLElement>) => {
    downOnBackdrop.current = e.target === e.currentTarget;
  }, []);
  const onClick = useCallback((e: ReactMouseEvent<HTMLElement>) => {
    const ok = downOnBackdrop.current && e.target === e.currentTarget;
    downOnBackdrop.current = false;
    if (ok) cb.current();
  }, []);
  return { onPointerDown, onClick };
}
