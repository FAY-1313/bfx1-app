/**
 * 社区两道门（v3.66）
 *
 * 进门顺序由用户拍板（E）：**先连设备 → 再登录 → 才进社区**。
 *   - 未连设备：整页拦截，不渲染任何页签/上传键，也不发任何云请求（不缓存、不预加载）
 *   - 连上未登录：锁屏 —— 模糊的音色墙当背景，中间一张登录卡
 * 顺序不能反：先登录再要求连设备，会让「只想看看」的人白跑一次验证码。
 */
import React from 'react';
import { createPortal } from 'react-dom';
import { C, IconBluetooth, IconBack } from './parts';
import LoginForm from './LoginForm';
import type { Account } from '../../services/account';


export function ConnectGate({ onConnect, connecting, onClose, lang = 'zh' }: {
  onConnect: () => void;
  connecting?: boolean;
  onClose: () => void;
  /** ★ 2026-12-08（D-03）：补齐语言，原来这一页全部写死中文 */
  lang?: string;
}) {
  const zh = lang !== 'en';
  return (
    <div style={{ position: 'absolute', inset: 0, background: C.bg, display: 'flex', flexDirection: 'column', zIndex: 5 }}>
      <div style={{ height: 52, display: 'flex', alignItems: 'center', gap: 4, padding: '0 8px', flexShrink: 0 }}>
        <button onClick={onClose} aria-label={zh ? '返回' : 'Back'} style={{ width: 42, height: 42, borderRadius: 12, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <IconBack />
        </button>
        <span style={{ fontSize: 14, fontWeight: 750, color: C.text, fontFamily: C.font }}>{zh ? '音色社区' : 'TONE COMMUNITY'}</span>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 34px 60px' }}>
        <div style={{ position: 'relative', width: 108, height: 108, marginBottom: 26 }}>
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `1px solid ${C.brandLine}`, animation: 'cmPulse 2.4s ease-out infinite' }} />
          <div style={{ position: 'absolute', inset: 12, borderRadius: '50%', border: `1px solid ${C.brandLine}`, animation: 'cmPulse 2.4s ease-out infinite 0.7s' }} />
          <div style={{
            position: 'absolute', inset: 26, borderRadius: '50%', background: C.brandSoft,
            border: `1px solid ${C.brandLine}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <IconBluetooth size={30} />
          </div>
        </div>

        <div style={{ fontSize: 16, fontWeight: 800, color: C.text, fontFamily: C.font, marginBottom: 10, letterSpacing: '0.02em' }}>
          {zh ? '先连接 BFX1 设备' : 'Connect your BFX1 first'}
        </div>
        <div style={{ fontSize: 11.5, color: C.text3, fontFamily: C.font, lineHeight: 1.85, textAlign: 'center', maxWidth: 280 }}>
          {zh
            ? '社区里的音色要直接试给你的箱子听，所以要先连上设备。'
            : 'Community tones are auditioned straight on your amp, so a device has to be connected first.'}
          <br />
          {zh
            ? '未连接时社区不联网、不缓存任何数据。'
            : 'While disconnected, the community stays offline and caches nothing.'}
        </div>

        <button onClick={onConnect} disabled={connecting} style={{
          marginTop: 26, width: '100%', maxWidth: 280, height: 46, borderRadius: 13, cursor: connecting ? 'default' : 'pointer',
          background: connecting ? 'rgba(240,111,33,0.16)' : C.brand, border: 'none',
          color: connecting ? C.brand : '#3b281c', fontSize: 13, fontWeight: 800,
          fontFamily: C.font, letterSpacing: '0.06em',
        }}>{connecting ? (zh ? '正在连接…' : 'CONNECTING…') : (zh ? '连接设备' : 'CONNECT DEVICE')}</button>

        <button onClick={onClose} style={{
          marginTop: 12, height: 40, padding: '0 18px', borderRadius: 11, cursor: 'pointer',
          background: 'transparent', border: 'none', color: C.text3, fontSize: 11.5, fontWeight: 600, fontFamily: C.font,
        }}>{zh ? '先回音色页' : 'Back to tone page'}</button>
      </div>

      <style>{`@keyframes cmPulse{0%{transform:scale(.72);opacity:.9}70%{transform:scale(1.18);opacity:0}100%{opacity:0}}`}</style>
    </div>
  );
}

/**
 * 登录锁屏（v3.67）
 *
 * ★ 用户拍板「登录改为一步」：卡片本身就是表单（手机号 + 验证码 + 获取验证码 + 协议行），
 *   不再「只有一个手机号登录按钮 → 跳到账号面板再填一次」。
 *   旧链路还会让 CommunityPanel 卸载重挂 → 回来页签跳回「推荐」、滚动位置丢失。
 */
/**
 * ★ 2026-11-16（第三次）：社区锁屏与顶栏账号入口**共用同一个登录页**。
 *   以前两处各写一套容器：社区是整屏浮层、账号页是面板内嵌表单，观感和键盘行为都不一样。
 *   现在抽出 `LoginScreen`：
 *     · 社区锁屏 = LoginScreen（带模糊音色墙装饰，标题「音色社区」）
 *     · 顶栏账号 = LoginScreen（标题「账号」，无装饰）
 *   两处都用 portal + visualViewport 贴可视区，键盘弹出表现一致。
 */
export function LoginScreen({
  title, subtitle, onSuccess, onClose, lang = 'zh', decor = false,
}: {
  title: string;
  subtitle?: string;
  onSuccess: (acc: Account) => void;
  onClose: () => void;
  lang?: string;
  decor?: boolean;
}) {
  const cells = Array.from({ length: 12 }, (_, i) => i);
  /* ★★ 2026-11-17（v4.22 · 恢复原有状态）：不再用 visualViewport 动态贴合。
     键盘弹出时 vp.height 骤减 → 整页高度收缩 → 装饰/标题被挤压变形（用户报「遮挡非输入区」）。
     改回稳定的 fixed inset:0 覆盖（吃安全区），键盘弹出只让内部表单区可滚动，页面本身不收缩。 */
  /* ★ 2026-12-08（D-15）：遮罩改为 inset:0 铺满整屏、自带页面底色，安全区用内边距让出。
     以前是 top/bottom 直接缩进安全区 —— 刘海和 Home 指示条那两段露出的是下面首页的底色，
     与登录页（装饰渐变压暗后）不一致，上下各一条色带。 */
  const zh = lang !== 'en';
  const sTop = "var(--sa-top, 0px)";
  const overlay = (
    <div
      style={{
        position: 'fixed', inset: 0, boxSizing: 'border-box',
        paddingTop: sTop, paddingBottom: 'var(--sa-bottom, 0px)',
        paddingLeft: 'var(--sa-left, 0px)', paddingRight: 'var(--sa-right, 0px)',
        background: C.bg, display: 'flex', flexDirection: 'column',
        overflow: 'hidden', zIndex: 4000,
      }}
    >
      {decor && (
        <>
          {/* 装饰层是 absolute，相对遮罩的 padding box 定位 —— 渐变铺进安全区，音色墙让出刘海 */}
          <div style={{ position: 'absolute', top: `calc(${sTop} + 52px)`, left: 12, right: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, opacity: 0.16, filter: 'blur(7px)' }}>
            {cells.map((i) => (
              <div key={i} style={{
                height: 92, borderRadius: 14, border: `1px solid ${C.line2}`,
                background: `linear-gradient(150deg, hsl(${(i * 37) % 360} 42% 30%), hsl(${(i * 37) % 360} 36% 16%))`,
              }} />
            ))}
          </div>
          <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(180deg, rgba(11,13,17,0.55), ${C.bg} 52%)` }} />
        </>
      )}

      <div style={{ position: 'relative', height: 52, display: 'flex', alignItems: 'center', gap: 4, padding: '0 8px', flexShrink: 0 }}>
        <button onClick={onClose} aria-label={zh ? '返回' : 'Back'} style={{ width: 42, height: 42, borderRadius: 12, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <IconBack />
        </button>
        <span style={{ fontSize: 14, fontWeight: 750, color: C.text, fontFamily: C.font }}>{title}</span>
      </div>

      {/* ★ 从顶部排 + 可滚动：键盘弹出时输入框永远在可视区内，不会被盖住 */}
      <div
        style={{
          position: 'relative', flex: 1, minHeight: 0,
          display: 'flex', flexDirection: 'column', justifyContent: 'flex-start',
          /* ★ 2026-11-17：安全区由外层遮罩统一让出（2026-12-08 起是遮罩的 padding），
             这里不再叠加 env()，否则键盘/底部会多留一倍空白。 */
          padding: '8px 20px 24px',
          overflowY: 'auto', WebkitOverflowScrolling: 'touch',
        }}
        className="no-scrollbar"
      >
        <LoginForm
          variant="card"
          lang={lang}
          subtitle={subtitle}
          onSuccess={onSuccess}
          onCancel={onClose}
        />
      </div>
    </div>
  );
  /* portal 到 body：不再受社区面板/底部 tab 栏的布局影响 */
  return typeof document !== 'undefined' ? createPortal(overlay, document.body) : overlay;
}

export function LoginLock({ onLoggedIn, onClose, lang = 'zh' }: { onLoggedIn: () => void; onClose: () => void; lang?: string }) {
  return (
    <LoginScreen
      title={lang === 'en' ? 'TONE COMMUNITY' : '音色社区'}
      decor
      lang={lang}
      subtitle={lang === 'en'
        ? 'Browsing, trying, saving and uploading all need an account. Username + password, synced to the cloud.'
        : '浏览、试用、收藏和上传都需要账号。用户名 + 密码登录，作品存云端。'}
      onSuccess={onLoggedIn}
      onClose={onClose}
    />
  );
}
