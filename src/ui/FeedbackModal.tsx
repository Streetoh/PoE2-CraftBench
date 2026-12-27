import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useT } from '../i18n/useT';
import type { BaseItem, ClassData, CorruptedData, Item, Manifest, Phase2Data } from '../lib/data/types';
import {
  FEEDBACK_MAX_MESSAGE_LENGTH,
  FEEDBACK_MIN_MESSAGE_LENGTH,
  formatTechnicalContext,
  getRemainingCooldownMs,
  submitFeedback,
  validateFeedbackMessage,
  type FeedbackCategory,
  type FeedbackErrorCode,
  type FeedbackTechnicalContext,
} from '../lib/feedback';
import { exportItemToText } from '../lib/io/item-parser';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface FeedbackModalProps {
  manifest: Manifest | null;
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
  phase2Data: Phase2Data | null;
}

const CATEGORIES: Array<{
  id: FeedbackCategory;
  labelKey: `feedback.category.${FeedbackCategory}`;
}> = [
  { id: 'bug', labelKey: 'feedback.category.bug' },
  { id: 'import', labelKey: 'feedback.category.import' },
  { id: 'suggestion', labelKey: 'feedback.category.suggestion' },
  { id: 'other', labelKey: 'feedback.category.other' },
];

export function FeedbackModal({
  manifest,
  item,
  base,
  classData,
  corruptedData,
  phase2Data,
}: FeedbackModalProps) {
  const { t, langMode } = useT();
  const open = useUI((s) => s.feedbackOpen);
  const prefill = useUI((s) => s.feedbackPrefill);
  const setFeedbackOpen = useUI((s) => s.setFeedbackOpen);
  const activeThemeId = useBench((s) => s.settings.themeId);

  const [category, setCategory] = useState<FeedbackCategory>('bug');
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [includeTechData, setIncludeTechData] = useState(true);
  const [botcheck, setBotcheck] = useState(false);
  const [phase, setPhase] = useState<'form' | 'sending' | 'success'>('form');
  const [errorCode, setErrorCode] = useState<FeedbackErrorCode | null>(null);
  const [errorDetail, setErrorDetail] = useState<string>('');
  const [cooldownSec, setCooldownSec] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const syncCooldown = useCallback(() => {
    const ms = getRemainingCooldownMs();
    setCooldownSec(ms > 0 ? Math.ceil(ms / 1000) : 0);
  }, []);

  useEffect(() => {
    if (!open) return;
    setCategory(prefill?.category ?? 'bug');
    setIncludeTechData(true);
    setBotcheck(false);
    setPhase('form');
    setErrorCode(null);
    setErrorDetail('');
    syncCooldown();
    const timer = window.setTimeout(() => {
      textareaRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [open, prefill, syncCooldown]);

  useEffect(() => {
    if (!open || cooldownSec <= 0) return;
    const id = window.setInterval(() => {
      syncCooldown();
    }, 500);
    return () => window.clearInterval(id);
  }, [open, cooldownSec, syncCooldown]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFeedbackOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setFeedbackOpen]);

  const techContext: FeedbackTechnicalContext = useMemo(() => {
    const exportedItem =
      prefill?.itemText && prefill.itemText.trim().length > 0
        ? prefill.itemText.trim()
        : item && base && classData
          ? exportItemToText(item, base, classData, corruptedData, phase2Data, langMode)
          : null;

    return {
      repoePatch: manifest?.patch ?? null,
      lang: langMode,
      themeId: activeThemeId,
      baseName: base?.name.en ?? null,
      itemName: item?.name ?? null,
      ilvl: item?.ilvl ?? null,
      itemText: exportedItem,
      unresolvedLines: prefill?.unresolvedLines,
      diagnosticReport: prefill?.diagnosticReport ?? null,
    };
  }, [
    prefill,
    item,
    base,
    classData,
    corruptedData,
    phase2Data,
    langMode,
    manifest?.patch,
    activeThemeId,
  ]);

  const techPreviewText = useMemo(() => formatTechnicalContext(techContext), [techContext]);

  if (!open) return null;

  const trimmedLen = message.trim().length;
  const validation = validateFeedbackMessage(message);

  const resolveErrorText = (): string => {
    if (!errorCode) return '';
    switch (errorCode) {
      case 'empty':
        return t('feedback.error.empty');
      case 'too_short':
        return t('feedback.error.tooShort', { min: FEEDBACK_MIN_MESSAGE_LENGTH });
      case 'too_long':
        return t('feedback.error.tooLong', { max: FEEDBACK_MAX_MESSAGE_LENGTH });
      case 'cooldown':
        return t('feedback.error.cooldown', { seconds: Math.max(1, cooldownSec) });
      case 'timeout':
        return t('feedback.error.timeout');
      case 'api_error':
        return t('feedback.error.api', { detail: errorDetail || 'API' });
      case 'network_error':
      default:
        return t('feedback.error.network');
    }
  };

  const isRetryableError =
    errorCode === 'network_error' || errorCode === 'timeout' || errorCode === 'api_error';

  const doSubmit = async () => {
    if (phase === 'sending') return;

    const currentRemaining = getRemainingCooldownMs();
    if (currentRemaining > 0) {
      setCooldownSec(Math.ceil(currentRemaining / 1000));
      setErrorCode('cooldown');
      return;
    }

    const check = validateFeedbackMessage(message);
    if (!check.valid && check.errorCode) {
      setErrorCode(check.errorCode);
      textareaRef.current?.focus();
      return;
    }

    setErrorCode(null);
    setErrorDetail('');
    setPhase('sending');

    const res = await submitFeedback({
      category,
      message,
      contact,
      includeTechData,
      techContext,
      botcheck,
    });

    if (res.ok) {
      setMessage('');
      setContact('');
      setErrorCode(null);
      setErrorDetail('');
      setCooldownSec(Math.ceil(Math.max(0, res.cooldownUntil - Date.now()) / 1000));
      setPhase('success');
      return;
    }

    setPhase('form');
    setErrorCode(res.errorCode);
    setErrorDetail(res.errorDetail ?? '');
    if (res.remainingCooldownMs) {
      setCooldownSec(Math.ceil(res.remainingCooldownMs / 1000));
    }
  };

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void doSubmit();
  };

  const handleClose = () => {
    setFeedbackOpen(false);
  };

  return (
    <div
      className={styles.modalBackdrop}
      onClick={() => {
        if (phase !== 'sending') handleClose();
      }}
      role="presentation"
      data-feedback-backdrop="true"
    >
      <div
        className={styles.feedbackModalBox}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-modal-title"
        data-feedback-modal="true"
      >
        <div className={styles.feedbackAccentBar} aria-hidden="true" />

        <div className={styles.feedbackHeader}>
          <div className={styles.feedbackHeaderText}>
            <h2 id="feedback-modal-title" className={styles.feedbackTitle}>
              {t('feedback.title')}
            </h2>
            <p className={styles.feedbackSubtitle}>{t('feedback.subtitle')}</p>
          </div>
          <button
            type="button"
            className={styles.feedbackCloseBtn}
            onClick={handleClose}
            aria-label={t('feedback.close')}
            title={`${t('feedback.close')} (Esc)`}
            data-feedback-close="true"
          >
            ×
          </button>
        </div>

        {phase === 'success' ? (
          <div className={styles.feedbackSuccessView} role="status" data-feedback-success="true">
            <div className={styles.feedbackSuccessIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h3 className={styles.feedbackSuccessTitle}>{t('feedback.success.title')}</h3>
            <p className={styles.feedbackSuccessBody}>{t('feedback.success.body')}</p>
            <div className={styles.feedbackSuccessActions}>
              <button
                type="button"
                className={styles.feedbackSecondaryBtn}
                disabled={cooldownSec > 0}
                onClick={() => {
                  setPhase('form');
                  setErrorCode(null);
                  setErrorDetail('');
                }}
              >
                {cooldownSec > 0
                  ? t('feedback.cooldownBtn', { seconds: cooldownSec })
                  : t('feedback.success.sendAnother')}
              </button>
              <button
                type="button"
                className={styles.feedbackPrimaryBtn}
                onClick={handleClose}
              >
                {t('feedback.success.close')}
              </button>
            </div>
          </div>
        ) : (
          <form className={styles.feedbackForm} onSubmit={handleFormSubmit} noValidate>
            {/* Hidden anti-spam honeypot */}
            <input
              type="checkbox"
              name="botcheck"
              checked={botcheck}
              onChange={(e) => setBotcheck(e.target.checked)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className={styles.feedbackHoneypot}
            />

            {/* Category chips */}
            <div className={styles.feedbackField}>
              <span className={styles.feedbackLabel} id="feedback-category-label">
                {t('feedback.category.label')}
              </span>
              <div
                className={styles.feedbackCategoryRow}
                role="radiogroup"
                aria-labelledby="feedback-category-label"
              >
                {CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={phase === 'sending'}
                      data-feedback-category={cat.id}
                      className={`${styles.feedbackCategoryChip} ${active ? styles.feedbackCategoryChipActive : ''}`}
                      onClick={() => setCategory(cat.id)}
                    >
                      {t(cat.labelKey)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Message textarea */}
            <div className={styles.feedbackField}>
              <div className={styles.feedbackLabelRow}>
                <label htmlFor="feedback-message" className={styles.feedbackLabel}>
                  {t('feedback.message.label')}
                </label>
                <span
                  className={`${styles.feedbackCharCounter} ${
                    trimmedLen > 0 && trimmedLen < FEEDBACK_MIN_MESSAGE_LENGTH
                      ? styles.feedbackCharCounterWarn
                      : ''
                  }`}
                >
                  {trimmedLen < FEEDBACK_MIN_MESSAGE_LENGTH && (
                    <span className={styles.feedbackMinHint}>
                      {t('feedback.message.minHint', { min: FEEDBACK_MIN_MESSAGE_LENGTH })} ·{' '}
                    </span>
                  )}
                  {t('feedback.message.counter', {
                    count: message.length,
                    max: FEEDBACK_MAX_MESSAGE_LENGTH,
                  })}
                </span>
              </div>
              <textarea
                ref={textareaRef}
                id="feedback-message"
                className={styles.feedbackTextarea}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value);
                  if (errorCode === 'empty' || errorCode === 'too_short' || errorCode === 'too_long') {
                    setErrorCode(null);
                  }
                }}
                placeholder={t('feedback.message.placeholder')}
                rows={5}
                maxLength={FEEDBACK_MAX_MESSAGE_LENGTH}
                disabled={phase === 'sending'}
                data-feedback-textarea="true"
              />
            </div>

            {/* Optional contact input */}
            <div className={styles.feedbackField}>
              <label htmlFor="feedback-contact" className={styles.feedbackLabel}>
                {t('feedback.contact.label')}
              </label>
              <input
                id="feedback-contact"
                type="text"
                className={styles.feedbackInput}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder={t('feedback.contact.placeholder')}
                maxLength={160}
                disabled={phase === 'sending'}
                data-feedback-contact="true"
              />
            </div>

            {/* Technical details checkbox + transparent preview */}
            <div className={styles.feedbackTechBox}>
              <label className={styles.feedbackCheckboxRow}>
                <input
                  type="checkbox"
                  className={styles.feedbackCheckbox}
                  checked={includeTechData}
                  onChange={(e) => setIncludeTechData(e.target.checked)}
                  disabled={phase === 'sending'}
                  data-feedback-include-tech="true"
                />
                <span className={styles.feedbackCheckboxText}>
                  <strong>{t('feedback.tech.checkbox')}</strong>
                  <span className={styles.feedbackCheckboxHint}>{t('feedback.tech.hint')}</span>
                </span>
              </label>

              {includeTechData && (
                <details className={styles.feedbackTechDetails}>
                  <summary className={styles.feedbackTechSummary}>
                    {t('feedback.tech.previewToggle')}
                  </summary>
                  <pre className={styles.feedbackTechPre} data-feedback-tech-preview="true">
                    {techPreviewText}
                  </pre>
                </details>
              )}
            </div>

            {/* Error alert (preserves user message + retry action) */}
            {errorCode && (
              <div className={styles.feedbackErrorBox} role="alert" data-feedback-error="true">
                <span className={styles.feedbackErrorText}>{resolveErrorText()}</span>
                {isRetryableError && (
                  <button
                    type="button"
                    className={styles.feedbackRetryBtn}
                    onClick={() => void doSubmit()}
                    data-feedback-retry="true"
                  >
                    {t('feedback.retry')}
                  </button>
                )}
              </div>
            )}

            {/* Footer actions */}
            <div className={styles.feedbackFooter}>
              <button
                type="button"
                className={styles.feedbackSecondaryBtn}
                onClick={handleClose}
                disabled={phase === 'sending'}
              >
                {t('feedback.cancel')}
              </button>
              <button
                type="submit"
                className={styles.feedbackPrimaryBtn}
                disabled={phase === 'sending' || cooldownSec > 0 || !validation.valid}
                data-feedback-submit="true"
              >
                {phase === 'sending' ? (
                  <>
                    <span className={styles.feedbackSpinner} aria-hidden="true" />
                    {t('feedback.sending')}
                  </>
                ) : cooldownSec > 0 ? (
                  t('feedback.cooldownBtn', { seconds: cooldownSec })
                ) : (
                  t('feedback.submit')
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
