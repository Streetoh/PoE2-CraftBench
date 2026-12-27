import type { ComponentType, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import type {
  BaseItem,
  BenchTool,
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
  ctx: CraftContext | null;
  PanelFrame: ComponentType<PanelFrameProps>;
  Heading: ComponentType<HeadingProps>;
  onStartDrag: (tool: BenchTool, e: ReactPointerEvent<HTMLButtonElement>) => void;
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
  ctx,
  PanelFrame,
  Heading,
  onStartDrag,
}: CurrencyTrayProps) {
  const { t, dataLang } = useT();
  const tab = useUI((s) => s.trayTab);
  const setTab = useUI((s) => s.setTrayTab);
  const dispatchTutorial = useUI((s) => s.dispatchTutorial);
  const [essTier, setEssTier] = useState<'all' | EssenceTier>('all');
  const [essQuery, setEssQuery] = useState('');
  const [augQuery, setAugQuery] = useState('');
  const [augCompatibleOnly, setAugCompatibleOnly] = useState(true);
  const [showCatalysts, setShowCatalysts] = useState(false);

  const heldTool = useUI((s) => s.heldTool);
  const draggingTool = useUI((s) => s.draggingTool);
  const setHeldTool = useUI((s) => s.setHeldTool);
  const setHoveredTool = useUI((s) => s.setHoveredTool);

  const activeOmens = useBench((s) => s.activeOmens);
  const pinnedOmens = useBench((s) => s.pinnedOmens);
  const usableOnly = useBench((s) => s.settings.usableOnly);
  const setUsableOnly = useBench((s) => s.setUsableOnly);
  const toggleOmen = useBench((s) => s.toggleOmen);
  const togglePinOmen = useBench((s) => s.togglePinOmen);
  const clearActiveOmens = useBench((s) => s.clearActiveOmens);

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

  const filteredEssences = useMemo(() => {
    const list = phase2?.essences ?? [];
    const q = essQuery.trim().toLowerCase();
    return list.filter((e) => {
      if (essTier !== 'all' && e.tier !== essTier) return false;
      if (usableOnly && (!item || !ctxWithOmens || !canApplyEssence(item, e, ctxWithOmens).ok)) {
        return false;
      }
      if (!q) return true;
      return e.name.en.toLowerCase().includes(q) || e.name.es.toLowerCase().includes(q) || e.familyKey.includes(q);
    });
  }, [phase2, essTier, essQuery, usableOnly, item, ctxWithOmens]);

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
    <aside className={styles.leftCol} onMouseDown={preventShiftSelection}>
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
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'orbs'}
              data-tutorial-target="tray-tab-orbs"
              className={`${styles.trayTab} ${tab === 'orbs' ? styles.trayTabActive : ''}`}
              onClick={() => setTab('orbs')}
            >
              <span className={styles.trayTabLabel}>{t('tray.tab.orbs')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'omens'}
              className={`${styles.trayTab} ${tab === 'omens' ? styles.trayTabActive : ''}`}
              onClick={() => setTab('omens')}
            >
              <span className={styles.trayTabLabel}>{t('tray.tab.omens')}</span>
              {activeOmens.length > 0 && <span className={styles.tabCountBadge}>{activeOmens.length}</span>}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'essences'}
              className={`${styles.trayTab} ${tab === 'essences' ? styles.trayTabActive : ''}`}
              onClick={() => setTab('essences')}
            >
              <span className={styles.trayTabLabel}>{t('tray.tab.essences')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'sockets'}
              className={`${styles.trayTab} ${tab === 'sockets' ? styles.trayTabActive : ''}`}
              onClick={() => setTab('sockets')}
            >
              <span className={styles.trayTabLabel}>{t('tray.tab.sockets')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'leagues'}
              data-tutorial-target="tray-tab-leagues"
              className={`${styles.trayTab} ${tab === 'leagues' ? styles.trayTabActive : ''}`}
              onClick={() => setTab('leagues')}
            >
              <span className={styles.trayTabLabel}>{t('tray.tab.leagues')}</span>
            </button>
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

                                return (
                                  <button
                                    key={c.key}
                                    type="button"
                                    data-orb-key={c.key}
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
                                    }`}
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
                          return (
                            <div
                              key={om.key}
                              className={`${styles.omenRow} ${isOn ? styles.omenRowActive : ''} ${
                                isUnusable ? styles.orbTileIllegal : ''
                              }`}
                              title={om.description[dataLang]}
                            >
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
                {ESSENCE_TIERS.map((tr) => (
                  <button
                    key={tr}
                    type="button"
                    className={`${styles.filterChipSmall} ${essTier === tr ? styles.filterChipActive : ''}`}
                    onClick={() => setEssTier(tr)}
                  >
                    {tr === 'all' ? t('tray.essences.all') : t(`tray.essences.tier.${tr}`)}
                  </button>
                ))}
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
                      return (
                        <button
                          key={ess.key}
                          type="button"
                          data-essence-tier={ess.tier}
                          className={`${styles.essenceRow} ${isActive ? styles.orbTileActive : ''} ${
                            isIllegal ? styles.orbTileIllegal : ''
                          }`}
                          title={`${ess.name[dataLang]}\n${ess.description[dataLang]}${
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
                              {ess.mode === 'reroll_rare' ? 'Rare −1/+1' : 'Magic → Rare'} · {ess.tier}
                            </span>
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
                          return (
                            <button
                              key={q.key}
                              type="button"
                              data-quality-key={q.key}
                              className={`${styles.orbTile} ${isActive ? styles.orbTileActive : ''} ${
                                isIllegal ? styles.orbTileIllegal : ''
                              }`}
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
                          return (
                            <button
                              key={aug.id}
                              type="button"
                              className={`${styles.essenceRow} ${isActive ? styles.orbTileActive : ''} ${
                                isIllegal ? styles.orbTileIllegal : ''
                              }`}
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
                          return (
                            <button
                              key={li.key}
                              type="button"
                              data-league-key={li.key}
                              data-tutorial-target={li.key === tutorialBoneKey ? 'tutorial-abyssal-bone' : undefined}
                              className={`${styles.essenceRow} ${isActive ? styles.orbTileActive : ''} ${
                                isIllegal ? styles.orbTileIllegal : ''
                              }`}
                              title={`${li.name[dataLang]}\n${li.description[dataLang]}${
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
                              <ItemSprite icon={li.icon} remoteIcon={li.remoteIcon} alt="" className={styles.omenSprite} draggable={false} />
                              <span className={styles.omenTextCol}>
                                <span className={styles.omenName}>{li.name[dataLang]}</span>
                                <span className={styles.omenDesc}>{li.description[dataLang]}</span>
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
                          return (
                            <button
                              key={li.key}
                              type="button"
                              data-league-key={li.key}
                              data-tutorial-target={li.key === tutorialCowKey ? 'tutorial-cow-item' : undefined}
                              className={`${styles.essenceRow} ${isActive ? styles.orbTileActive : ''} ${
                                isIllegal ? styles.orbTileIllegal : ''
                              }`}
                              title={`${li.name[dataLang]}\n${li.description[dataLang]}${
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
                              <ItemSprite icon={li.icon} remoteIcon={li.remoteIcon} alt="" className={styles.omenSprite} draggable={false} />
                              <span className={styles.omenTextCol}>
                                <span className={styles.omenName}>{li.name[dataLang]}</span>
                                <span className={styles.omenDesc}>{li.description[dataLang]}</span>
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
    </aside>
  );
}
