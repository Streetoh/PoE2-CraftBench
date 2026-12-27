import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/useT';
import type { BaseItem, ClassData, CorruptedData, CurrencyKey, Item, Manifest } from '../lib/data/types';
import { buildFamiliesForBase } from '../lib/engine/tiers';
import { renderModRangeText } from '../lib/i18n-data/render';
import { useBench } from '../store/useBench';
import {
  type MonteCarloGoal,
  type MonteCarloOrbTier,
  type MonteCarloResult,
  type MonteCarloRunsCount,
  type MonteCarloStrategy,
} from '../features/montecarlo/simulator';
import { startMonteCarloAsync, type AsyncSimulationHandle } from '../features/montecarlo/runAsync';
import { ItemSprite } from './ItemSprite';
import styles from './ui.module.css';

interface MonteCarloSimulatorProps {
  manifest: Manifest | null;
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
}

const RUN_OPTIONS: MonteCarloRunsCount[] = [1000, 5000, 10000];
const STRATEGIES: Array<{ id: MonteCarloStrategy; labelKey: `mc.strategy.${'chaos' | 'exaltAnnul' | 'altRegal' | 'vaalGamble'}` }> = [
  { id: 'chaos', labelKey: 'mc.strategy.chaos' },
  { id: 'exalt-annul', labelKey: 'mc.strategy.exaltAnnul' },
  { id: 'alt-regal', labelKey: 'mc.strategy.altRegal' },
  { id: 'vaal-gamble', labelKey: 'mc.strategy.vaalGamble' },
];

function fmtPct(v: number): string {
  const pct = v * 100;
  if (pct === 0) return '0%';
  if (pct < 0.1) return '<0.1%';
  if (pct < 10) return `${pct.toFixed(1)}%`;
  return `${Math.round(pct)}%`;
}

