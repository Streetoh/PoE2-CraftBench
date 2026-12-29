import type { ComponentType, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/useT';
import {
  resolveStepHighlightTargets,
  type AdvisorTabId,
} from '../lib/craft-advisor';
import type {
  BaseItem,
  BenchTool,
  ClassData,
  CurrencyGroup,
  CurrencyMeta,
  EssenceTier,
  Item,
  Manifest,
  OmenGroup,
  Phase2Data,
} from '../lib/data/types';
import { canApply, type CraftContext } from '../lib/engine/currency';
import { CURRENCY_MIN_MOD_LEVEL } from '../lib/engine/currency-rules';
import { canApplyEssence } from '../lib/engine/essences';
import { canApplyQualityCurrency, canSocketAugment, matchAugmentEffectForBase } from '../lib/engine/augments-quality';
import { canApplyBone, canApplyConquerorItem } from '../lib/engine/leagues';
import {
  matchesEssenceSearch,
  resolveEssencePreviewForItem,
  type EssencePreviewForItem,
} from '../lib/preview/essence-preview';
import { resolveLeagueItemInfo, resolveOmenLiveNote } from '../lib/preview/tray-tooltips';
import { isOmenUsableOnItem } from '../lib/preview/usable-filter';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import type { HeadingProps, PanelFrameProps } from '../themes/contract';
import { ItemSprite } from './ItemSprite';
import styles from './ui.module.css';

interface CurrencyTrayProps {
  manifest: Manifest | null;
  phase2: Phase2Data | null;
  item: Item | null;
  base: BaseItem | null;
  classData?: ClassData | null;
  ctx: CraftContext | null;
  PanelFrame: ComponentType<PanelFrameProps>;
  Heading: ComponentType<HeadingProps>;
  onStartDrag: (tool: BenchTool, e: ReactPointerEvent<HTMLButtonElement>) => void;
}

interface TrayHoverTip {
  kind: 'essence' | 'omen' | 'league';
  key: string;
  top: number;
  left: number;
}

const GROUP_ORDER: Array<{ id: CurrencyGroup; labelKey: `tray.group.${CurrencyGroup}` }> = [
  { id: 'upgrade', labelKey: 'tray.group.upgrade' },
  { id: 'add', labelKey: 'tray.group.add' },
  { id: 'reroll', labelKey: 'tray.group.reroll' },
  { id: 'special', labelKey: 'tray.group.special' },
];

const OMEN_GROUPS: Array<{ id: OmenGroup; labelKey: `tray.omens.group.${OmenGroup}` }> = [
  { id: 'exalted', labelKey: 'tray.omens.group.exalted' },
  { id: 'chaos', labelKey: 'tray.omens.group.chaos' },
  { id: 'annulment', labelKey: 'tray.omens.group.annulment' },
  { id: 'regal', labelKey: 'tray.omens.group.regal' },
  { id: 'alchemy', labelKey: 'tray.omens.group.alchemy' },
  { id: 'essence', labelKey: 'tray.omens.group.essence' },
  { id: 'special', labelKey: 'tray.omens.group.special' },
  { id: 'abyssal', labelKey: 'tray.omens.group.abyssal' },
];

const ESSENCE_TIERS: Array<'all' | EssenceTier> = ['all', 'lesser', 'regular', 'greater', 'perfect', 'corrupted'];

function toolEquals(a: BenchTool | null, b: BenchTool): boolean {
  if (!a || a.kind !== b.kind) return false;
  if (a.kind === 'augment' && b.kind === 'augment') return a.id === b.id;
  if (a.kind !== 'augment' && b.kind !== 'augment') return a.key === b.key;
  return false;
}

function preventShiftSelection(e: ReactMouseEvent<HTMLElement> | ReactPointerEvent<HTMLElement>) {
  if (e.shiftKey) {
    e.preventDefault();
    window.getSelection()?.removeAllRanges();
  }
}

export function CurrencyTray({
  manifest,
  phase2,
  item,
  base,
  classData,
  ctx,
  PanelFrame,
  Heading,
  onStartDrag,
}: CurrencyTrayProps) {
  const { t, dataLang } = useT();
  const tab = useUI((s) => s.trayTab);
  const setTab = useUI((s) => s.setTrayTab);
  const dispatchTutorial = useUI((s) => s.dispatchTutorial);
  const practicePlan = useUI((s) => s.practicePlan);
  const trayJumpRequest = useUI((s) => s.trayJumpRequest);
  const clearTrayJumpRequest = useUI((s) => s.clearTrayJumpRequest);
  const trayRootRef = useRef<HTMLElement | null>(null);
  const [essTier, setEssTier] = useState<'all' | EssenceTier>('all');
  const [essQuery, setEssQuery] = useState('');
  const [augQuery, setAugQuery] = useState('');
  const [augCompatibleOnly, setAugCompatibleOnly] = useState(true);
  const [showCatalysts, setShowCatalysts] = useState(false);
  const [hoverTip, setHoverTip] = useState<TrayHoverTip | null>(null);

  const showHoverTip = (
    kind: TrayHoverTip['kind'],
    key: string,
    targetEl: HTMLElement,
  ) => {
    const r = targetEl.getBoundingClientRect();
    const trayRect = trayRootRef.current?.getBoundingClientRect();
    const left = Math.round((trayRect ? trayRect.right : r.right) + 8);
    const maxTop = typeof window !== 'undefined' ? window.innerHeight - 230 : 760;
    const top = Math.max(76, Math.min(maxTop, Math.round(r.top)));
    setHoverTip({ kind, key, top, left });
  };

  useEffect(() => {
    setHoverTip(null);
  }, [tab]);

  const heldTool = useUI((s) => s.heldTool);
  const draggingTool = useUI((s) => s.draggingTool);
  const setHeldTool = useUI((s) => s.setHeldTool);
  const setHoveredTool = useUI((s) => s.setHoveredTool);

  const activeOmens = useBench((s) => s.activeOmens);
  const pinnedOmens = useBench((s) => s.pinnedOmens);
  const usableOnly = useBench((s) => s.settings.usableOnly);
  const perfMode = useBench((s) => s.settings.performanceMode);
  const setUsableOnly = useBench((s) => s.setUsableOnly);
  const toggleOmen = useBench((s) => s.toggleOmen);
  const togglePinOmen = useBench((s) => s.togglePinOmen);
  const clearActiveOmens = useBench((s) => s.clearActiveOmens);

  // Live Craft Advisor guidance highlights (paused during deviation or once all steps are complete)
  const activeAdvisorStep = useMemo(() => {
    if (!practicePlan || practicePlan.deviation) return null;
    return practicePlan.steps.find((s) => !practicePlan.checkedIds[s.id]) ?? null;
  }, [practicePlan]);

  const activeAdvisorTargets = useMemo(() => {
    if (!activeAdvisorStep) return [];
    return resolveStepHighlightTargets(
      activeAdvisorStep,
      item,
      base,
      { manifest, phase2 },
      activeOmens,
    );
  }, [activeAdvisorStep, item, base, manifest, phase2, activeOmens]);

  const highlightedTargetIds = useMemo(
    () => new Set(activeAdvisorTargets.map((tg) => tg.id)),
    [activeAdvisorTargets],
  );

  const highlightedClosedTabs = useMemo(() => {
    const set = new Set<AdvisorTabId>();
    for (const tg of activeAdvisorTargets) {
      if (tg.tab !== tab) set.add(tg.tab);
    }
    return set;
  }, [activeAdvisorTargets, tab]);

  const highlightedHiddenEssenceTiers = useMemo(() => {
    const set = new Set<EssenceTier>();
    if (tab !== 'essences' || essTier === 'all') return set;
    for (const tg of activeAdvisorTargets) {
      if (tg.kind === 'essence' && tg.subTier && tg.subTier !== essTier) {
        set.add(tg.subTier);
      }
    }
    return set;
  }, [activeAdvisorTargets, tab, essTier]);

  const activeStepBadgeText = activeAdvisorStep
    ? t('advisor.tray.stepBadge', { n: activeAdvisorStep.stepNumber })
    : '';

  // Consume Checklist jump requests: switch tab, clear obscuring filters, scroll highlighted item into view
  useEffect(() => {
    if (!trayJumpRequest) return;
    if (trayJumpRequest.tab === 'essences') {
      setEssQuery('');
      if (trayJumpRequest.subTier && essTier !== 'all' && essTier !== trayJumpRequest.subTier) {
        setEssTier(trayJumpRequest.subTier);
      }
    } else if (trayJumpRequest.tab === 'sockets') {
      setAugQuery('');
      setAugCompatibleOnly(true);
      if (trayJumpRequest.targetId.startsWith('quality:') && trayJumpRequest.targetId.includes('catalyst')) {
        setShowCatalysts(true);
      }
    }

    const prefersReduced =
      perfMode ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    const raf = window.requestAnimationFrame(() => {
      const root = trayRootRef.current;
      if (root) {
        let el = root.querySelector(
          `[data-advisor-target-id="${trayJumpRequest.targetId}"]`,
        ) as HTMLElement | null;
        if (!el) {
          el = root.querySelector('[data-advisor-highlight="true"]') as HTMLElement | null;
        }
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({
            block: 'nearest',
            behavior: prefersReduced ? 'auto' : 'smooth',
          });
        }
      }
      clearTrayJumpRequest();
    });

    return () => window.cancelAnimationFrame(raf);
  }, [trayJumpRequest, essTier, perfMode, clearTrayJumpRequest]);

  const currencies = manifest?.currencies ?? [];
  const ctxWithOmens = useMemo(
    () => (ctx ? { ...ctx, activeOmens } : null),
    [ctx, activeOmens],
  );

  const grouped = useMemo(() => {
    const gMap = new Map<CurrencyGroup, Map<string, CurrencyMeta[]>>();
    for (const g of GROUP_ORDER) gMap.set(g.id, new Map());
    for (const c of currencies) {
      if (usableOnly && (!item || !ctxWithOmens || !canApply(item, c.key, ctxWithOmens).ok)) {
        continue;
      }
      const famMap = gMap.get(c.group);
      if (!famMap) continue;
      const arr = famMap.get(c.family) ?? [];
      arr.push(c);
      famMap.set(c.family, arr);
    }
    return gMap;
  }, [currencies, usableOnly, item, ctxWithOmens]);

  const visibleOrbsCount = useMemo(() => {
    let n = 0;
    for (const famMap of grouped.values()) {
      for (const list of famMap.values()) n += list.length;
    }
    return n;
  }, [grouped]);

  const visibleOmenGroups = useMemo(() => {
    return OMEN_GROUPS.map((grp) => {
      const list = (phase2?.omens ?? []).filter((o) => {
        if (o.group !== grp.id) return false;
        if (usableOnly && !isOmenUsableOnItem(item, o, ctxWithOmens)) return false;
        return true;
      });
      return { grp, list };
    }).filter((x) => x.list.length > 0);
  }, [phase2, usableOnly, item, ctxWithOmens]);

  const holdingLabel = useMemo(() => {
    if (!heldTool) return null;
    if (heldTool.kind === 'orb') return currencies.find((c) => c.key === heldTool.key)?.name[dataLang] ?? heldTool.key;
    if (heldTool.kind === 'essence') return phase2?.essences.find((e) => e.key === heldTool.key)?.name[dataLang] ?? heldTool.key;
    if (heldTool.kind === 'quality') return phase2?.qualityCurrencies.find((q) => q.key === heldTool.key)?.name[dataLang] ?? heldTool.key;
    if (heldTool.kind === 'augment') return phase2?.augments.find((a) => a.id === heldTool.id)?.name[dataLang] ?? heldTool.id;
    return phase2?.leagueItems.find((l) => l.key === heldTool.key)?.name[dataLang] ?? heldTool.key;
  }, [heldTool, currencies, phase2, dataLang]);

  const classLabel = classData?.classMeta.label[dataLang] ?? base?.itemClass ?? '';

  const essencePreviewMap = useMemo(() => {
    const map = new Map<string, EssencePreviewForItem>();
    for (const ess of phase2?.essences ?? []) {
      map.set(
        ess.key,
        resolveEssencePreviewForItem(ess, item, base, ctx?.mods ?? null, phase2, {
          allMods: ctx?.allMods,
          statsEn: classData?.statsEn,
          statsEs: classData?.statsEs,
        }),
      );
    }
    return map;
  }, [phase2, item, base, ctx?.mods, ctx?.allMods, classData?.statsEn, classData?.statsEs]);

  const filteredEssences = useMemo(() => {
    const list = phase2?.essences ?? [];
    return list.filter((e) => {
      if (essTier !== 'all' && e.tier !== essTier) return false;
      if (usableOnly && (!item || !ctxWithOmens || !canApplyEssence(item, e, ctxWithOmens).ok)) {
        return false;
      }
      const prev = essencePreviewMap.get(e.key);
      if (!prev) return true;
      return matchesEssenceSearch(prev, essQuery);
    });
  }, [phase2, essTier, essQuery, usableOnly, item, ctxWithOmens, essencePreviewMap]);

  const filteredAugments = useMemo(() => {
    const list = phase2?.augments ?? [];
    const q = augQuery.trim().toLowerCase();
    return list.filter((a) => {
      if (usableOnly) {
        if (!item || !base || !canSocketAugment(item, a, base).ok) return false;
      } else if (augCompatibleOnly && base && !matchAugmentEffectForBase(a, base)) {
        return false;
      }
      if (!q) return true;
      return (
        a.name.en.toLowerCase().includes(q) ||
        a.name.es.toLowerCase().includes(q) ||
        a.effects.some((ef) =>
          ef.text[dataLang].some((line) => line.toLowerCase().includes(q)),
        )
      );
    });
  }, [phase2, item, base, usableOnly, augCompatibleOnly, augQuery, dataLang]);

  const basicQuality = useMemo(
    () =>
      (phase2?.qualityCurrencies ?? []).filter((q) => {
        if (q.kind.includes('catalyst')) return false;
        if (usableOnly && (!item || !base || !canApplyQualityCurrency(item, q, base).ok)) return false;
        return true;
      }),
    [phase2, usableOnly, item, base],
  );
  const catalysts = useMemo(
    () =>
      (phase2?.qualityCurrencies ?? []).filter((q) => {
        if (!q.kind.includes('catalyst')) return false;
        if (usableOnly && (!item || !base || !canApplyQualityCurrency(item, q, base).ok)) return false;
        return true;
      }),
    [phase2, usableOnly, item, base],
  );
  const abyssalItems = useMemo(
    () =>
      (phase2?.leagueItems ?? []).filter((l) => {
        if (l.league !== 'abyssal') return false;
        if (usableOnly && (!item || !ctxWithOmens || !canApplyBone(item, l, ctxWithOmens).ok)) return false;
        return true;
      }),
    [phase2, usableOnly, item, ctxWithOmens],
  );
  const conquerorItems = useMemo(
    () =>
      (phase2?.leagueItems ?? []).filter((l) => {
        if (l.league !== 'conquerors') return false;
        if (usableOnly && (!item || !ctxWithOmens || !canApplyConquerorItem(item, l, ctxWithOmens).ok)) return false;
        return true;
      }),
    [phase2, usableOnly, item, ctxWithOmens],
  );

  const tutorialBoneKey = useMemo(() => {
    const usable = abyssalItems.filter((li) => !item || !ctxWithOmens || canApplyBone(item, li, ctxWithOmens).ok);
    const pool = usable.length > 0 ? usable : abyssalItems;
    const preferred = pool.find((li) => li.key === 'preserved_rib' || li.key === 'gnawed_rib');
    return (preferred ?? pool[0])?.key ?? null;
  }, [abyssalItems, item, ctxWithOmens]);

  const tutorialCowKey = useMemo(() => {
    const usable = conquerorItems.filter(
      (li) => !item || !ctxWithOmens || canApplyConquerorItem(item, li, ctxWithOmens).ok,
    );
    const pool = usable.length > 0 ? usable : conquerorItems;
    const preferred =
      pool.find((li) => li.key === 'bloodvial_eldra') ??
      pool.find((li) => li.action === 'bloodvial') ??
      pool.find((li) => li.action === 'forgemark');
    return (preferred ?? pool[0])?.key ?? null;
  }, [conquerorItems, item, ctxWithOmens]);

  const renderEmptyUsable = () => (
    <div className={styles.trayEmptyState} data-tray-empty-usable="true">
      <p>{t('tray.usableOnly.empty')}</p>
      <button
        type="button"
        className={styles.trayEmptyResetBtn}
        data-usable-only-reset="true"
        onClick={() => setUsableOnly(false)}
      >
        {t('tray.usableOnly.disable')}
      </button>
    </div>
  );

  return (
    <aside ref={trayRootRef} className={styles.leftCol} onMouseDown={preventShiftSelection}>
      <PanelFrame region="left">
        <div className={styles.panelPad}>
          <div className={styles.trayHeaderRow}>
            <Heading level={2}>{t('tray.title')}</Heading>
            <button
              type="button"
              className={`${styles.usableToggleBtn} ${usableOnly ? styles.usableToggleActive : ''}`}
              aria-pressed={usableOnly}
              title={t('tray.usableOnly.tooltip')}
              data-usable-only-toggle="true"
              data-tutorial-target="usable-only"
              onClick={() => {
                const next = !usableOnly;
                setUsableOnly(next);
                if (next) dispatchTutorial({ type: 'USABLE_ONLY_ENABLED' });
              }}
            >
              <span className={styles.usableToggleDot} aria-hidden="true" />
              <span>{t('tray.usableOnly')}</span>
            </button>
          </div>

          <div className={styles.trayTabs5} role="tablist">
            {(
              [
                { id: 'orbs', labelKey: 'tray.tab.orbs', tutTarget: 'tray-tab-orbs' },
                { id: 'omens', labelKey: 'tray.tab.omens', tutTarget: undefined },
                { id: 'essences', labelKey: 'tray.tab.essences', tutTarget: undefined },
                { id: 'sockets', labelKey: 'tray.tab.sockets', tutTarget: undefined },
                { id: 'leagues', labelKey: 'tray.tab.leagues', tutTarget: 'tray-tab-leagues' },
              ] as const
            ).map((tDef) => {
              const isTabHighlighted = highlightedClosedTabs.has(tDef.id);
              return (
                <button
                  key={tDef.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === tDef.id}
                  data-tray-tab={tDef.id}
                  data-advisor-tab-highlight={isTabHighlighted ? 'true' : undefined}
                  data-tutorial-target={tDef.tutTarget}
                  className={`${styles.trayTab} ${tab === tDef.id ? styles.trayTabActive : ''} ${
                    isTabHighlighted ? `${styles.trayTabAdvisorHighlight} is-advisor-tab-highlight` : ''
                  }`}
                  onClick={() => setTab(tDef.id)}
                >
                  <span className={styles.trayTabLabel}>{t(tDef.labelKey)}</span>
                  {tDef.id === 'omens' && activeOmens.length > 0 && (
                    <span className={styles.tabCountBadge}>{activeOmens.length}</span>
                  )}
                  {isTabHighlighted && (
                    <span className={styles.trayTabAdvisorDot} aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {holdingLabel && (
            <div className={styles.holdingBar}>
              <span>
                {t('tray.holding')}: <strong>{holdingLabel}</strong>
              </span>
              <button type="button" className={styles.releaseBtn} onClick={() => setHeldTool(null)}>
                {t('tray.release')}
              </button>
            </div>
          )}

          {/* ── TAB 1: ORBS ── */}
          {tab === 'orbs' && (
            <>
              <p className={styles.trayHint}>{t('tray.hint')}</p>
              <div className={styles.trayScroll}>
                {usableOnly && visibleOrbsCount === 0 ? (
                  renderEmptyUsable()
                ) : (
                  GROUP_ORDER.map((group) => {
                    const famMap = grouped.get(group.id);
                    if (!famMap || famMap.size === 0) return null;
                    return (
                      <section key={group.id} className={styles.currencySection}>
                        <h3 className={styles.currencyGroupLabel}>{t(group.labelKey)}</h3>
                        <div className={styles.familyList}>
                          {[...famMap.entries()].map(([family, list]) => (
                            <div key={family} className={styles.familyRow}>
                              {list.map((c) => {
                                const tool: BenchTool = { kind: 'orb', key: c.key };
                                const legalRes = item && ctxWithOmens ? canApply(item, c.key, ctxWithOmens) : null;
                                const isIllegal = legalRes !== null && !legalRes.ok;
                                const isActive = toolEquals(heldTool, tool) || toolEquals(draggingTool, tool);
                                const minLvl = CURRENCY_MIN_MOD_LEVEL[c.key];
                                const titleParts = [
                                  c.name[dataLang],
                                  c.description[dataLang],
                                  minLvl > 0 ? `${t('tray.minModLvl')}: ${minLvl}` : '',
                                  isIllegal && legalRes && !legalRes.ok ? `⚠ ${t(legalRes.reason)}` : '',
                                ].filter(Boolean);

                                const targetId = `orb:${c.key}`;
                                const isAdvisorHL = highlightedTargetIds.has(targetId);

                                return (
                                  <button
                                    key={c.key}
                                    type="button"
                                    data-orb-key={c.key}
                                    data-advisor-target-id={targetId}
                                    data-advisor-highlight={isAdvisorHL ? 'true' : undefined}
                                    data-tutorial-target={
                                      c.key === 'transmutation' ||
                                      c.key === 'augmentation' ||
                                      c.key === 'regal' ||
                                      c.key === 'exalted' ||
                                      c.key === 'alchemy'
                                        ? `orb-${c.key}`
                                        : undefined
                                    }
                                    className={`${styles.orbTile} ${isActive ? styles.orbTileActive : ''} ${
                                      isIllegal ? styles.orbTileIllegal : ''
                                    } ${isAdvisorHL ? `${styles.advisorHighlight} is-advisor-highlight` : ''}`}
                                    aria-pressed={isActive}
                                    title={titleParts.join('\n')}
                                    onMouseEnter={() => setHoveredTool(tool)}
                                    onMouseLeave={() => setHoveredTool(null)}
                                    onMouseDown={preventShiftSelection}
                                    onPointerDown={(e) => {
                                      if (e.button !== 0) return;
                                      preventShiftSelection(e);
                                      onStartDrag(tool, e);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setHeldTool(toolEquals(heldTool, tool) ? null : tool);
                                      }
                                    }}
                                  >
                                    {isAdvisorHL && activeStepBadgeText && (
                                      <span className={styles.advisorStepMicroTag} aria-hidden="true">
                                        {activeStepBadgeText}
                                      </span>
                                    )}
                                    <div className={styles.orbSpriteWrap}>
                                      <ItemSprite
                                        icon={c.icon}
                                        remoteIcon={c.remoteIcon}
                                        alt={c.name[dataLang]}
                                        className={styles.orbSprite}
                                        draggable={false}
                                      />
                                      {c.tier === 'greater' && (
                                        <span className={`${styles.tierBadge} ${styles.tierGreater}`} title={t('tray.tier.greater')}>
                                          G
                                        </span>
                                      )}
                                      {c.tier === 'perfect' && (
                                        <span className={`${styles.tierBadge} ${styles.tierPerfect}`} title={t('tray.tier.perfect')}>
                                          P
                                        </span>
                                      )}
                                    </div>
                                    <span className={styles.orbLabel}>
                                      {c.tier === 'base'
                                        ? c.name[dataLang].replace(/^Orb of /, '').replace(/ Orb$/, '')
                                        : c.tier === 'greater'
                                        ? `${t('tray.tier.greater')} (${minLvl}+)`
                                        : `${t('tray.tier.perfect')} (${minLvl}+)`}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ))}
                        </div>
                      </section>
                    );
                  })
                )}
              </div>
            </>
          )}

          {/* ── TAB 2: RITUAL OMENS ── */}
          {tab === 'omens' && (
            <>
              <p className={styles.trayHint}>{t('tray.omens.hint')}</p>
              {activeOmens.length > 0 && (
                <div className={styles.omensTopBar}>
                  <span>{t('tray.omens.active')}: <strong>{activeOmens.length}</strong></span>
                  <button type="button" className={styles.releaseBtn} onClick={clearActiveOmens}>
                    {t('tray.omens.clearAll')}
                  </button>
                </div>
              )}
              <div className={styles.trayScroll}>
                {usableOnly && visibleOmenGroups.length === 0 ? (
                  renderEmptyUsable()
                ) : (
                  visibleOmenGroups.map(({ grp, list }) => (
                    <section key={grp.id} className={styles.currencySection}>
                      <h3 className={styles.currencyGroupLabel}>{t(grp.labelKey)}</h3>
                      <div className={styles.omenList}>
                        {list.map((om) => {
                          const isOn = activeOmens.includes(om.key);
                          const isPinned = pinnedOmens.includes(om.key);
                          const isUnusable = !isOmenUsableOnItem(item, om, ctxWithOmens);
                          const targetId = `omen:${om.key}`;
                          const isAdvisorHL = highlightedTargetIds.has(targetId);
                          const liveNote = resolveOmenLiveNote(
                            om,
                            item,
                            ctx?.allMods ?? ctx?.mods ?? null,
                            ctx?.implicitMods ?? null,
                            classData?.statsEn,
                            classData?.statsEs,
                          );
                          return (
                            <div
                              key={om.key}
                              data-omen-key={om.key}
                              data-advisor-target-id={targetId}
                              data-advisor-highlight={isAdvisorHL ? 'true' : undefined}
                              className={`${styles.omenRow} ${isOn ? styles.omenRowActive : ''} ${
                                isUnusable ? styles.orbTileIllegal : ''
                              } ${isAdvisorHL ? `${styles.advisorHighlight} is-advisor-highlight` : ''}`}
                              onMouseEnter={(e) => showHoverTip('omen', om.key, e.currentTarget)}
                              onMouseLeave={() => setHoverTip((cur) => (cur?.key === om.key ? null : cur))}
                            >
                              {isAdvisorHL && activeStepBadgeText && (
                                <span className={styles.advisorStepMicroTag} aria-hidden="true">
                                  {activeStepBadgeText}
                                </span>
                              )}
                              <button
                                type="button"
                                className={styles.omenToggleBtn}
                                aria-pressed={isOn}
                                onMouseDown={preventShiftSelection}
                                onClick={() => toggleOmen(om.key)}
                              >
                                <ItemSprite
                                  icon={om.icon}
                                  remoteIcon={om.remoteIcon}
                                  alt=""
                                  className={styles.omenSprite}
                                  draggable={false}
                                />
                                <span className={styles.omenTextCol}>
                                  <span className={styles.omenName}>{om.name[dataLang]}</span>
                                  <span className={styles.omenDesc}>{om.description[dataLang]}</span>
                                  {liveNote && (
                                    <span className={styles.trayLiveTargetNote} data-omen-live-note={om.key}>
                                      {t(liveNote.summaryKey, liveNote.summaryParams)}
                                      {liveNote.targetModText ? `: ${liveNote.targetModText[dataLang]}` : ''}
                                    </span>
                                  )}
                                </span>
                              </button>
                              <button
                                type="button"
                                className={`${styles.omenPinBtn} ${isPinned ? styles.omenPinActive : ''}`}
                                onClick={() => togglePinOmen(om.key)}
                                title={isPinned ? t('tray.omens.unpin') : t('tray.omens.pin')}
                                aria-label={isPinned ? t('tray.omens.unpin') : t('tray.omens.pin')}
                                aria-pressed={isPinned}
                              >
                                {isPinned ? '📌' : '📍'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))
                )}
              </div>
            </>
          )}

          {/* ── TAB 3: ESSENCES ── */}
          {tab === 'essences' && (
            <>
              <input
                type="text"
                className={styles.traySearchInput}
                placeholder={t('tray.essences.search')}
                value={essQuery}
                onChange={(e) => setEssQuery(e.target.value)}
              />
              <div className={styles.tierFilterRow}>
                {ESSENCE_TIERS.map((tr) => {
                  const isTierHinted = tr !== 'all' && highlightedHiddenEssenceTiers.has(tr);
                  return (
                    <button
                      key={tr}
                      type="button"
                      data-essence-tier-chip={tr}
                      data-advisor-tier-highlight={isTierHinted ? 'true' : undefined}
                      className={`${styles.filterChipSmall} ${essTier === tr ? styles.filterChipActive : ''} ${
                        isTierHinted ? `${styles.advisorTierChipHighlight} is-advisor-highlight` : ''
                      }`}
                      onClick={() => setEssTier(tr)}
                    >
                      {tr === 'all' ? t('tray.essences.all') : t(`tray.essences.tier.${tr}`)}
                    </button>
                  );
                })}
              </div>
              <div className={styles.trayScroll}>
                {filteredEssences.length === 0 && usableOnly ? (
                  renderEmptyUsable()
                ) : (
                  <div className={styles.essenceGrid}>
                    {filteredEssences.map((ess) => {
                      const tool: BenchTool = { kind: 'essence', key: ess.key };
                      const legalRes = item && ctxWithOmens ? canApplyEssence(item, ess, ctxWithOmens) : null;
                      const isIllegal = legalRes !== null && !legalRes.ok;
                      const isActive = toolEquals(heldTool, tool) || toolEquals(draggingTool, tool);
                      const targetId = `essence:${ess.key}`;
                      const isAdvisorHL = highlightedTargetIds.has(targetId);
                      const essPrev = essencePreviewMap.get(ess.key);
                      const sideTag = essPrev?.side === 'prefix' ? 'P' : essPrev?.side === 'suffix' ? 'S' : null;
                      return (
                        <button
                          key={ess.key}
                          type="button"
                          data-essence-key={ess.key}
                          data-essence-tier={ess.tier}
                          data-essence-applicable={essPrev?.applicable ? 'true' : 'false'}
                          data-essence-conflict={essPrev?.hasGroupConflict ? 'true' : 'false'}
                          data-advisor-target-id={targetId}
                          data-advisor-highlight={isAdvisorHL ? 'true' : undefined}
                          className={`${styles.essenceRow} ${isActive ? styles.orbTileActive : ''} ${
                            isIllegal ? styles.orbTileIllegal : ''
                          } ${isAdvisorHL ? `${styles.advisorHighlight} is-advisor-highlight` : ''}`}
                          onMouseEnter={(e) => {
                            setHoveredTool(tool);
                            showHoverTip('essence', ess.key, e.currentTarget);
                          }}
                          onMouseLeave={() => {
                            setHoveredTool(null);
                            setHoverTip((cur) => (cur?.key === ess.key ? null : cur));
                          }}
                          onMouseDown={preventShiftSelection}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return;
                            preventShiftSelection(e);
                            onStartDrag(tool, e);
                          }}
                        >
                          {isAdvisorHL && activeStepBadgeText && (
                            <span className={styles.advisorStepMicroTag} aria-hidden="true">
                              {activeStepBadgeText}
                            </span>
                          )}
                          <ItemSprite
                            icon={ess.icon}
                            remoteIcon={ess.remoteIcon}
                            alt=""
                            className={styles.omenSprite}
                            draggable={false}
                          />
                          <span className={styles.omenTextCol}>
                            <span className={styles.omenName}>{ess.name[dataLang]}</span>
                            <span className={styles.omenDesc}>
                              {ess.mode === 'reroll_rare' ? 'Rare −1/+1' : 'Magic → Rare'} · {t(`tray.essences.tier.${ess.tier}`)}
                            </span>
                            {essPrev?.applicable ? (
                              <span
                                className={styles.essenceModLine}
                                data-essence-mod-line="true"
                              >
                                {sideTag && (
                                  <span
                                    className={`${styles.essenceSidePill} ${
                                      sideTag === 'P' ? styles.essenceSidePrefix : styles.essenceSideSuffix
                                    }`}
                                  >
                                    {sideTag}
                                  </span>
                                )}
                                <span className={styles.essenceModText}>
                                  {essPrev.compactModText[dataLang]}
                                </span>
                              </span>
                            ) : (
                              <span
                                className={styles.essenceNotApplicable}
                                data-essence-mod-line="true"
                              >
                                {t('tray.essences.notApplicable', { cls: classLabel })}
                              </span>
                            )}
                            {essPrev?.hasGroupConflict && (
                              <span
                                className={styles.essenceConflictTag}
                                data-essence-conflict-badge="true"
                              >
                                ⚠ {t('tray.essences.conflictBadge')}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* ── TAB 4: SOCKETS, QUALITY, CATALYSTS, RUNES & SOUL CORES ── */}
          {tab === 'sockets' && (
            <div className={styles.trayScroll}>
              {usableOnly && basicQuality.length === 0 && catalysts.length === 0 && filteredAugments.length === 0 ? (
                renderEmptyUsable()
              ) : (
                <>
                  {basicQuality.length > 0 && (
                    <section className={styles.currencySection}>
                      <h3 className={styles.currencyGroupLabel}>{t('tray.sockets.qualityGroup')}</h3>
                      <div className={styles.familyRow}>
                        {basicQuality.map((q) => {
                          const tool: BenchTool = { kind: 'quality', key: q.key };
                          const legalRes = item && base ? canApplyQualityCurrency(item, q, base) : null;
                          const isIllegal = legalRes !== null && !legalRes.ok;
                          const isActive = toolEquals(heldTool, tool) || toolEquals(draggingTool, tool);
                          const targetId = `quality:${q.key}`;
                          const isAdvisorHL = highlightedTargetIds.has(targetId);
                          return (
                            <button
                              key={q.key}
                              type="button"
                              data-quality-key={q.key}
                              data-advisor-target-id={targetId}
                              data-advisor-highlight={isAdvisorHL ? 'true' : undefined}
                              className={`${styles.orbTile} ${isActive ? styles.orbTileActive : ''} ${
                                isIllegal ? styles.orbTileIllegal : ''
                              } ${isAdvisorHL ? `${styles.advisorHighlight} is-advisor-highlight` : ''}`}
                              title={`${q.name[dataLang]}\n${q.description[dataLang]}${
                                isIllegal && legalRes && !legalRes.ok ? `\n⚠ ${t(legalRes.reason)}` : ''
                              }`}
                              onMouseEnter={() => setHoveredTool(tool)}
                              onMouseLeave={() => setHoveredTool(null)}
                              onMouseDown={preventShiftSelection}
                              onPointerDown={(e) => {
                                if (e.button !== 0) return;
                                preventShiftSelection(e);
                                onStartDrag(tool, e);
                              }}
                            >
                              {isAdvisorHL && activeStepBadgeText && (
                                <span className={styles.advisorStepMicroTag} aria-hidden="true">
                                  {activeStepBadgeText}
                                </span>
                              )}
                              <div className={styles.orbSpriteWrap}>
                                <ItemSprite icon={q.icon} remoteIcon={q.remoteIcon} alt="" className={styles.orbSprite} draggable={false} />
                              </div>
                              <span className={styles.orbLabel}>{q.name[dataLang]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {catalysts.length > 0 && (
                    <section className={styles.currencySection}>
                      <button
                        type="button"
                        className={styles.collapsibleHeader}
                        onClick={() => setShowCatalysts((v) => !v)}
                      >
                        <span>{showCatalysts ? '▾' : '▸'} {t('tray.sockets.catalystsGroup')} ({catalysts.length})</span>
                      </button>
                      {showCatalysts && (
                        <div className={styles.catalystGrid}>
                          {catalysts.map((q) => {
                            const tool: BenchTool = { kind: 'quality', key: q.key };
                            const legalRes = item && base ? canApplyQualityCurrency(item, q, base) : null;
                            const isIllegal = legalRes !== null && !legalRes.ok;
                            const isActive = toolEquals(heldTool, tool) || toolEquals(draggingTool, tool);
                            return (
                              <button
                                key={q.key}
                                type="button"
                                className={`${styles.miniCatBtn} ${isActive ? styles.orbTileActive : ''} ${
                                  isIllegal ? styles.orbTileIllegal : ''
                                }`}
                                title={`${q.name[dataLang]}\n${q.description[dataLang]}`}
                                onMouseEnter={() => setHoveredTool(tool)}
                                onMouseLeave={() => setHoveredTool(null)}
                                onMouseDown={preventShiftSelection}
                                onPointerDown={(e) => {
                                  if (e.button !== 0) return;
                                  preventShiftSelection(e);
                                  onStartDrag(tool, e);
                                }}
                              >
                                <ItemSprite icon={q.icon} remoteIcon={q.remoteIcon} alt="" className={styles.miniCatIcon} draggable={false} />
                                <span>{q.name[dataLang].replace(/^Refined /, '').replace(/ Catalyst$/, '')}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  )}

                  {(!usableOnly || filteredAugments.length > 0) && (
                    <section className={styles.currencySection}>
                      <div className={styles.augHeadRow}>
                        <h3 className={styles.currencyGroupLabel}>{t('tray.sockets.augmentsGroup')}</h3>
                        {!usableOnly && (
                          <button
                            type="button"
                            className={styles.filterChipSmall}
                            onClick={() => setAugCompatibleOnly((v) => !v)}
                          >
                            {augCompatibleOnly ? t('tray.sockets.compatibleOnly') : t('tray.sockets.showAll')}
                          </button>
                        )}
                      </div>
                      <input
                        type="text"
                        className={styles.traySearchInput}
                        placeholder={t('tray.sockets.searchAug')}
                        value={augQuery}
                        onChange={(e) => setAugQuery(e.target.value)}
                      />
                      <div className={styles.omenList}>
                        {filteredAugments.slice(0, 80).map((aug) => {
                          const tool: BenchTool = { kind: 'augment', id: aug.id };
                          const eff = base ? matchAugmentEffectForBase(aug, base) : null;
                          const legalRes = item && base ? canSocketAugment(item, aug, base) : null;
                          const isIllegal = legalRes !== null && !legalRes.ok;
                          const isActive = toolEquals(heldTool, tool) || toolEquals(draggingTool, tool);
                          const isAdvisorHL =
                            highlightedTargetIds.has('augment:compatible') && Boolean(eff) && !isIllegal;
                          return (
                            <button
                              key={aug.id}
                              type="button"
                              data-advisor-target-id={isAdvisorHL ? 'augment:compatible' : undefined}
                              data-advisor-highlight={isAdvisorHL ? 'true' : undefined}
                              className={`${styles.essenceRow} ${isActive ? styles.orbTileActive : ''} ${
                                isIllegal ? styles.orbTileIllegal : ''
                              } ${isAdvisorHL ? `${styles.advisorHighlight} is-advisor-highlight` : ''}`}
                              title={`${aug.name[dataLang]}\n${eff ? eff.text[dataLang].join('\n') : ''}`}
                              onMouseEnter={() => setHoveredTool(tool)}
                              onMouseLeave={() => setHoveredTool(null)}
                              onMouseDown={preventShiftSelection}
                              onPointerDown={(e) => {
                                if (e.button !== 0) return;
                                preventShiftSelection(e);
                                onStartDrag(tool, e);
                              }}
                            >
                              {isAdvisorHL && activeStepBadgeText && (
                                <span className={styles.advisorStepMicroTag} aria-hidden="true">
                                  {activeStepBadgeText}
                                </span>
                              )}
                              <ItemSprite icon={aug.icon} remoteIcon={aug.remoteIcon} alt="" className={styles.omenSprite} draggable={false} />
                              <span className={styles.omenTextCol}>
                                <span className={styles.omenName}>{aug.name[dataLang]}</span>
                                <span className={styles.omenDesc}>
                                  {eff ? eff.text[dataLang][0] : aug.kind}
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          )}

          {/* ── TAB 5: LEAGUES (0.3.0 ABYSSAL & 1.0 CONQUERORS) ── */}
          {tab === 'leagues' && (
            <div className={styles.trayScroll}>
              {usableOnly && abyssalItems.length === 0 && conquerorItems.length === 0 ? (
                renderEmptyUsable()
              ) : (
                <>
                  {abyssalItems.length > 0 && (
                    <section className={styles.currencySection}>
                      <h3 className={styles.currencyGroupLabel}>{t('tray.leagues.abyssal')}</h3>
                      <div className={styles.omenList}>
                        {abyssalItems.map((li) => {
                          const tool: BenchTool = { kind: 'league', key: li.key };
                          const legalRes = item && ctxWithOmens ? canApplyBone(item, li, ctxWithOmens) : null;
                          const isIllegal = legalRes !== null && !legalRes.ok;
                          const isActive = toolEquals(heldTool, tool) || toolEquals(draggingTool, tool);
                          const targetId = `league:${li.key}`;
                          const isAdvisorHL = highlightedTargetIds.has(targetId);
                          const leagueInfo = resolveLeagueItemInfo(li, base);
                          return (
                            <button
                              key={li.key}
                              type="button"
                              data-league-key={li.key}
                              data-advisor-target-id={targetId}
                              data-advisor-highlight={isAdvisorHL ? 'true' : undefined}
                              data-tutorial-target={li.key === tutorialBoneKey ? 'tutorial-abyssal-bone' : undefined}
                              className={`${styles.essenceRow} ${isActive ? styles.orbTileActive : ''} ${
                                isIllegal ? styles.orbTileIllegal : ''
                              } ${isAdvisorHL ? `${styles.advisorHighlight} is-advisor-highlight` : ''}`}
                              onMouseEnter={(e) => {
                                setHoveredTool(tool);
                                showHoverTip('league', li.key, e.currentTarget);
                              }}
                              onMouseLeave={() => {
                                setHoveredTool(null);
                                setHoverTip((cur) => (cur?.key === li.key ? null : cur));
                              }}
                              onMouseDown={preventShiftSelection}
                              onPointerDown={(e) => {
                                if (e.button !== 0) return;
                                preventShiftSelection(e);
                                onStartDrag(tool, e);
                              }}
                            >
                              {isAdvisorHL && activeStepBadgeText && (
                                <span className={styles.advisorStepMicroTag} aria-hidden="true">
                                  {activeStepBadgeText}
                                </span>
                              )}
                              <ItemSprite icon={li.icon} remoteIcon={li.remoteIcon} alt="" className={styles.omenSprite} draggable={false} />
                              <span className={styles.omenTextCol}>
                                <span className={styles.omenName}>{li.name[dataLang]}</span>
                                <span className={styles.leagueMetaRow}>
                                  <span
                                    className={`${styles.leagueSlotPill} ${
                                      leagueInfo.matchesCurrentBase ? styles.leagueSlotMatch : styles.leagueSlotMismatch
                                    }`}
                                  >
                                    {t(leagueInfo.slotLabelKey)}
                                  </span>
                                  {leagueInfo.minModLevel > 0 && (
                                    <span className={styles.leagueMinLvlTag}>iLvl {leagueInfo.minModLevel}+</span>
                                  )}
                                </span>
                                <span className={styles.omenDesc}>{t(leagueInfo.actionSummaryKey)}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  )}

                  {conquerorItems.length > 0 && (
                    <section className={styles.currencySection}>
                      <h3 className={styles.currencyGroupLabel}>{t('tray.leagues.conquerors')}</h3>
                      <div className={styles.omenList}>
                        {conquerorItems.map((li) => {
                          const tool: BenchTool = { kind: 'league', key: li.key };
                          const legalRes = item && ctxWithOmens ? canApplyConquerorItem(item, li, ctxWithOmens) : null;
                          const isIllegal = legalRes !== null && !legalRes.ok;
                          const isActive = toolEquals(heldTool, tool) || toolEquals(draggingTool, tool);
                          const targetId = `league:${li.key}`;
                          const isAdvisorHL = highlightedTargetIds.has(targetId);
                          const leagueInfo = resolveLeagueItemInfo(li, base);
                          return (
                            <button
                              key={li.key}
                              type="button"
                              data-league-key={li.key}
                              data-advisor-target-id={targetId}
                              data-advisor-highlight={isAdvisorHL ? 'true' : undefined}
                              data-tutorial-target={li.key === tutorialCowKey ? 'tutorial-cow-item' : undefined}
                              className={`${styles.essenceRow} ${isActive ? styles.orbTileActive : ''} ${
                                isIllegal ? styles.orbTileIllegal : ''
                              } ${isAdvisorHL ? `${styles.advisorHighlight} is-advisor-highlight` : ''}`}
                              onMouseEnter={(e) => {
                                setHoveredTool(tool);
                                showHoverTip('league', li.key, e.currentTarget);
                              }}
                              onMouseLeave={() => {
                                setHoveredTool(null);
                                setHoverTip((cur) => (cur?.key === li.key ? null : cur));
                              }}
                              onMouseDown={preventShiftSelection}
                              onPointerDown={(e) => {
                                if (e.button !== 0) return;
                                preventShiftSelection(e);
                                onStartDrag(tool, e);
                              }}
                            >
                              {isAdvisorHL && activeStepBadgeText && (
                                <span className={styles.advisorStepMicroTag} aria-hidden="true">
                                  {activeStepBadgeText}
                                </span>
                              )}
                              <ItemSprite icon={li.icon} remoteIcon={li.remoteIcon} alt="" className={styles.omenSprite} draggable={false} />
                              <span className={styles.omenTextCol}>
                                <span className={styles.omenName}>{li.name[dataLang]}</span>
                                <span className={styles.leagueMetaRow}>
                                  <span
                                    className={`${styles.leagueSlotPill} ${
                                      leagueInfo.matchesCurrentBase ? styles.leagueSlotMatch : styles.leagueSlotMismatch
                                    }`}
                                  >
                                    {t(leagueInfo.slotLabelKey)}
                                  </span>
                                  {leagueInfo.minModLevel > 0 && (
                                    <span className={styles.leagueMinLvlTag}>iLvl {leagueInfo.minModLevel}+</span>
                                  )}
                                </span>
                                <span className={styles.omenDesc}>{t(leagueInfo.actionSummaryKey)}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <p className={styles.leagueNote}>{t('tray.leagues.note')}</p>
                    </section>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </PanelFrame>

      {/* Rich Theme-Adaptive Floating Hover Tooltip for Essences, Omens & Leagues */}
      {hoverTip && (() => {
        if (hoverTip.kind === 'essence') {
          const essPrev = essencePreviewMap.get(hoverTip.key);
          if (!essPrev) return null;
          const ess = essPrev.essence;
          const legalRes = item && ctxWithOmens ? canApplyEssence(item, ess, ctxWithOmens) : null;
          return (
            <div
              className={styles.trayRichTooltip}
              style={{ top: hoverTip.top, left: hoverTip.left }}
              role="tooltip"
              data-tray-rich-tooltip="essence"
            >
              <div className={styles.trayTipHeader}>
                <strong className={styles.trayTipTitle}>{ess.name[dataLang]}</strong>
                <span className={styles.trayTipBadge}>
                  {ess.mode === 'reroll_rare' ? 'Rare −1/+1' : 'Magic → Rare'} · {t(`tray.essences.tier.${ess.tier}`)}
                </span>
              </div>
              {essPrev.applicable ? (
                <>
                  <div className={styles.trayTipModBox}>
                    <div className={styles.trayTipSideRow}>
                      <span
                        className={`${styles.essenceSidePill} ${
                          essPrev.side === 'prefix' ? styles.essenceSidePrefix : styles.essenceSideSuffix
                        }`}
                      >
                        {essPrev.side === 'prefix' ? t('tray.essences.sidePrefix') : t('tray.essences.sideSuffix')}
                      </span>
                      {essPrev.tier && (
                        <span className={styles.trayTipMeta}>
                          {t('card.mod.tier', { tier: essPrev.tier })}
                        </span>
                      )}
                      {classLabel && (
                        <span className={styles.trayTipMeta}>{classLabel}</span>
                      )}
                    </div>
                    <div className={styles.trayTipModText}>{essPrev.modText[dataLang]}</div>
                    {essPrev.tags.length > 0 && (
                      <div className={styles.trayTipTagRow}>
                        {essPrev.tags.map((tg) => (
                          <span key={tg} className={styles.trayTipTagChip}>
                            {tg}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {essPrev.hasGroupConflict && (
                    <div className={styles.trayTipConflict}>
                      ⚠{' '}
                      {essPrev.conflictBehavior === 'blocked_duplicate'
                        ? t('tray.essences.conflictBlocked', {
                            mod: essPrev.conflictingModText?.[dataLang] ?? '',
                          })
                        : t('tray.essences.conflictReroll', {
                            mod: essPrev.conflictingModText?.[dataLang] ?? '',
                          })}
                    </div>
                  )}
                </>
              ) : (
                <div className={styles.trayTipWarn}>
                  ⚠ {t('tray.essences.notApplicable', { cls: classLabel })}
                </div>
              )}
              {legalRes && !legalRes.ok && (
                <div className={styles.trayTipWarn}>⚠ {t(legalRes.reason)}</div>
              )}
            </div>
          );
        }

        if (hoverTip.kind === 'omen') {
          const om = phase2?.omens.find((x) => x.key === hoverTip.key);
          if (!om) return null;
          const liveNote = resolveOmenLiveNote(
            om,
            item,
            ctx?.allMods ?? ctx?.mods ?? null,
            ctx?.implicitMods ?? null,
            classData?.statsEn,
            classData?.statsEs,
          );
          return (
            <div
              className={styles.trayRichTooltip}
              style={{ top: hoverTip.top, left: hoverTip.left }}
              role="tooltip"
              data-tray-rich-tooltip="omen"
            >
              <div className={styles.trayTipHeader}>
                <strong className={styles.trayTipTitle}>{om.name[dataLang]}</strong>
                <span className={styles.trayTipBadge}>{t(`tray.omens.group.${om.group}`)}</span>
              </div>
              <p className={styles.trayTipBody}>{om.description[dataLang]}</p>
              {liveNote && (
                <div className={styles.trayTipLiveBox}>
                  <strong>{t('tray.omens.live.label')}:</strong>{' '}
                  {t(liveNote.summaryKey, liveNote.summaryParams)}
                  {liveNote.targetModText ? ` — ${liveNote.targetModText[dataLang]}` : ''}
                </div>
              )}
            </div>
          );
        }

        const li = phase2?.leagueItems.find((x) => x.key === hoverTip.key);
        if (!li) return null;
        const leagueInfo = resolveLeagueItemInfo(li, base);
        const legalRes =
          item && ctxWithOmens
            ? li.action === 'desecrate'
              ? canApplyBone(item, li, ctxWithOmens)
              : canApplyConquerorItem(item, li, ctxWithOmens)
            : null;
        return (
          <div
            className={styles.trayRichTooltip}
            style={{ top: hoverTip.top, left: hoverTip.left }}
            role="tooltip"
            data-tray-rich-tooltip="league"
          >
            <div className={styles.trayTipHeader}>
              <strong className={styles.trayTipTitle}>{li.name[dataLang]}</strong>
              <span
                className={`${styles.leagueSlotPill} ${
                  leagueInfo.matchesCurrentBase ? styles.leagueSlotMatch : styles.leagueSlotMismatch
                }`}
              >
                {leagueInfo.matchesCurrentBase
                  ? `✓ ${t(leagueInfo.slotLabelKey)}`
                  : t(leagueInfo.slotLabelKey)}
              </span>
            </div>
            <p className={styles.trayTipBody}>{t(leagueInfo.actionSummaryKey)}</p>
            <p className={styles.trayTipSubBody}>{li.description[dataLang]}</p>
            {leagueInfo.minModLevel > 0 && (
              <div className={styles.trayTipMeta}>
                {t('tray.minModLvl')}: {leagueInfo.minModLevel}+
              </div>
            )}
            {legalRes && !legalRes.ok && (
              <div className={styles.trayTipWarn}>⚠ {t(legalRes.reason)}</div>
            )}
          </div>
        );
      })()}
    </aside>
  );
}
