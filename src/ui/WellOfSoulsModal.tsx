import { useEffect, useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import type { BaseItem, ClassData, Item, ModDef, Phase2Data } from '../lib/data/types';
import type { CraftContext } from '../lib/engine/currency';
import { computeWellOfSoulsPool, type WellPoolEntry } from '../lib/engine/leagues';
import { renderModLinesWithRanges, renderModRangeText } from '../lib/i18n-data/render';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface WellOfSoulsModalProps {
  item: Item | null;
  base: BaseItem | null;
  phase2: Phase2Data | null;
  classData: ClassData | null;
  ctx: CraftContext | null;
  onRerollEchoes: () => void;
  onChooseOption: (index: number) => void;
}

function fmtPoolPct(p: number): string {
  const v = p * 100;
  if (v >= 10) return `${v.toFixed(1)}%`;
  if (v >= 1) return `${v.toFixed(2)}%`;
  return `${v.toFixed(2)}%`;
}

export function WellOfSoulsModal({
  item,
  base,
  phase2,
  classData,
  ctx,
  onRerollEchoes,
  onChooseOption,
}: WellOfSoulsModalProps) {
  const { t, dataLang } = useT();
  const open = useUI((s) => s.wellOfSoulsOpen);
  const setOpen = useUI((s) => s.setWellOfSoulsOpen);
  const dispatchTutorial = useUI((s) => s.dispatchTutorial);

  const [showFullPool, setShowFullPool] = useState(false);
  const [poolQuery, setPoolQuery] = useState('');
  const [poolSide, setPoolSide] = useState<'all' | 'prefix' | 'suffix'>('all');
  const [showBlocked, setShowBlocked] = useState(false);

  useEffect(() => {
    if (!open) {
      setShowFullPool(false);
      setPoolQuery('');
      setPoolSide('all');
      setShowBlocked(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const pending = item?.pendingDesecration ?? null;

  const allMods: Record<string, ModDef> = useMemo(
    () => ({
      ...(classData?.mods ?? {}),
      ...(phase2?.desecratedMods ?? {}),
      ...(phase2?.conquerorsMods ?? {}),
      ...(phase2?.essenceSpecialMods ?? {}),
    }),
    [classData, phase2],
  );

  const statsIndex = useMemo(() => {
    const primary = classData ? (dataLang === 'es' ? classData.statsEs : classData.statsEn) : {};
    const merged = { ...primary };
    if (phase2) {
      const p2s = dataLang === 'es' ? phase2.statsEs : phase2.statsEn;
      for (const [k, v] of Object.entries(p2s)) {
        if (!(k in merged)) merged[k] = v;
      }
    }
    return merged;
  }, [classData, phase2, dataLang]);

  const bone = useMemo(
    () => (pending && phase2 ? phase2.leagueItems.find((li) => li.key === pending.boneKey) ?? null : null),
    [pending, phase2],
  );

  const fullPool = useMemo(() => {
    if (!item || !base || !ctx || !pending) return null;
    return computeWellOfSoulsPool(item, bone, ctx, pending.omensUsed, { ignoreSideFull: false });
  }, [item, base, ctx, bone, pending]);

  const filteredPoolEntries = useMemo(() => {
    if (!fullPool) return { prefixes: [] as WellPoolEntry[], suffixes: [] as WellPoolEntry[] };
    const q = poolQuery.trim().toLowerCase();
    const source = showBlocked ? fullPool.entries : fullPool.eligible;
    const filtered = source.filter((e) => {
      if (poolSide !== 'all' && e.side !== poolSide) return false;
      if (!q) return true;
      const txtEn = (e.mod.text.en || '').toLowerCase();
      const txtEs = (e.mod.text.es || '').toLowerCase();
      const nameEn = (e.mod.name.en || '').toLowerCase();
      const nameEs = (e.mod.name.es || '').toLowerCase();
      return txtEn.includes(q) || txtEs.includes(q) || nameEn.includes(q) || nameEs.includes(q) || e.mod.family.toLowerCase().includes(q);
    });
    return {
      prefixes: filtered.filter((e) => e.side === 'prefix'),
      suffixes: filtered.filter((e) => e.side === 'suffix'),
    };
  }, [fullPool, poolQuery, poolSide, showBlocked]);

  if (!open || !pending || !phase2 || !item) return null;

  // Detect any existing non-fractured Desecrated modifier that will be replaced on selection
  const existingDesecrated =
    [...item.prefixes, ...item.suffixes].find((r) => r.desecrated && !r.fractured) ?? null;

  const formatModLabel = (modId: string, values: number[]): string => {
    const def = allMods[modId];
    if (!def) return modId;
    return renderModLinesWithRanges({ values }, def, dataLang, statsIndex).join(' / ');
  };

  const existingDesLabel = existingDesecrated
    ? formatModLabel(existingDesecrated.modId, existingDesecrated.values)
    : null;
  const removedOnApplyLabel = pending.removedRecord
    ? formatModLabel(pending.removedRecord.modId, pending.removedRecord.values)
    : null;

  const formatBlockReason = (entry: WellPoolEntry): string => {
    switch (entry.blockReason) {
      case 'ilvl':
        return t('well.pool.blocked.ilvl', { ilvl: entry.requiredIlvl ?? entry.mod.reqLevel });
      case 'minModLevel':
        return t('well.pool.blocked.minModLevel');
      case 'group':
        return t('well.pool.blocked.group');
      case 'sideFull':
        return t('well.pool.blocked.sideFull');
      case 'omenSide':
        return t('well.pool.blocked.omenSide');
      case 'omenLich':
        return t('well.pool.blocked.omenLich');
      default:
        return '';
    }
  };

  const renderPoolSection = (title: string, entries: WellPoolEntry[]) => {
    if (entries.length === 0) return null;
    return (
      <div className={styles.wellPoolSection}>
        <h4 className={styles.wellPoolSectionTitle}>
          {title} <span>({entries.length})</span>
        </h4>
        <div className={styles.wellPoolRows}>
          {entries.map((entry) => (
            <div
              key={`${entry.source}:${entry.mod.id}`}
              className={`${styles.wellPoolRow} ${!entry.eligible ? styles.wellPoolRowBlocked : ''}`}
              data-well-pool-row={entry.mod.id}
            >
              <div className={styles.wellPoolRowMain}>
                <span className={styles.wellPoolText}>{renderModRangeText(entry.mod, dataLang)}</span>
                {!entry.eligible && entry.blockReason && (
                  <span className={styles.wellPoolBlockedReason}>{formatBlockReason(entry)}</span>
                )}
              </div>
              <div className={styles.wellPoolRowMeta}>
                {entry.source === 'abyssal' ? (
                  <span className={styles.wellAbyssBadge}>{t('well.pool.abyssTag')}</span>
                ) : (
                  <span className={styles.wellPoolTier}>
                    {entry.tier ? t('card.mod.tier', { tier: entry.tier }) : 'T?'}
                  </span>
                )}
                <span className={styles.wellPoolIlvl}>
                  {t('card.mod.ilvl', { ilvl: entry.mod.reqLevel })}
                </span>
                <span className={styles.wellPoolProb}>
                  {entry.eligible ? fmtPoolPct(entry.probability) : '—'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className={styles.modalBackdrop} onClick={() => setOpen(false)} role="presentation">
      <div
        className={`${styles.modalBox} ${styles.wellModalBox}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('well.title')}
        data-tutorial-target="well-modal"
      >
        <div className={styles.modalHeader}>
          <h2>{t('well.title')}</h2>
          <div className={styles.wellHeaderActions}>
            {fullPool && (
              <button
                type="button"
                className={`${styles.wellPoolToggleBtn} ${showFullPool ? styles.wellPoolToggleBtnActive : ''}`}
                data-well-full-pool-btn="true"
                data-tutorial-target="well-full-pool"
                aria-expanded={showFullPool}
                onClick={() => {
                  const next = !showFullPool;
                  setShowFullPool(next);
                  dispatchTutorial({ type: next ? 'WELL_POOL_OPENED' : 'WELL_POOL_CLOSED' });
                }}
              >
                {showFullPool
                  ? t('well.pool.hideBtn', { count: fullPool.eligibleCount })
                  : t('well.pool.toggleBtn', { count: fullPool.eligibleCount })}
              </button>
            )}
            <button type="button" className={styles.iconBtn} onClick={() => setOpen(false)}>
              {t('basePicker.close')}
            </button>
          </div>
        </div>

        {(existingDesLabel || removedOnApplyLabel) && (
          <div className={styles.wellWarnBanner} role="alert" data-well-replace-banner="true">
            {existingDesLabel && (
              <div>⚠ {t('well.warn.willOverwriteDes', { mod: existingDesLabel })}</div>
            )}
            {removedOnApplyLabel && (
              <div>⚠ {t('well.warn.removedOnApply', { mod: removedOnApplyLabel })}</div>
            )}
          </div>
        )}

        <p className={styles.wellHint}>{t('well.hint')}</p>

        <div className={styles.wellOptionsGrid} data-well-options-grid="true" data-tutorial-target="well-options">
          {pending.options.map((opt, idx) => {
            const def = allMods[opt.modId];
            const lines = def
              ? renderModLinesWithRanges({ values: opt.values }, def, dataLang, statsIndex)
              : [opt.modId];
            const isAbyssal = Boolean(phase2.desecratedMods[opt.modId]);
            const willReplaceExisting = Boolean(existingDesLabel);
            const shortReplaceName = existingDesLabel
              ? existingDesLabel.length > 34
                ? `${existingDesLabel.slice(0, 32)}…`
                : existingDesLabel
              : '';

            return (
              <button
                key={`${opt.modId}-${idx}`}
                type="button"
                data-well-option-index={idx}
                className={`${styles.wellOptionCard} ${
                  willReplaceExisting ? styles.wellOptionCardWarn : ''
                }`}
                onClick={() => {
                  onChooseOption(idx);
                  setOpen(false);
                }}
              >
                <div className={styles.wellOptionTop}>
                  <span className={styles.wellSideTag}>
                    {opt.side === 'prefix' ? t('card.col.prefix') : t('card.col.suffix')}
                    {isAbyssal ? ` · ${t('well.pool.abyssTag')}` : ''}
                  </span>
                  {def && (
                    <span className={styles.poe2IlvlMini}>
                      {t('card.mod.ilvl', { ilvl: def.reqLevel })}
                    </span>
                  )}
                </div>
                <div className={styles.wellOptionText}>
                  {lines.map((ln, li) => (
                    <div key={li}>{ln}</div>
                  ))}
                </div>
                {willReplaceExisting && existingDesLabel && (
                  <div className={styles.wellCardWarn} data-well-card-warn="true">
                    ⚠ {t('well.warn.cardReplace', { mod: existingDesLabel })}
                  </div>
                )}
                {!willReplaceExisting && removedOnApplyLabel && (
                  <div className={styles.wellCardWarnSub}>
                    {t('well.warn.cardSideNote', { mod: removedOnApplyLabel })}
                  </div>
                )}
                <div
                  className={
                    willReplaceExisting ? styles.wellOptionReplaceBtn : styles.wellOptionAction
                  }
                >
                  {willReplaceExisting
                    ? `${t('well.replaceBtn', { mod: shortReplaceName })} →`
                    : `${t('well.choose')} →`}
                </div>
              </button>
            );
          })}
        </div>

        {pending.canRerollEchoes && !pending.echoesUsed && (
          <div className={styles.wellFooter}>
            <button type="button" className={styles.primaryBtn} onClick={onRerollEchoes}>
              ⟳ {t('well.rerollEchoes')}
            </button>
          </div>
        )}

        {showFullPool && fullPool && (
          <div
            className={styles.wellPoolPanel}
            data-well-full-pool-panel="true"
            data-tutorial-target="well-full-pool-panel"
          >
            <div className={styles.wellPoolControls}>
              <input
                type="text"
                className={styles.wellPoolSearch}
                data-well-pool-search="true"
                placeholder={t('well.pool.search')}
                value={poolQuery}
                onChange={(e) => setPoolQuery(e.target.value)}
              />
              <div className={styles.wellPoolTabs} role="group">
                <button
                  type="button"
                  className={`${styles.filterChipSmall} ${poolSide === 'all' ? styles.filterChipActive : ''}`}
                  onClick={() => setPoolSide('all')}
                >
                  {t('well.pool.all')} ({fullPool.eligibleCount})
                </button>
                <button
                  type="button"
                  className={`${styles.filterChipSmall} ${poolSide === 'prefix' ? styles.filterChipActive : ''}`}
                  onClick={() => setPoolSide('prefix')}
                >
                  {t('well.pool.prefixes')} ({fullPool.prefixEligibleCount})
                </button>
                <button
                  type="button"
                  className={`${styles.filterChipSmall} ${poolSide === 'suffix' ? styles.filterChipActive : ''}`}
                  onClick={() => setPoolSide('suffix')}
                >
                  {t('well.pool.suffixes')} ({fullPool.suffixEligibleCount})
                </button>
              </div>
              <label className={styles.wellPoolBlockedToggle}>
                <input
                  type="checkbox"
                  checked={showBlocked}
                  data-well-pool-blocked-toggle="true"
                  onChange={(e) => setShowBlocked(e.target.checked)}
                />
                <span>{t('well.pool.showBlocked', { count: fullPool.blocked.length })}</span>
              </label>
            </div>

            <div className={styles.wellPoolList}>
              {filteredPoolEntries.prefixes.length === 0 &&
              filteredPoolEntries.suffixes.length === 0 ? (
                <div className={styles.wellPoolEmpty}>{t('well.pool.empty')}</div>
              ) : (
                <>
                  {renderPoolSection(t('well.pool.prefixes'), filteredPoolEntries.prefixes)}
                  {renderPoolSection(t('well.pool.suffixes'), filteredPoolEntries.suffixes)}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
