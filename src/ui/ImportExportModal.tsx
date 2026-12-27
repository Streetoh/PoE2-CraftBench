import { useEffect, useState } from 'react';
import { useT } from '../i18n/useT';
import type { BaseItem, ClassData, CorruptedData, Item, Manifest, Phase2Data } from '../lib/data/types';
import { loadAllBaseSummaries, loadClass } from '../lib/data/repository';
import {
  exportItemToText,
  findBaseFromPasteText,
  parseBenchProjectJson,
  parseItemTextWithData,
  serializeBenchProject,
  type ImportVerificationReport,
} from '../lib/io/item-parser';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface ImportExportModalProps {
  manifest: Manifest | null;
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
  phase2Data: Phase2Data | null;
  onImportedBase: (cls: ClassData) => void;
}

export function ImportExportModal({
  manifest,
  item,
  base,
  classData,
  corruptedData,
  phase2Data,
  onImportedBase,
}: ImportExportModalProps) {
  const { t } = useT();
  const open = useUI((s) => s.importExportOpen);
  const prefill = useUI((s) => s.importPrefillText);
  const preUnresolved = useUI((s) => s.importUnresolvedLines);
  const preVerification = useUI((s) => s.importVerification);
  const setOpen = useUI((s) => s.setImportExportOpen);
  const setFeedbackOpen = useUI((s) => s.setFeedbackOpen);
  const setCraftAdvisorOpen = useUI((s) => s.setCraftAdvisorOpen);
  const clearModHighlights = useUI((s) => s.clearModHighlights);

  const importParsedItem = useBench((s) => s.importParsedItem);
  const importProjectState = useBench((s) => s.importProjectState);
  const spent = useBench((s) => s.spent);
  const activeOmens = useBench((s) => s.activeOmens);
  const checkpoints = useBench((s) => s.checkpoints);

  const [tab, setTab] = useState<'import' | 'export'>('import');
  const [text, setText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [statusTone, setStatusTone] = useState<'ok' | 'warn'>('ok');
  const [unresolved, setUnresolved] = useState<string[]>([]);
  const [verification, setVerification] = useState<ImportVerificationReport | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  useEffect(() => {
    if (open) {
      setText(prefill || '');
      setUnresolved(preUnresolved || []);
      setVerification(preVerification ?? null);
      setStatusMsg('');
      setStatusTone('ok');
      setErrorMsg('');
      setCopiedKey('');
      if (prefill || preUnresolved.length > 0 || (preVerification && !preVerification.ok)) {
        setTab('import');
      }
    }
  }, [open, prefill, preUnresolved, preVerification]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  const handleParse = async (openAdvisorAfter = false) => {
    setErrorMsg('');
    setStatusMsg('');
    setStatusTone('ok');
    setUnresolved([]);
    setVerification(null);
    const trimmed = text.trim();
    if (!trimmed) {
      setErrorMsg(t('ie.errorEmpty'));
      return;
    }

    // Try JSON project import first
    if (trimmed.startsWith('{')) {
      const proj = parseBenchProjectJson(trimmed);
      if (proj.ok) {
        if (manifest) {
          const cls = await loadClass(proj.item.classSlug);
          onImportedBase(cls);
        }
        importProjectState(proj.item, proj.spent, proj.checkpoints as never);
        clearModHighlights();
        setOpen(false);
        if (openAdvisorAfter) setCraftAdvisorOpen(true, 'target');
        return;
      }
      setErrorMsg(proj.error);
      return;
    }

    try {
      const allBases = await loadAllBaseSummaries();
      const { base: matchedBase } = findBaseFromPasteText(
        trimmed,
        allBases.map((x) => x.base),
      );
      if (!matchedBase) {
        setErrorMsg(t('ie.errorNoBase'));
        return;
      }
      const cls = await loadClass(matchedBase.classSlug);
      const res = parseItemTextWithData(trimmed, matchedBase, cls, corruptedData, phase2Data);
      if (!res.ok || !res.item) {
        setErrorMsg(res.error ?? t('ie.errorParseFailed'));
        return;
      }
      onImportedBase(cls);
      importParsedItem(res.item, matchedBase.name.en);
      clearModHighlights();
      const ver = res.verification ?? null;
      const hasIssues = res.unresolvedLines.length > 0 || Boolean(ver && !ver.ok);
      setStatusTone(hasIssues ? 'warn' : 'ok');
      setStatusMsg(
        t(hasIssues ? 'ie.importPartial' : 'ie.importSuccess', {
          count: res.matchedCount,
          lang: res.detectedLang.toUpperCase(),
        }),
      );
      setUnresolved(res.unresolvedLines);
      setVerification(ver);
      if (openAdvisorAfter) {
        setOpen(false);
        setCraftAdvisorOpen(true, 'target');
      } else if (!hasIssues) {
        setOpen(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCopy = async (content: string, key: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadJson = () => {
    const json = serializeBenchProject({ item, spent, activeOmens, checkpoints });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `poe2-bench-${item?.classSlug ?? 'project'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReportImportIssue = () => {
    const pasted = text.trim();
    setOpen(false);
    setFeedbackOpen(true, {
      category: 'import',
      itemText: pasted,
      unresolvedLines: unresolved,
      diagnosticReport: verification?.diagnosticReport ?? null,
    });
  };

  const exportEn =
    item && base && classData
      ? exportItemToText(item, base, classData, corruptedData, phase2Data, 'en')
      : '';
  const exportEs =
    item && base && classData
      ? exportItemToText(item, base, classData, corruptedData, phase2Data, 'es')
      : '';
  const projectJson = serializeBenchProject({ item, spent, activeOmens, checkpoints });

  return (
    <div className={styles.modalBackdrop} onClick={() => setOpen(false)} role="presentation">
      <div
        className={`${styles.modalBox} ${styles.ieModalBox}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('ie.title')}
      >
        <div className={styles.modalHeader}>
          <h2>{t('ie.title')}</h2>
          <button type="button" className={styles.iconBtn} onClick={() => setOpen(false)}>
            {t('basePicker.close')}
          </button>
        </div>

        <div className={styles.modalTabs} role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'import'}
            className={`${styles.modalTab} ${tab === 'import' ? styles.modalTabActive : ''}`}
            onClick={() => setTab('import')}
          >
            {t('ie.tab.import')}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'export'}
            className={`${styles.modalTab} ${tab === 'export' ? styles.modalTabActive : ''}`}
            onClick={() => setTab('export')}
          >
            {t('ie.tab.export')}
          </button>
        </div>

        {tab === 'import' ? (
          <div className={styles.ieBody}>
            <p className={styles.ieHint}>{t('ie.importHint')}</p>
            <textarea
              className={styles.ieTextarea}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('ie.importPlaceholder')}
              rows={10}
              spellCheck={false}
            />
            {errorMsg && <div className={styles.ieError}>{errorMsg}</div>}
            {statusMsg && statusTone === 'ok' && (
              <div className={styles.ieSuccess}>{statusMsg}</div>
            )}
            {verification && !verification.ok && (
              <div className={styles.ieWarningBox} role="alert" data-import-verification-alert="true">
                <div className={styles.ieWarningHeader}>
                  <strong>{statusMsg || t('ie.verifyTitle')}</strong>
                  <div className={styles.ieWarningActions}>
                    <button
                      type="button"
                      className={styles.ieDiagBtn}
                      onClick={() => handleCopy(verification.diagnosticReport, 'diag')}
                      data-copy-diagnostic-btn="true"
                    >
                      {copiedKey === 'diag' ? t('ie.copied') : t('ie.copyDiagnostic')}
                    </button>
                    <button
                      type="button"
                      className={styles.ieReportBtn}
                      onClick={handleReportImportIssue}
                      data-report-import-issue-btn="true"
                    >
                      {t('ie.reportIssue')}
                    </button>
                  </div>
                </div>
                {verification.discrepancies.length > 0 && (
                  <ul className={styles.ieDiscrepancyList}>
                    {verification.discrepancies.map((d, idx) => (
                      <li key={idx}>
                        {t('ie.verifyRow', {
                          label: d.label,
                          expected: d.expected,
                          actual: d.actual,
                        })}
                      </li>
                    ))}
                  </ul>
                )}
                {verification.recommendAdvancedCopy && (
                  <div className={styles.ieCtrlCHint}>{t('ie.ctrlCHint')}</div>
                )}
              </div>
            )}
            {unresolved.length > 0 && (
              <div className={styles.ieUnresolvedBox}>
                <div className={styles.ieWarningHeader}>
                  <strong>{t('ie.unresolvedTitle')}</strong>
                  {!(verification && !verification.ok) && (
                    <button
                      type="button"
                      className={styles.ieReportBtn}
                      onClick={handleReportImportIssue}
                      data-report-import-issue-btn="true"
                    >
                      {t('ie.reportIssue')}
                    </button>
                  )}
                </div>
                <ul>
                  {unresolved.map((ln, i) => (
                    <li key={i}>{ln}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className={styles.ieFooter}>
              <button
                type="button"
                className={`${styles.iconBtn} ${styles.ieAdvisorBtn}`}
                data-import-and-plan-btn="true"
                onClick={() => void handleParse(true)}
              >
                <span>{t('ie.importAndPlanBtn')}</span>
                <span className={styles.advisorBetaBadge} data-advisor-beta-badge="import">
                  {t('advisor.beta.badge')}
                </span>
              </button>
              <button type="button" className={styles.primaryBtn} onClick={() => void handleParse(false)}>
                {t('ie.importBtn')}
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.ieBody}>
            <div className={styles.ieExportActions}>
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={!exportEn}
                onClick={() => handleCopy(exportEn, 'en')}
              >
                {copiedKey === 'en' ? t('ie.copied') : t('ie.exportCopyEn')}
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                disabled={!exportEs}
                onClick={() => handleCopy(exportEs, 'es')}
              >
                {copiedKey === 'es' ? t('ie.copied') : t('ie.exportCopyEs')}
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => handleCopy(projectJson, 'json')}
              >
                {copiedKey === 'json' ? t('ie.copied') : t('ie.exportJsonBtn')}
              </button>
              <button type="button" className={styles.iconBtn} onClick={handleDownloadJson}>
                {t('ie.downloadJsonBtn')}
              </button>
            </div>
            <textarea
              className={styles.ieTextarea}
              value={exportEn}
              readOnly
              rows={10}
              spellCheck={false}
            />
          </div>
        )}
      </div>
    </div>
  );
}
