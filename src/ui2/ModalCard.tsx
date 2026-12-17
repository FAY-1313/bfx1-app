/**
 * ══════════════════════════════════════════════════════════════════════════
 * 通用弹窗卡片（2026-11-05 用户拍板「统一整改」）
 *
 * 解决两类现场问题：
 *   ① 卡片 `maxHeight:100%` + `overflow:hidden`，但中间内容区没有滚动 —— 小屏 /
 *      系统字体放大时内容被裁掉，用户看到"显示不全"（我的音色库、预设库都是这个结构）。
 *   ② Android 15+ 强制 edge-to-edge，弹窗贴边时被状态栏/导航栏压住。
 *
 * 约定：
 *   · ModalCard   —— 遮罩 + 卡片（限高、圆角裁切、纵向 flex）
 *   · ModalBody   —— **唯一**可滚动区（flex:1 + minHeight:0 + overflowY:auto）
 *   · ModalFooter —— 固定在卡片底部（flexShrink:0）
 * 任何新弹窗都按这三段拼，不允许再自绘"整块 overflow:hidden"的卡片。
 */
import type { CSSProperties, ReactNode } from 'react';

export interface ModalCardProps {
  children: ReactNode;
  /** 遮罩层 z-index（默认 60） */
  zIndex?: number;
  /** 卡片最大宽度（默认 520） */
  maxWidth?: number;
  background?: string;
  borderColor?: string;
  /** 遮罩额外样式（如自定义底色） */
  overlayStyle?: CSSProperties;
  /** 卡片额外样式 */
  cardStyle?: CSSProperties;
  /** ★ 2026-12-02：贴在卡片正上方、遮罩之内的浮动内容（如预设库的 TONE3000 入口）。
   *  跟着卡片一起居中，永远落在顶栏下面，不会盖住顶栏的按钮。 */
  above?: ReactNode;
}

export function ModalCard({
  children,
  zIndex = 60,
  maxWidth = 520,
  background = '#242933',
  borderColor = '#454b55',
  overlayStyle,
  cardStyle,
  above,
}: ModalCardProps) {
  const card = (
    <div
      style={{
        position: 'relative',
        width: '100%', maxWidth, maxHeight: '100%',
        borderRadius: 16, overflow: 'hidden',
        background, border: `1px solid ${borderColor}`,
        boxShadow: '0 18px 44px rgba(0,0,0,0.62)',
        display: 'flex', flexDirection: 'column',
        ...(above ? { flex: '0 1 auto', minHeight: 0 } : null),
        ...cardStyle,
      }}
    >
      {children}
    </div>
  );
  return (
    <div
      style={{
        position: 'absolute', inset: 0, zIndex,
        background: 'rgba(8,10,14,0.78)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        /* ★ 2026-12-08：固定 10px。这个遮罩是 absolute 的、活在 #root 的安全区 padding **之内**，
           以前这里又用 env(safe-area-inset-*) 再让一次 —— 带刘海 / Home 条的 iPhone 上
           面板上下各白白少掉 59 / 34px，内容被迫滚动。 */
        padding: 10,
        ...overlayStyle,
      }}
    >
      {above ? (
        <div style={{
          width: '100%', maxWidth, maxHeight: '100%',
          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
        }}>
          <div style={{ flexShrink: 0 }}>{above}</div>
          {card}
        </div>
      ) : card}
    </div>
  );
}

/** 卡片内唯一可滚动区：内容超长时在这里滚，绝不裁切 */
export function ModalBody({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div
      /* bfx-modal-body：子元素一律不压缩（index.css）。内容放不下时应当滚动，
         而不是把「上一组」之类的按钮压扁到 25px 高。 */
      className="no-scrollbar bfx-modal-body"
      style={{
        flex: 1, minHeight: 0,
        overflowY: 'auto', overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** 卡片底部固定区（按钮永远可见） */
export function ModalFooter({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ flexShrink: 0, ...style }}>{children}</div>;
}
