import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useT } from '../i18n/useT';
import type {
  AffixSide,
  AugmentMeta,
  BaseItem,
  ClassData,
  CorruptedData,
  Item,
  Phase2Data,
} from '../lib/data/types';
import { renderModLinesWithRanges } from '../lib/i18n-data/render';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import {
  buildAlignedCurtainRows,
  computeItemDiff,
  type AlignedCurtainRow,
  type ModDiffEntry,
} from '../features/comparison/diffItems';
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

interface HeaderStatCell {
  key: string;
  label: string;
  beforeVal: number;
  afterVal: number;
  beforeText: string;
  afterText: string;
  deltaText: string | null;
  deltaDir: 'pos' | 'neg' | 'none';
}

function formatCompactDelta(before: number, after: number, isPercentUnit = false): {
  deltaText: string | null;
  deltaDir: 'pos' | 'neg' | 'none';
} {
  const diff = Number((after - before).toFixed(2));
  if (diff === 0) return { deltaText: null, deltaDir: 'none' };
  const dir: 'pos' | 'neg' = diff > 0 ? 'pos' : 'neg';
  const sign = diff > 0 ? '+' : '';
  if (isPercentUnit) {
    return { deltaText: `${sign}${diff}%`, deltaDir: dir };
  }
  if (before > 0) {
    const pct = Math.round(((after - before) / before) * 100);
    if (pct !== 0) {
      return { deltaText: `${pct > 0 ? '+' : ''}${pct}%`, deltaDir: dir };
    }
  }
  return { deltaText: `${sign}${diff}`, deltaDir: dir };
}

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

  const mode: ViewMode = useUI((s) => s.comparisonMode);
  const setMode = useUI((s) => s.setComparisonMode);
  const [curtainPct, setCurtainPct] = useState(50);
  const [beforeIdx, setBeforeIdx] = useState(0);
  const [afterIdx, setAfterIdx] = useState(0);

  const curtainStageRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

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

  const updatePctFromClientX = useCallback((clientX: number) => {
    const el = curtainStageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(0, Math.min(100, raw));
    const snapped = Math.round(clamped * 2) / 2;
    setCurtainPct(snapped);
  }, []);

  const handleCurtainPointerDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      draggingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      updatePctFromClientX(e.clientX);
    },
    [updatePctFromClientX],
  );

  const handleCurtainPointerMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingRef.current) return;
      updatePctFromClientX(e.clientX);
    },
    [updatePctFromClientX],
  );

  const handleCurtainPointerUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  }, []);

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

  const alignedPrefixes = useMemo(
    () => (diff ? buildAlignedCurtainRows(diff.prefixes, 'prefix') : []),
    [diff],
  );
  const alignedSuffixes = useMemo(
    () => (diff ? buildAlignedCurtainRows(diff.suffixes, 'suffix') : []),
    [diff],
  );

  if (!open || !diff || !beforeItem || !afterItem || !base || !classData) return null;

  const getModLines = (modId: string, values: number[]): string[] => {
    const def = allMods[modId];
    if (!def) return [modId];
    return renderModLinesWithRanges({ values }, def, dataLang, statsIndex);
  };

  const fmtRoll = (modId: string, values: number[]) => getModLines(modId, values).join(' / ');

  const stepLabel = (idx: number) => {
    const entry = historyEntries[idx];
    const step = entry?.step ?? idx;
    const tag = entry?.currencyKey ?? entry?.kind ?? '';
    return `${t('compare.stepLabel', { step })}${tag ? ` · ${tag}` : ''}`;
  };

  const headerStats: HeaderStatCell[] = [];
  const pushStatCell = (
    key: string,
    label: string,
    bVal: number | undefined,
    aVal: number | undefined,
    isPercent = false,
    prefixPlus = false,
  ) => {
    if ((bVal ?? 0) === 0 && (aVal ?? 0) === 0 && key !== 'quality') return;
    const bv = bVal ?? 0;
    const av = aVal ?? 0;
    const { deltaText, deltaDir } = formatCompactDelta(bv, av, isPercent);
    const fmt = (v: number) => `${prefixPlus ? '+' : ''}${v}${isPercent ? '%' : ''}`;
    headerStats.push({
      key,
      label,
      beforeVal: bv,
      afterVal: av,
      beforeText: fmt(bv),
      afterText: fmt(av),
      deltaText,
      deltaDir,
    });
  };

  pushStatCell('dps', t('card.dps'), diff.beforeStats.totalDps, diff.afterStats.totalDps);
  pushStatCell('armour', t('card.armour'), diff.beforeStats.armour?.value, diff.afterStats.armour?.value);
  pushStatCell('evasion', t('card.evasion'), diff.beforeStats.evasion?.value, diff.afterStats.evasion?.value);
  pushStatCell(
    'energyShield',
    t('card.energyShield'),
    diff.beforeStats.energyShield?.value,
    diff.afterStats.energyShield?.value,
  );
  pushStatCell('ward', t('card.ward'), diff.beforeStats.ward?.value, diff.afterStats.ward?.value);
  pushStatCell('quality', t('card.quality'), beforeItem.quality, afterItem.quality, true, true);

  const renderStatsBar = (side: 'before' | 'after') => (
    <div className={styles.compareStatsBar} data-compare-stats={side}>
      {headerStats.map((cell) => {
        const valText = side === 'before' ? cell.beforeText : cell.afterText;
        const showDelta = side === 'after' && cell.deltaText !== null;
        const valCls =
          side === 'after' && cell.deltaDir === 'pos'
            ? styles.compareStatValPos
            : side === 'after' && cell.deltaDir === 'neg'
            ? styles.compareStatValNeg
            : undefined;
        return (
          <span key={cell.key} className={styles.compareStatItem}>
            {cell.label}: <strong className={valCls}>{valText}</strong>
            {showDelta && (
              <span
                className={
                  cell.deltaDir === 'pos'
                    ? styles.compareStatDeltaPos
                    : styles.compareStatDeltaNeg
                }
              >
                {cell.deltaText}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );

  const renderSideBySideModColumn = (side: 'before' | 'after', entries: ModDiffEntry[]) => {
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

  const renderCurtainModColumn = (
    side: 'before' | 'after',
    affixSide: AffixSide,
    rows: AlignedCurtainRow[],
  ) => {
    if (rows.length === 0) {
      return (
        <div className={`${styles.compareEmptyMods} ${styles.compareCurtainEmpty}`}>
          {t('compare.noMods')}
        </div>
      );
    }

    const emptyLabel = affixSide === 'prefix' ? t('compare.emptyPrefix') : t('compare.emptySuffix');

    return rows.map((row, rowIndex) => {
      const beforeLines =
        row.before && row.before.beforeRoll
          ? getModLines(row.before.modId, row.before.beforeRoll.values)
          : [];
      const afterLines =
        row.after && row.after.afterRoll
          ? getModLines(row.after.modId, row.after.afterRoll.values)
          : [];
      const maxLines = Math.max(1, beforeLines.length, afterLines.length);
      const syncedMinHeight = maxLines * 20 + 16;

      const entry = side === 'before' ? row.before : row.after;
      const roll = side === 'before' ? entry?.beforeRoll : entry?.afterRoll;
      const lines = side === 'before' ? beforeLines : afterLines;

      if (!entry || !roll) {
        return (
          <div
            key={`${side}-${row.key}`}
            className={`${styles.compareModRow} ${styles.compareModGhost}`}
            style={{ minHeight: `${syncedMinHeight}px` }}
            data-curtain-row={`${affixSide}-${rowIndex}`}
            data-diff-status="empty"
          >
            <div className={styles.compareModMain}>
              <span className={styles.compareGhostText}>{emptyLabel}</span>
            </div>
          </div>
        );
      }

      const isBeforeReplacedOrRemoved =
        side === 'before' && (row.kind === 'replaced' || row.kind === 'removed');
      const isAfterReplacedOrAdded =
        side === 'after' && (row.kind === 'replaced' || row.kind === 'added');
      const isRerolledAfter = side === 'after' && row.kind === 'rerolled';

      const rowCls = [
        styles.compareModRow,
        styles.compareCurtainModRow,
        isBeforeReplacedOrRemoved ? styles.compareCurtainBeforeRemoved : '',
        isAfterReplacedOrAdded ? styles.compareModAdded : '',
        isRerolledAfter ? styles.compareModRerolled : '',
      ]
        .filter(Boolean)
        .join(' ');

      return (
        <div
          key={`${side}-${row.key}`}
          className={rowCls}
          style={{ minHeight: `${syncedMinHeight}px` }}
          data-curtain-row={`${affixSide}-${rowIndex}`}
          data-diff-status={row.kind}
        >
          <div className={styles.compareModMain}>
            {lines.map((line, li) => (
              <span key={li} className={styles.compareModText}>
                {line}
              </span>
            ))}
          </div>
          <div className={styles.compareModMeta}>
            {isRerolledAfter && entry.beforeRoll && (
              <span className={styles.compareRerollInline}>
                ({entry.beforeRoll.values.join('/')}→{roll.values.join('/')})
              </span>
            )}
            {entry.tier !== undefined && <span className={styles.compareTier}>T{entry.tier}</span>}
            {isBeforeReplacedOrRemoved && (
              <span className={styles.compareChipRemoved}>{t('compare.modRemoved')}</span>
            )}
            {isAfterReplacedOrAdded && (
              <span className={styles.compareChipAdded}>{t('compare.modAdded')}</span>
            )}
            {isRerolledAfter && (
              <span className={styles.compareChipRerolled}>{t('compare.modRerolled')}</span>
            )}
          </div>
        </div>
      );
    });
  };

  const renderSideBySidePane = (side: 'before' | 'after') => {
    const it = side === 'before' ? beforeItem : afterItem;
    const idx = side === 'before' ? beforeIdx : afterIdx;

    return (
      <div className={styles.comparePane} data-compare-pane={side}>
        <div className={styles.comparePaneHeader}>
          <span
            className={`${styles.comparePaneBadge} ${
              side === 'before' ? styles.comparePaneBadgeBefore : styles.comparePaneBadgeAfter
            }`}
          >
            {side === 'before' ? t('compare.before') : t('compare.after')}
          </span>
          <strong className={styles.comparePaneBaseName}>{base.name[dataLang]}</strong>
          <span className={styles.compareStepSub}>
            {t(`card.rarity.${it.rarity}`)} · {stepLabel(idx)}
          </span>
        </div>

        {renderStatsBar(side)}

        <div className={styles.compareSectionLabel}>{t('card.prefixes')}</div>
        <div className={styles.compareModList}>{renderSideBySideModColumn(side, diff.prefixes)}</div>

        <div className={styles.compareSectionLabel}>{t('card.suffixes')}</div>
        <div className={styles.compareModList}>{renderSideBySideModColumn(side, diff.suffixes)}</div>
      </div>
    );
  };

  const renderCurtainPane = (side: 'before' | 'after') => {
    const it = side === 'before' ? beforeItem : afterItem;
    const idx = side === 'before' ? beforeIdx : afterIdx;

    return (
      <div className={`${styles.comparePane} ${styles.compareCurtainPane}`} data-compare-pane={side}>
        <div className={styles.comparePaneHeader}>
          <span
            className={`${styles.comparePaneBadge} ${
              side === 'before' ? styles.comparePaneBadgeBefore : styles.comparePaneBadgeAfter
            }`}
          >
            {side === 'before' ? t('compare.before') : t('compare.after')}
          </span>
          <strong className={styles.comparePaneBaseName}>{base.name[dataLang]}</strong>
          <span className={styles.compareStepSub}>
            {t(`card.rarity.${it.rarity}`)} · {stepLabel(idx)}
          </span>
        </div>

        {renderStatsBar(side)}

        <div className={styles.compareSectionLabel}>{t('card.prefixes')}</div>
        <div className={styles.compareModList}>
          {renderCurtainModColumn(side, 'prefix', alignedPrefixes)}
        </div>

        <div className={styles.compareSectionLabel}>{t('card.suffixes')}</div>
        <div className={styles.compareModList}>
          {renderCurtainModColumn(side, 'suffix', alignedSuffixes)}
        </div>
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

  const showDivider = curtainPct > 0 && curtainPct < 100;

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={styles.compareModal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('compare.title')}
        data-before-after-overlay="true"
        data-tutorial-target="compare-modal"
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
              data-tutorial-target="compare-mode-sbs"
              className={`${styles.compareModeBtn} ${mode === 'side-by-side' ? styles.compareModeBtnActive : ''}`}
              onClick={() => setMode('side-by-side')}
            >
              {t('compare.modeSideBySide')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'curtain'}
              data-tutorial-target="compare-mode-curtain"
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
            {renderSideBySidePane('before')}
            {renderSideBySidePane('after')}
          </div>
        ) : (
          <div className={styles.compareCurtainWrap}>
            <div
              ref={curtainStageRef}
              className={styles.compareCurtainStage}
              data-curtain-stage="true"
              data-curtain-pct={curtainPct}
              onPointerDown={handleCurtainPointerDown}
              onPointerMove={handleCurtainPointerMove}
              onPointerUp={handleCurtainPointerUp}
              onPointerCancel={handleCurtainPointerUp}
              style={{ ['--reveal' as string]: `${curtainPct}%` }}
            >
              {/* Base layer: Before (100% visible at 0%) */}
              <div className={styles.compareCurtainLayerBefore} data-curtain-layer="before">
                {renderCurtainPane('before')}
              </div>

              {/* Top layer: After (revealed progressively left-to-right from 0% to 100%) */}
              <div
                className={styles.compareCurtainLayerAfter}
                data-curtain-layer="after"
                style={{ clipPath: `inset(0 calc(100% - var(--reveal)) 0 0)` }}
              >
                {renderCurtainPane('after')}
              </div>

              {showDivider && (
                <div
                  className={styles.compareCurtainDivider}
                  data-curtain-divider="true"
                  style={{ left: `${curtainPct}%` }}
                  aria-hidden="true"
                >
                  <div
                    className={styles.compareCurtainHandle}
                    data-curtain-handle="true"
                    title={t('compare.dragHandle')}
                  >
                    ⇄
                  </div>
                </div>
              )}
            </div>

            <div
              className={styles.compareCurtainControls}
              data-tutorial-target="compare-curtain-controls"
            >
              <label className={styles.compareCurtainSliderRow}>
                <span className={styles.compareCurtainEndLabel}>{t('compare.before')}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={curtainPct}
                  onChange={(e) => setCurtainPct(Number(e.target.value))}
                  style={{ ['--range-pct' as string]: `${curtainPct}%` }}
                  className={`${styles.themedRangeSlider} ${styles.curtainRangeSlider}`}
                  data-curtain-range-slider="true"
                  aria-label={t('compare.sliderHint')}
                />
                <span className={styles.compareCurtainEndLabel}>{t('compare.after')}</span>
                <span className={styles.compareCurtainPctReadout}>{Math.round(curtainPct)}%</span>
              </label>

              <div className={styles.compareCurtainQuickBtns}>
                <button
                  type="button"
                  data-curtain-jump="0"
                  className={`${styles.compareQuickBtn} ${curtainPct === 0 ? styles.compareQuickBtnActive : ''}`}
                  onClick={() => setCurtainPct(0)}
                >
                  {t('compare.jumpBefore')}
                </button>
                <button
                  type="button"
                  data-curtain-jump="50"
                  className={`${styles.compareQuickBtn} ${curtainPct === 50 ? styles.compareQuickBtnActive : ''}`}
                  onClick={() => setCurtainPct(50)}
                >
                  {t('compare.jumpMid')}
                </button>
                <button
                  type="button"
                  data-curtain-jump="100"
                  className={`${styles.compareQuickBtn} ${curtainPct === 100 ? styles.compareQuickBtnActive : ''}`}
                  onClick={() => setCurtainPct(100)}
                >
                  {t('compare.jumpAfter')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
