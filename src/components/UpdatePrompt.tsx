/**
 * 新版本提示弹窗（★ 2026-12-08）。自己负责检测，挂一次即可；没有新版本时什么都不渲染。
 * 检测与云端表结构见 services/appUpdate.ts。
 */
import React, { useEffect, useState } from 'react';
import { useOverlay } from '../hooks/useOverlay';
import { SURF, TXT, LINE, BRAND } from '../ui2/tokens';
import { checkAppUpdate, skipUpdate, openUpdate, type UpdateInfo } from '../services/appUpdate';

/** 启动后延迟这么久再查：让出首屏和蓝牙自动回连 */
const CHECK_DELAY_MS = 4000;

const UpdatePrompt: React.FC<{ lang: 'zh' | 'en' }> = ({ lang }) => {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const zh = lang === 'zh';

  useEffect(() => {
    let alive = true;
    const t = window.setTimeout(() => {
      checkAppUpdate().then((r) => { if (alive && r) setInfo(r); });
    }, CHECK_DELAY_MS);
    return () => { alive = false; window.clearTimeout(t); };
  }, []);

  /* ★ 2026-12-08：接入弹层栈。普通更新：安卓返回键 = 「稍后」；
     强制更新：这一层不吃返回键（返回 false），交给主壳弹「退出」框 —— 用户至少能退出 App。
     打开期间顺带屏蔽首页（以前只靠遮罩挡）。 */
  useOverlay(!!info, () => {
    if (!info || info.force) return false;
    skipUpdate(info);
    setInfo(null);
  });

  if (!info) return null;

  const notes = (zh ? info.notes : (info.notesEn || info.notes)).trim();
  const later = () => { skipUpdate(info); setInfo(null); };
  /* 强制更新：点了之后弹窗不关，用户装完新包自然就没了 */
  const go = () => { openUpdate(info); if (!info.force) setInfo(null); };

  const btn: React.CSSProperties = {
    flex: 1, minHeight: 44, borderRadius: 10, fontSize: 14, fontWeight: 600,
    cursor: 'pointer', fontFamily: 'inherit',
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={zh ? '发现新版本' : 'Update available'}
      style={{
        position: 'fixed', inset: 0, zIndex: 9000, display: 'flex',
        alignItems: 'center', justifyContent: 'center', padding: 24,
        background: 'rgba(0,0,0,0.62)',
      }}
    >
      <div style={{
        width: '100%', maxWidth: 340, background: SURF.panel, borderRadius: 14,
        border: `1px solid ${LINE.base}`, padding: '20px 18px 16px',
        boxShadow: '0 18px 48px rgba(0,0,0,0.5)',
      }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: TXT.main }}>
          {zh ? '发现新版本' : 'Update available'}
          {info.version && <span style={{ color: BRAND, marginLeft: 8 }}>v{info.version}</span>}
        </div>
        {notes && (
          <div style={{
            marginTop: 12, fontSize: 13, lineHeight: 1.6, color: TXT.sub,
            whiteSpace: 'pre-wrap', maxHeight: 220, overflowY: 'auto',
          }}>{notes}</div>
        )}
        <div style={{ marginTop: 10, fontSize: 11, lineHeight: 1.5, color: TXT.weak }}>
          {info.platform === 'ios'
            ? (zh ? '将跳转到 TestFlight / App Store 完成更新。' : 'You will be taken to TestFlight / App Store.')
            : (zh ? '将用浏览器下载安装包，下载完成后点开即可安装。' : 'The installer downloads in your browser; open it to install.')}
        </div>
        <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
          {!info.force && (
            <button type="button" onClick={later} style={{
              ...btn, background: 'transparent', color: TXT.sub, border: `1px solid ${LINE.base}`,
            }}>{zh ? '稍后' : 'Later'}</button>
          )}
          <button type="button" onClick={go} style={{
            ...btn, background: BRAND, color: '#fff', border: 'none',
          }}>{zh ? '立即更新' : 'Update'}</button>
        </div>
      </div>
    </div>
  );
};

export default UpdatePrompt;
