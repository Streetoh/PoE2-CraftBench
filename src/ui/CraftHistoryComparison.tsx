import { useEffect, useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import type {
  AugmentMeta,
  BaseItem,
  ClassData,
  CorruptedData,
  Item,
  Phase2Data,
} from '../lib/data/types';
import { renderModLinesWithRanges } from '../lib/i18n-data/render';
import { useBench } from '../store/useBench';
import { computeItemDiff, type ModDiffEntry } from '../features/comparison/diffItems';
import styles from './ui.module.css';

interface CraftHistoryComparisonProps {
  open: boolean;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
  phase2: Phase2Data | null;
  onClose: () => void;
}

type ViewMode = 'side-by-side' | 'curtain';

export function CraftHistoryComparison({
  open,
  base,
  classData,
  corruptedData,
  phase2,
  onClose,
}: CraftHistoryComparisonProps) {
  const { t, dataLang } = useT();
  const history = useBench((s) => s.history);
  const historyEntries = useBench((s) => s.historyEntries);
  const cursor = useBench((s) => s.cursor);

  const [mode, setMode] = useState<ViewMode>('side-by-side');
  const [curtainPct, setCurtainPct] = useState(50);
  const [beforeIdx, setBeforeIdx] = useState(0);
  const [afterIdx, setAfterIdx] = useState(0);

  // Sync default indices whenever opened or cursor moves
  useEffect(() => {
    if (!open || history.length < 2) return;
    if (cursor > 0) {
      setBeforeIdx(cursor - 1);
      setAfterIdx(cursor);
    } else {
      setBeforeIdx(0);
      setAfterIdx(Math.min(1, history.length - 1));
    }
  }, [open, cursor, history.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const allMods = useMemo(
    () => ({
      ...(classData?.implicitMods ?? {}),
      ...(classData?.mods ?? {}),
      ...(corruptedData?.mods ?? {}),
      ...(phase2?.desecratedMods ?? {}),
      ...(phase2?.conquerorsMods ?? {}),
      ...(phase2?.essenceSpecialMods ?? {}),
    }),
    [classData, corruptedData, phase2],
  );

  const statsIndex = useMemo(
    () => ({
      ...(phase2 ? (dataLang === 'es' ? phase2.statsEs : phase2.statsEn) : {}),
      ...(corruptedData ? (dataLang === 'es' ? corruptedData.statsEs : corruptedData.statsEn) : {}),
      ...(classData ? (dataLang === 'es' ? classData.statsEs : classData.statsEn) : {}),
    }),
    [phase2, corruptedData, classData, dataLang],
  );

  const augmentsById = useMemo(() => {
    const m = new Map<string, AugmentMeta>();
    for (const a of phase2?.augments ?? []) m.set(a.id, a);
    return m;
  }, [phase2]);

  const beforeItem: Item | undefined = history[beforeIdx];
  const afterItem: Item | undefined = history[afterIdx];

  const diff = useMemo(() => {
    if (!beforeItem || !afterItem || !base || !classData) return null;
    return computeItemDiff(beforeItem, afterItem, base, classData.mods, allMods, augmentsById);
  }, [beforeItem, afterItem, base, classData, allMods, augmentsById]);

  if (!open || !diff || !beforeItem || !afterItem || !base || !classData) return null;

  const fmtRoll = (modId: string, values: number[]) => {
    const def = allMods[modId];
    if (!def) return modId;
    return renderModLinesWithRanges({ values }, def, dataLang, statsIndex).join(' / ');
  };

  const stepLabel = (idx: number) => {
    const entry = historyEntries[idx];
    const step = entry?.step ?? idx;
    const tag = entry?.currencyKey ?? entry?.kind ?? '';
    return `${t('compare.stepLabel', { step })}${tag ? ` · ${tag}` : ''}`;
  };

  const renderModColumn = (side: 'before' | 'after', entries: ModDiffEntry[]) => {
    const visible =
      side === 'before'
        ? entries.filter((e) => e.status !== 'added')
        : entries;

    if (visible.length === 0) {
      return <div className={styles.compareEmptyMods}>{t('compare.noMods')}</div>;
    }

    return visible.map((e) => {
      const roll = side === 'before' ? e.beforeRoll : (e.afterRoll ?? e.beforeRoll);
      if (!roll) return null;
      const isAdded = side === 'after' && e.status === 'added';
      const isRemoved = side === 'after' && e.status === 'removed';
      const isRerolled = e.status === 'rerolled';
      const rowCls = [
        styles.compareModRow,
        isAdded ? styles.compareModAdded : '',
        isRemoved ? styles.compareModRemoved : '',
        isRerolled && side === 'after' ? styles.compareModRerolled : '',
      ]
        .filter(Boolean)
        .join(' ');

      return (
        <div key={`${side}-${e.uid}`} className={rowCls} data-diff-status={e.status}>
          <div className={styles.compareModMain}>
            <span className={styles.compareModText}>{fmtRoll(e.modId, roll.values)}</span>
            {side === 'after' && isRerolled && e.beforeRoll && (
              <span className={styles.compareRerollFrom}>
                ({e.beforeRoll.values.join('/')} → {roll.values.join('/')})
              </span>
            )}
          </div>
          <div className={styles.compareModMeta}>
            {e.tier !== undefined && <span className={styles.compareTier}>T{e.tier}</span>}
            {isAdded && <span className={styles.compareChipAdded}>{t('compare.modAdded')}</span>}
            {isRemoved && <span className={styles.compareChipRemoved}>{t('compare.modRemoved')}</span>}
            {isRerolled && side === 'after' && (
              <span className={styles.compareChipRerolled}>{t('compare.modRerolled')}</span>
            )}
          </div>
        </div>
      );
    });
  };

  const renderPane = (side: 'before' | 'after') => {
    const it = side === 'before' ? beforeItem : afterItem;
    const stats = side === 'before' ? diff.beforeStats : diff.afterStats;
    const idx = side === 'before' ? beforeIdx : afterIdx;

    return (
      <div className={styles.comparePane} data-compare-pane={side}>
        <div className={styles.comparePaneHeader}>
          <span className={styles.comparePaneBadge}>
            {side === 'before' ? t('compare.before') : t('compare.after')}
          </span>
          <strong>{base.name[dataLang]}</strong>
          <span className={styles.compareStepSub}>
            {t(`card.rarity.${it.rarity}`)} · {stepLabel(idx)}
          </span>
        </div>

        <div className={styles.compareStatsBar}>
          {stats.totalDps !== undefined && stats.totalDps > 0 && (
            <span>{t('card.dps')}: <strong>{stats.totalDps}</strong></span>
          )}
          {stats.armour && <span>{t('card.armour')}: <strong>{stats.armour.value}</strong></span>}
          {stats.evasion && <span>{t('card.evasion')}: <strong>{stats.evasion.value}</strong></span>}
          {stats.energyShield && <span>{t('card.energyShield')}: <strong>{stats.energyShield.value}</strong></span>}
          {stats.ward && <span>{t('card.ward')}: <strong>{stats.ward.value}</strong></span>}
          <span>{t('card.quality')}: <strong>+{it.quality}%</strong></span>
        </div>

        <div className={styles.compareSectionLabel}>{t('card.prefixes')}</div>
        <div className={styles.compareModList}>{renderModColumn(side, diff.prefixes)}</div>

        <div className={styles.compareSectionLabel}>{t('card.suffixes')}</div>
        <div className={styles.compareModList}>{renderModColumn(side, diff.suffixes)}</div>
      </div>
    );
  };

  const verdictCls =
    diff.verdict === 'gain'
      ? styles.compareVerdictGain
      : diff.verdict === 'loss'
      ? styles.compareVerdictLoss
      : styles.compareVerdictNeutral;

  const verdictText =
    diff.verdict === 'gain'
      ? t('compare.powerGain')
      : diff.verdict === 'loss'
      ? t('compare.powerLoss')
      : t('compare.powerNeutral');

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={styles.compareModal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('compare.title')}
        data-before-after-overlay="true"
      >
        <div className={styles.modalHeader}>
          <div className={styles.compareTitleGroup}>
            <h2>{t('compare.title')}</h2>
            <span className={`${styles.compareVerdictBadge} ${verdictCls}`} data-verdict={diff.verdict}>
              {diff.verdict === 'gain' ? '▲' : diff.verdict === 'loss' ? '▼' : '●'} {verdictText}
              {diff.primaryDeltaLabel && <em> · {diff.primaryDeltaLabel}</em>}
            </span>
          </div>
          <button type="button" className={styles.iconBtn} onClick={onClose}>
            {t('compare.close')} (Esc)
          </button>
        </div>

        {/* Toolbar: Step pickers + Mode switch */}
        <div className={styles.compareToolbar}>
          <div className={styles.compareStepSelectors}>
            <label className={styles.compareSelectField}>
              <span>{t('compare.before')}</span>
              <select value={beforeIdx} onChange={(e) => setBeforeIdx(Number(e.target.value))}>
                {history.map((_, i) => (
                  <option key={i} value={i}>
                    {stepLabel(i)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={styles.iconBtn}
              title={t('compare.swapBtn')}
              onClick={() => {
                setBeforeIdx(afterIdx);
                setAfterIdx(beforeIdx);
              }}
            >
              ⇄
            </button>
            <label className={styles.compareSelectField}>
              <span>{t('compare.after')}</span>
              <select value={afterIdx} onChange={(e) => setAfterIdx(Number(e.target.value))}>
                {history.map((_, i) => (
                  <option key={i} value={i}>
                    {stepLabel(i)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className={styles.compareModeBtns} role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'side-by-side'}
              className={`${styles.compareModeBtn} ${mode === 'side-by-side' ? styles.compareModeBtnActive : ''}`}
              onClick={() => setMode('side-by-side')}
            >
              {t('compare.modeSideBySide')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'curtain'}
              className={`${styles.compareModeBtn} ${mode === 'curtain' ? styles.compareModeBtnActive : ''}`}
              onClick={() => setMode('curtain')}
            >
              {t('compare.modeCurtain')}
            </button>
          </div>
        </div>

        {/* Stat & DPS Delta Strip */}
        <div className={styles.compareDeltaStrip}>
          <span className={styles.microLabel}>{t('compare.statsDelta')}</span>
          {diff.statDeltas.length === 0 ? (
            <span className={styles.compareDeltaNone}>{t('compare.noStatChange')}</span>
          ) : (
            <div className={styles.compareDeltaChips}>
              {diff.statDeltas.map((d) => (
                <span
                  key={d.key}
                  className={`${styles.compareDeltaChip} ${
                    d.delta > 0 ? styles.compareDeltaPos : styles.compareDeltaNeg
                  }`}
                >
                  {t(d.labelKey)}:{' '}
                  <strong>
                    {d.delta > 0 ? '+' : ''}
                    {d.delta}
                    {d.unit ?? ''}
                  </strong>
                  {d.pctChange !== null && (
                    <span> ({d.pctChange > 0 ? '+' : ''}{d.pctChange}%)</span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Comparison Viewport */}
        {mode === 'side-by-side' ? (
          <div className={styles.compareSideGrid}>
            {renderPane('before')}
            {renderPane('after')}
          </div>
        ) : (
          <div className={styles.compareCurtainWrap}>
            <div className={styles.compareCurtainStage}>
              <div className={styles.compareCurtainLayerAfter}>{renderPane('after')}</div>
              <div
                className={styles.compareCurtainLayerBefore}
                style={{ clipPath: `inset(0 ${100 - curtainPct}% 0 0)` }}
              >
                {renderPane('before')}
              </div>
              <div
                className={styles.compareCurtainDivider}
                style={{ left: `${curtainPct}%` }}
                aria-hidden="true"
              />
            </div>
            <label className={styles.compareCurtainSliderRow}>
              <span>{t('compare.before')}</span>
              <input
                type="range"
                min={5}
                max={95}
                value={curtainPct}
                onChange={(e) => setCurtainPct(Number(e.target.value))}
                aria-label={t('compare.sliderHint')}
              />
              <span>{t('compare.after')}</span>
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
