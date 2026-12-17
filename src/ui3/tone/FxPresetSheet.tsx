import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBackdropClose, useOverlay } from '../../hooks/useOverlay';
import type { FxPreset } from '../../data/_def/fxPresets';
import { t3 } from './toneI18n';
import type { Lang } from '../../i18n';

export interface FxPresetSheetProps {
  open: boolean;
  lang: Lang;
  title: string;
  presets: FxPreset[];
  selected: number;
  onSelect: (index: number) => void;
  onClose: () => void;
}

/** 时间类效果器的预设弹层：与型号弹层同一套底部 sheet，不显示搜索框。 */
export default function FxPresetSheet({
  open, lang, title, presets, selected, onSelect, onClose,
}: FxPresetSheetProps) {
  /* ★ 2026-12-08：统一接入弹层栈 —— 安卓返回键先关弹层；打开期间屏蔽首页；
     遮罩改为 click 关闭（旧写法按下即关，同一次触摸的后半段会落到首页开关上）。 */
  useOverlay(open, onClose);
  const backdrop = useBackdropClose(onClose);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="t3sheet-backdrop" {...backdrop}>
      <section className="t3sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="t3sheet-grip" aria-hidden="true" />
        <header className="t3sheet-head">
          <div>
            <h2>{title}</h2>
            <p>{lang === 'en' ? `${presets.length} PRESETS` : `${presets.length} 个预设`}</p>
          </div>
          <button type="button" className="t3sheet-close" onClick={onClose} aria-label={t3(lang, 'close')}>×</button>
        </header>
        <div className="t3sheet-list">
          {presets.map((preset, i) => (
            <button
              key={preset.key}
              type="button"
              className={`t3row${i === selected ? ' on' : ''}`}
              onClick={() => onSelect(i)}
            >
              <span className="t3row-main">
                <b>{preset.name}</b>
                <em>{preset.desc}</em>
              </span>
              <span className="t3row-check" aria-hidden="true">{i === selected ? '✓' : ''}</span>
            </button>
          ))}
        </div>
      </section>
    </div>,
    document.body,
  );
}
