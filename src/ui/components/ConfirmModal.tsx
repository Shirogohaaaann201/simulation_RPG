import React, { useEffect } from 'react';

export interface ConfirmDetailLine {
  label: string;
  value: string;
  tone?: 'default' | 'good' | 'bad' | 'warn';
}

export interface ConfirmSpec {
  title: string;
  summary: string;
  details: ConfirmDetailLine[];
  warning?: string;
  confirmLabel?: string;
  tone?: 'default' | 'primary' | 'danger' | 'gold' | 'research' | 'ritual';
  onConfirm: () => void;
}

interface ConfirmModalProps {
  spec: ConfirmSpec;
  onCancel: () => void;
}

const TONE_BTN_CLASS: Record<NonNullable<ConfirmSpec['tone']>, string> = {
  default: 'btn-primary',
  primary: 'btn-primary',
  danger: 'btn-danger',
  gold: 'btn-gold',
  research: 'btn-research',
  ritual: 'btn-ritual',
};

const DETAIL_COLORS: Record<NonNullable<ConfirmDetailLine['tone']>, string> = {
  default: 'var(--text-main)',
  good: '#6ee7b7',
  bad: '#fda4af',
  warn: '#fcd34d',
};

export const ConfirmModal: React.FC<ConfirmModalProps> = ({ spec, onCancel }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        spec.onConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [spec, onCancel]);

  const btnClass = TONE_BTN_CLASS[spec.tone ?? 'primary'];

  return (
    <div className="modal-backdrop confirm-backdrop" onClick={onCancel}>
      <div
        className="modal-box confirm-box"
        role="dialog"
        aria-modal="true"
        aria-label={spec.title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header" style={{ marginBottom: 8 }}>
          <h2 style={{ fontSize: 15.5 }}>{spec.title}</h2>
          <button type="button" style={{ padding: '3px 8px', fontSize: 11 }} onClick={onCancel}>
            ✕
          </button>
        </div>

        <p style={{ margin: '0 0 10px', fontSize: 12.5, color: 'var(--text-main)', lineHeight: 1.5 }}>
          {spec.summary}
        </p>

        {spec.details.length > 0 && (
          <div className="confirm-details">
            {spec.details.map((d, i) => (
              <div key={i} className="confirm-detail-row">
                <span style={{ color: 'var(--text-muted)' }}>{d.label}</span>
                <strong style={{ color: DETAIL_COLORS[d.tone ?? 'default'] }}>{d.value}</strong>
              </div>
            ))}
          </div>
        )}

        {spec.warning && (
          <div className="confirm-warning">
            ⚠ {spec.warning}
          </div>
        )}

        <div className="confirm-actions">
          <button type="button" onClick={onCancel}>
            キャンセル
          </button>
          <button type="button" className={btnClass} autoFocus onClick={spec.onConfirm}>
            {spec.confirmLabel ?? '実行する'}
          </button>
        </div>
      </div>
    </div>
  );
};