export function MonteCarloSimulator({
  manifest,
  item,
  base,
  classData,
  corruptedData,
}: MonteCarloSimulatorProps) {
  const { t, dataLang } = useT();
  const weightMode = useBench((s) => s.settings.weightMode);
  const activeOmens = useBench((s) => s.activeOmens);

  const [open, setOpen] = useState(false);
  const [runs, setRuns] = useState<MonteCarloRunsCount>(1000);
  const [strategy, setStrategy] = useState<MonteCarloStrategy>('chaos');
  const [orbTier, setOrbTier] = useState<MonteCarloOrbTier>('base');
  const [maxSteps, setMaxSteps] = useState<number>(35);
  const [goals, setGoals] = useState<MonteCarloGoal[]>([]);
  const [goalSearch, setGoalSearch] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<MonteCarloResult | null>(null);
  const [presetHint, setPresetHint] = useState<string | null>(null);

  const handleRef = useRef<AsyncSimulationHandle | null>(null);

  const families = useMemo(() => {
    if (!base || !classData) return [];
    return buildFamiliesForBase(classData.mods, base).map((f) => ({
      family: f,
      label: renderModRangeText(f.tiers[0].mod, dataLang),
      labelEn: renderModRangeText(f.tiers[0].mod, 'en').toLowerCase(),
    }));
  }, [base, classData, dataLang]);

  const familyLabelByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of families) map.set(entry.family.key, entry.label);
    return map;
  }, [families]);

  // Reset selected goals & results if base class changes
  useEffect(() => {
    handleRef.current?.cancel();
    handleRef.current = null;
    setRunning(false);
    setGoals([]);
    setResult(null);
    setPresetHint(null);
  }, [base?.classSlug]);

  useEffect(() => {
    return () => {
      handleRef.current?.cancel();
    };
  }, []);

  const filteredFamilies = useMemo(() => {
    const q = goalSearch.trim().toLowerCase();
    const chosen = new Set(goals.map((g) => g.familyKey));
    return families
      .filter((entry) => !chosen.has(entry.family.key))
      .filter((entry) => {
        if (!q) return true;
        return (
          entry.label.toLowerCase().includes(q) ||
          entry.labelEn.includes(q) ||
          entry.family.family.toLowerCase().includes(q) ||
          entry.family.tags.some((tg) => tg.toLowerCase().includes(q))
        );
      })
      .slice(0, 8);
  }, [families, goalSearch, goals]);

  const addGoal = (entry: (typeof families)[number], maxTier: number | null = 1) => {
    if (goals.length >= 3) return;
    if (goals.some((g) => g.familyKey === entry.family.key)) return;
    setGoals((prev) => [
      ...prev,
      {
        familyKey: entry.family.key,
        family: entry.label,
        side: entry.family.side,
        maxTier,
      },
    ]);
    setGoalSearch('');
    setPresetHint(null);
  };

  const applyPreset = (kind: 'physSpeed' | 'lifeRes') => {
    const picked: MonteCarloGoal[] = [];
    if (kind === 'physSpeed') {
      const phys = families.find(
        (f) => f.family.side === 'prefix' && /physical damage|daño físico/i.test(f.labelEn + ' ' + f.label),
      );
      const spd = families.find(
        (f) => f.family.side === 'suffix' && /attack speed|velocidad de ataque/i.test(f.labelEn + ' ' + f.label),
      );
      if (phys) picked.push({ familyKey: phys.family.key, family: phys.label, side: phys.family.side, maxTier: 1 });
      if (spd) picked.push({ familyKey: spd.family.key, family: spd.label, side: spd.family.side, maxTier: 1 });
    } else {
      const life = families.find(
        (f) => f.family.side === 'prefix' && /maximum life|vida máxima/i.test(f.labelEn + ' ' + f.label),
      );
      const res = families.find(
        (f) => f.family.side === 'suffix' && /resistance|resistencia/i.test(f.labelEn + ' ' + f.label),
      );
      if (life) picked.push({ familyKey: life.family.key, family: life.label, side: life.family.side, maxTier: 1 });
      if (res) picked.push({ familyKey: res.family.key, family: res.label, side: res.family.side, maxTier: 1 });
    }
    if (picked.length === 0) {
      setPresetHint(t('mc.presetUnavailable'));
      return;
    }
    setPresetHint(null);
    setGoals(picked);
  };

  const handleRun = () => {
    if (!item || !base || !classData || goals.length === 0) return;
    handleRef.current?.cancel();
    setRunning(true);
    setResult(null);

    handleRef.current = startMonteCarloAsync(
      {
        item,
        base,
        mods: classData.mods,
        corruptedMods: corruptedData?.mods,
        activeOmens,
        weightMode,
      },
      {
        runs,
        strategy,
        orbTier,
        maxStepsPerRun: maxSteps,
        goals,
        seed: (Date.now() ^ (item.ilvl * 2654435761)) >>> 0,
      },
      {
        onProgress: (partial) => setResult(partial),
        onDone: (finalRes) => {
          setResult(finalRes);
          setRunning(false);
          handleRef.current = null;
        },
        onError: () => {
          setRunning(false);
          handleRef.current = null;
        },
      },
    );
  };

  const handleCancel = () => {
    handleRef.current?.cancel();
    handleRef.current = null;
    setRunning(false);
  };

  const currencyByKey = useMemo(() => {
    const m = new Map<CurrencyKey, Manifest['currencies'][number]>();
    for (const c of manifest?.currencies ?? []) m.set(c.key, c);
    return m;
  }, [manifest]);

  const progressPct = result ? Math.round((result.completedRuns / Math.max(1, result.totalRuns)) * 100) : 0;

  const brickSeverity =
    !result
      ? 'low'
      : result.brickRate >= 0.45
      ? 'high'
      : result.brickRate >= 0.15
      ? 'medium'
      : 'low';

  return (
    <section
      className={styles.mcDock}
      data-mc-open={open ? 'true' : 'false'}
      data-tutorial-target="monte-carlo"
    >
      <button
        type="button"
        className={styles.mcToggleHeader}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? t('mc.collapse') : t('mc.expand')}
      >
        <span className={styles.mcHeaderTitle}>
          <span aria-hidden="true">{open ? '▾' : '▸'}</span>
          <span>{t('mc.title')}</span>
        </span>
        <span className={styles.mcHeaderBadge}>
          {running
            ? `${progressPct}%`
            : result
            ? `${fmtPct(result.successRate)} · ${result.totalRuns.toLocaleString()}`
            : `${runs.toLocaleString()} runs`}
        </span>
      </button>

      {open && (
        <div className={styles.mcBody}>
          {!item || !base || !classData ? (
            <div className={styles.mcEmpty}>{t('mc.noItem')}</div>
          ) : (
            <>
              {/* Runs + Strategy + Orb Tier */}
              <div className={styles.mcControlRow}>
                <div className={styles.mcField}>
                  <span className={styles.microLabel}>{t('mc.runs')}</span>
                  <div className={styles.mcPillGroup}>
                    {RUN_OPTIONS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={`${styles.mcPill} ${runs === n ? styles.mcPillActive : ''}`}
                        onClick={() => setRuns(n)}
                        disabled={running}
                      >
                        {n.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={styles.mcField}>
                  <label htmlFor="mc-max-steps" className={styles.microLabel}>
                    {t('mc.maxSteps')}
                  </label>
                  <input
                    id="mc-max-steps"
                    type="number"
                    min={5}
                    max={150}
                    value={maxSteps}
                    disabled={running}
                    onChange={(e) => setMaxSteps(Math.max(5, Math.min(150, Number(e.target.value) || 35)))}
                    className={styles.mcNumInput}
                  />
                </div>
              </div>

              <div className={styles.mcControlRow}>
                <label className={styles.mcFieldGrow}>
                  <span className={styles.microLabel}>{t('mc.strategy')}</span>
                  <select
                    className={styles.mcSelect}
                    value={strategy}
                    disabled={running}
                    onChange={(e) => setStrategy(e.target.value as MonteCarloStrategy)}
                  >
                    {STRATEGIES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {t(st.labelKey)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className={styles.mcField}>
                  <span className={styles.microLabel}>{t('mc.orbTier')}</span>
                  <select
                    className={styles.mcSelect}
                    value={orbTier}
                    disabled={running}
                    onChange={(e) => setOrbTier(e.target.value as MonteCarloOrbTier)}
                  >
                    <option value="base">{t('tray.tier.base')}</option>
                    <option value="greater">{t('tray.tier.greater')}</option>
                    <option value="perfect">{t('tray.tier.perfect')}</option>
                  </select>
                </label>
              </div>

              {/* Target Goals Builder */}
              <div className={styles.mcGoalsBox}>
                <div className={styles.mcGoalsHeader}>
                  <span className={styles.microLabel}>{t('mc.goalsLabel')}</span>
                  <div className={styles.mcPresetRow}>
                    <button
                      type="button"
                      className={styles.mcPresetBtn}
                      disabled={running}
                      onClick={() => applyPreset('physSpeed')}
                    >
                      {t('mc.presetPhysSpeed')}
                    </button>
                    <button
                      type="button"
                      className={styles.mcPresetBtn}
                      disabled={running}
                      onClick={() => applyPreset('lifeRes')}
                    >
                      {t('mc.presetLifeRes')}
                    </button>
                  </div>
                </div>

                {presetHint && <div className={styles.mcHintNote}>{presetHint}</div>}

                {goals.length < 3 && (
                  <div className={styles.mcSearchWrap}>
                    <input
                      type="text"
                      className={styles.mcSearchInput}
                      placeholder={t('mc.goalSearch')}
                      value={goalSearch}
                      disabled={running}
                      onChange={(e) => setGoalSearch(e.target.value)}
                    />
                    {goalSearch.trim().length > 0 && filteredFamilies.length > 0 && (
                      <div className={styles.mcSuggestList}>
                        {filteredFamilies.map((entry) => (
                          <button
                            key={entry.family.key}
                            type="button"
                            className={styles.mcSuggestItem}
                            onClick={() => addGoal(entry, 1)}
                          >
                            <span className={styles.mcSideTag}>
                              {entry.family.side === 'prefix' ? 'P' : 'S'}
                            </span>
                            <span className={styles.mcSuggestLabel}>{entry.label}</span>
                            <span className={styles.mcAddPlus}>+</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {goals.length === 0 ? (
                  <div className={styles.mcEmpty}>{t('mc.goalEmpty')}</div>
                ) : (
                  <div className={styles.mcGoalChips}>
                    {goals.map((g) => {
                      const liveLabel = familyLabelByKey.get(g.familyKey) ?? g.family;
                      return (
                      <div key={g.familyKey} className={styles.mcGoalChip}>
                        <span className={styles.mcSideTag}>{g.side === 'prefix' ? 'P' : 'S'}</span>
                        <span className={styles.mcGoalText} title={liveLabel}>
                          {liveLabel}
                        </span>
                        <select
                          aria-label={t('mc.goalMaxTier')}
                          className={styles.mcTierSelect}
                          value={g.maxTier ?? 'any'}
                          disabled={running}
                          onChange={(e) => {
                            const val = e.target.value === 'any' ? null : Number(e.target.value);
                            setGoals((prev) =>
                              prev.map((x) => (x.familyKey === g.familyKey ? { ...x, maxTier: val } : x)),
                            );
                          }}
                        >
                          <option value="1">T1</option>
                          <option value="2">T1–T2</option>
                          <option value="3">T1–T3</option>
                          <option value="any">{t('mc.goalAnyTier')}</option>
                        </select>
                        <button
                          type="button"
                          className={styles.mcRemoveBtn}
                          disabled={running}
                          title={t('mc.goalRemove')}
                          aria-label={t('mc.goalRemove')}
                          onClick={() => setGoals((prev) => prev.filter((x) => x.familyKey !== g.familyKey))}
                        >
                          ×
                        </button>
                      </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Run / Cancel button */}
              <div className={styles.mcActionRow}>
                {running ? (
                  <button type="button" className={styles.mcStopBtn} onClick={handleCancel}>
                    {t('mc.cancelBtn')} ({progressPct}%)
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    style={{ width: '100%' }}
                    disabled={goals.length === 0}
                    onClick={handleRun}
                  >
                    {t('mc.runBtn')} ({runs.toLocaleString()})
                  </button>
                )}
              </div>

              {/* Progress bar */}
              {running && result && (
                <div className={styles.mcProgressWrap} role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
                  <div className={styles.mcProgressBar} style={{ width: `${progressPct}%` }} />
                  <span className={styles.mcProgressLabel}>
                    {t('mc.running', {
                      done: result.completedRuns.toLocaleString(),
                      total: result.totalRuns.toLocaleString(),
                    })}
                  </span>
                </div>
              )}

              {/* Live Metrics */}
              {result && (
                <div className={styles.mcResults} data-mc-results="true">
                  <div className={styles.mcKpiGrid}>
                    <div className={styles.mcKpiCard}>
                      <span className={styles.microLabel}>{t('mc.successRate')}</span>
                      <strong className={styles.mcKpiValue}>{fmtPct(result.successRate)}</strong>
                      <span className={styles.mcKpiSub}>
                        {result.successes.toLocaleString()} / {result.completedRuns.toLocaleString()}
                      </span>
                    </div>
                    <div className={styles.mcKpiCard}>
                      <span className={styles.microLabel}>{t('mc.avgAttempts')}</span>
                      <strong className={styles.mcKpiValue}>
                        {result.meanAttempts !== null ? result.meanAttempts.toLocaleString() : '—'}
                      </strong>
                      <span className={styles.mcKpiSub}>
                        {result.meanAttempts !== null
                          ? `${result.meanOrbsPerRun} / run`
                          : t('mc.avgAttemptsImpossible')}
                      </span>
                    </div>
                  </div>

                  {/* Brick risk visual alert */}
                  <div
                    className={`${styles.mcBrickAlert} ${
                      brickSeverity === 'high'
                        ? styles.mcBrickHigh
                        : brickSeverity === 'medium'
                        ? styles.mcBrickMed
                        : styles.mcBrickLow
                    }`}
                    role="status"
                  >
                    <div className={styles.mcBrickRow}>
                      <span>{t('mc.brickRisk')}</span>
                      <strong>{fmtPct(result.brickRate)}</strong>
                    </div>
                    <div className={styles.mcBrickMsg}>
                      {brickSeverity === 'high'
                        ? t('mc.brickHigh', { pct: (result.brickRate * 100).toFixed(1) })
                        : brickSeverity === 'medium'
                        ? t('mc.brickMedium', { pct: (result.brickRate * 100).toFixed(1) })
                        : t('mc.brickLow', { pct: (result.brickRate * 100).toFixed(1) })}
                    </div>
                  </div>

                  {/* Average Orb Cost */}
                  <div className={styles.mcBlock}>
                    <div className={styles.microLabel}>{t('mc.avgCost')}</div>
                    <div className={styles.mcOrbCostList}>
                      {Object.entries(result.avgOrbCost)
                        .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))
                        .map(([k, avg]) => {
                          const meta = currencyByKey.get(k as CurrencyKey);
                          return (
                            <span key={k} className={styles.mcOrbCostChip} title={meta?.name[dataLang] ?? k}>
                              {meta && (
                                <ItemSprite
                                  icon={meta.icon}
                                  remoteIcon={meta.remoteIcon}
                                  alt=""
                                  className={styles.spentIcon}
                                />
                              )}
                              <span>{avg}</span>
                            </span>
                          );
                        })}
                    </div>
                  </div>

                  {/* Cumulative Probability */}
                  {result.cumulativeMilestones.length > 0 && (
                    <div className={styles.mcBlock}>
                      <div className={styles.microLabel}>{t('mc.cumProb')}</div>
                      <div className={styles.mcCumList}>
                        {result.cumulativeMilestones.map((m) => (
                          <div key={m.pct} className={styles.mcCumRow}>
                            {t('mc.cumProbRow', { pct: m.pct, orbs: m.orbs.toLocaleString() })}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Tier Distribution Histogram */}
                  <div className={styles.mcBlock}>
                    <div className={styles.microLabel}>{t('mc.tierDist')}</div>
                    {result.tierDistribution.totalMatches === 0 ? (
                      <div className={styles.mcEmpty}>{t('mc.tierDistEmpty')}</div>
                    ) : (
                      <div className={styles.mcTierBars}>
                        {(
                          [
                            ['T1', result.tierDistribution.t1],
                            ['T2', result.tierDistribution.t2],
                            ['T3', result.tierDistribution.t3],
                            ['T4+', result.tierDistribution.t4Plus],
                          ] as const
                        ).map(([label, count]) => {
                          const ratio = count / result.tierDistribution.totalMatches;
                          return (
                            <div key={label} className={styles.mcTierBarRow}>
                              <span className={styles.mcTierBarLabel}>{label}</span>
                              <div className={styles.mcTierBarTrack}>
                                <div
                                  className={styles.mcTierBarFill}
                                  style={{ width: `${Math.round(ratio * 100)}%` }}
                                />
                              </div>
                              <span className={styles.mcTierBarPct}>{fmtPct(ratio)}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Odds Model Transparency Note */}
                  <div
                    className={styles.mcTransparencyNote}
                    title={t('pool.weightMode.tooltip')}
                    data-mc-transparency-note="true"
                  >
                    ⓘ{' '}
                    {weightMode === 'estimated'
                      ? t('mc.transparency.estimated')
                      : t('mc.transparency.uniform')}
                  </div>
                </div>
              )}

              {!result && (
                <div
                  className={styles.mcTransparencyNote}
                  title={t('pool.weightMode.tooltip')}
                  data-mc-transparency-note="true"
                >
                  ⓘ{' '}
                  {weightMode === 'estimated'
                    ? t('mc.transparency.estimated')
                    : t('mc.transparency.uniform')}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
