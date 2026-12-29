import { useEffect, useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import type {
  AffixSide,
  AugmentMeta,
  BaseItem,
  ClassData,
  CorruptedData,
  Item,
  ModDef,
  ModRoll,
  Phase2Data,
} from '../lib/data/types';
import { matchAugmentEffectForBase } from '../lib/engine/augments-quality';
import { computeDisplayStats } from '../lib/engine/stats';
import { buildTierLookup } from '../lib/engine/tiers';
import { renderModInlineTokens, renderModLines, renderModRangeText, type InlineToken } from '../lib/i18n-data/render';
import {
  buildSimpleExplicitLineEntries,
  buildSimpleRuneLines,
  resolveSimpleLinePreview,
  type SimpleLineTone,
} from '../lib/i18n-data/simple-view';
import type { LinePreview, Preview } from '../lib/preview/risk';
import type { VaalHoverOutcome } from '../lib/preview/vaal-preview';
import { useBench } from '../store/useBench';
import { useUI, type ModHighlightKind } from '../store/useUI';
import { ItemSprite } from './ItemSprite';
import {
  deriveSpecialItemProps,
  getHeaderOrnament,
  getModOrigin,
  type HeaderOrnamentKind,
  type ModOriginKind,
} from './itemCardVisuals';
import styles from './ui.module.css';

const ORIGIN_CLASS: Record<ModOriginKind, string> = {
  desecrated: styles.modOriginDesecrated,
  conqueror: styles.modOriginConqueror,
  fractured: styles.modOriginFractured,
  essence: styles.modOriginEssence,
  none: '',
};

const ORNAMENT_CLASS: Record<HeaderOrnamentKind, string> = {
  conqueror: styles.ornamentConqueror,
  desecrated: styles.ornamentDesecrated,
  runeforged: styles.ornamentRuneforged,
  catalyst: styles.ornamentCatalyst,
  none: '',
};

const SIMPLE_TONE_CLASS: Record<SimpleLineTone, string> = {
  normal: '',
  fractured: styles.simpleLineFractured,
  'cow-locked': styles.simpleLineCowLocked,
  conqueror: styles.simpleLineConqueror,
  desecrated: styles.simpleLineDesecrated,
};

function CardHeaderOrnament({ kind }: { kind: HeaderOrnamentKind }) {
  if (kind === 'none') return null;
  const stroke =
    kind === 'conqueror'
      ? '#e84c5a'
      : kind === 'desecrated'
      ? '#3ed690'
      : kind === 'runeforged'
      ? '#e2c06b'
      : '#c48ce6';
  const fill =
    kind === 'conqueror'
      ? '#3b1216'
      : kind === 'desecrated'
      ? '#102e20'
      : kind === 'runeforged'
      ? '#2b2312'
      : '#281633';

  return (
    <>
      <svg className={styles.headerFiligreeLeft} width="20" height="58" viewBox="0 0 20 58" aria-hidden="true">
        <path
          d="M2 3 H16 L10 10 V22 L14 29 L10 36 V48 L16 55 H2 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          opacity="0.88"
        />
        <polygon points="7,24 12,29 7,34 2,29" fill={stroke} opacity="0.85" />
      </svg>
      <svg className={styles.headerFiligreeRight} width="20" height="58" viewBox="0 0 20 58" aria-hidden="true">
        <path
          d="M2 3 H16 L10 10 V22 L14 29 L10 36 V48 L16 55 H2 Z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          opacity="0.88"
        />
        <polygon points="7,24 12,29 7,34 2,29" fill={stroke} opacity="0.85" />
      </svg>
      <div className={styles.headerTopCrest} aria-hidden="true" />
    </>
  );
}

interface ItemCardProps {
  item: Item;
  base: BaseItem;
  classData: ClassData;
  corruptedData: CorruptedData | null;
  phase2Data: Phase2Data | null;
  preview: Preview | null;
  isOverAltar: boolean;
  advisorHoldingTarget?: boolean;
  vaalHoverFocus?: VaalHoverOutcome;
  vaalExceedMode?: 'socket' | 'quality' | 'none';
  reduced: boolean;
  viewModeOverride?: 'advanced' | 'simple';
  onCardClick: (shiftKey: boolean) => void;
  onModRowClick?: (uid: string) => void;
  onSocketClick?: (socketIndex: number) => void;
  onUnsocket?: (socketIndex: number) => void;
  onPointerEnterAltar: () => void;
  onPointerLeaveAltar: () => void;
  flashNonce: number;
}

function fmtPct(p: number): string {
  const val = p * 100;
  return val >= 10 ? `${Math.round(val)}%` : `${val.toFixed(1)}%`;
}

function InlineTokenLines({
  lines,
  highlightValues,
  changedValues,
}: {
  lines: InlineToken[][];
  highlightValues: boolean;
  changedValues: boolean;
}) {
  return (
    <>
      {lines.map((tokens, li) => (
        <div key={li} className={styles.poe2ModLineText}>
          {tokens.map((tok, ti) => {
            if (tok.kind === 'range') {
              return (
                <span key={ti} className={styles.inlineRange}>
                  {tok.text}
                </span>
              );
            }
            if (tok.kind === 'value' && highlightValues) {
              return (
                <span key={ti} className={styles.rerollNum}>
                  {tok.text}
                </span>
              );
            }
            if (tok.kind === 'value' && changedValues) {
              return (
                <span key={ti} className={styles.changedNum}>
                  {tok.text}
                </span>
              );
            }
            return <span key={ti}>{tok.text}</span>;
          })}
        </div>
      ))}
    </>
  );
}

function ModLineRow({
  roll,
  modDef,
  sideLabel,
  tierLabel,
  linePreview,
  highlightKind,
  reduced,
  statsIndex,
  dataLang,
  editable,
  hasAnyFractured,
  onToggleFav,
  onToggleFracture,
  onRemove,
  onRowClick,
  onHoverEnter,
  onHoverLeave,
  onDismissHighlight,
  tutorialCowHighlight,
}: {
  roll: ModRoll;
  modDef: ModDef | undefined;
  sideLabel: string;
  tierLabel: string;
  linePreview: LinePreview | undefined;
  highlightKind: ModHighlightKind | undefined;
  reduced: boolean;
  statsIndex: ClassData['statsEn'];
  dataLang: 'en' | 'es';
  editable: boolean;
  hasAnyFractured: boolean;
  onToggleFav: () => void;
  onToggleFracture: () => void;
  onRemove: () => void;
  onRowClick?: () => void;
  onHoverEnter?: () => void;
  onHoverLeave?: () => void;
  onDismissHighlight: () => void;
  tutorialCowHighlight?: boolean;
}) {
  const { t } = useT();
  const tokenLines = modDef
    ? renderModInlineTokens(roll, modDef, dataLang, statsIndex, true)
    : [[{ text: roll.modId, kind: 'text' as const }]];

  const isReroll = linePreview?.kind === 'reroll';
  const isRemove = linePreview?.kind === 'remove';
  const isVaalRisk = linePreview?.kind === 'vaal-risk';
  const isWhittlingGuaranteed = isRemove && Boolean(linePreview.guaranteed);
  const isWhittlingTie = isRemove && Boolean(linePreview.whittlingTie);
  const isProtected = linePreview?.kind === 'protected';
  const isProtectedByOmen = isProtected && Boolean(linePreview.byOmen);
  const isFracture = linePreview?.kind === 'fracture';
  const isForgemarkTarget = linePreview?.kind === 'forgemark-target';

  // Risk/protection preview always takes visual priority over new/changed highlights
  const activeHighlight = linePreview ? undefined : highlightKind;
  const showNew = activeHighlight === 'new';
  const showChanged = activeHighlight === 'changed';
  const origin = getModOrigin(roll);
  const isCoWLocked = Boolean(roll.conqueror && (roll.fractured || roll.forgemark));
  const isStandardFractured = Boolean(roll.fractured && !isCoWLocked);
  const showOriginTint = origin !== 'none' && !linePreview && !showNew && !showChanged;

  const rowClasses = [
    styles.poe2ModRow,
    ORIGIN_CLASS[origin],
    showOriginTint ? styles.modOriginTint : '',
    isCoWLocked ? styles.modConquerorLocked : '',
    isStandardFractured ? styles.modFractured : '',
    showNew ? (reduced ? styles.modNewlyAddedReduced : styles.modNewlyAdded) : '',
    showChanged ? (reduced ? styles.modChangedReduced : styles.modDivineChanged) : '',
    isWhittlingGuaranteed
      ? styles.modWhittlingGuaranteed
      : isRemove || isVaalRisk
      ? styles.modRiskRemove
      : '',
    isProtectedByOmen ? styles.modProtectedOmen : isProtected ? styles.modProtected : '',
    isReroll ? styles.modReroll : '',
    isFracture ? styles.modFractureCand : '',
    isForgemarkTarget ? styles.modForgemarkTarget : '',
  ]
    .filter(Boolean)
    .join(' ');

  const ilvlText = modDef ? t('card.mod.ilvl', { ilvl: modDef.reqLevel }) : '';

  return (
    <div
      className={rowClasses}
      data-mod-uid={roll.uid}
      data-tutorial-target={tutorialCowHighlight ? 'cow-new-mod-row' : undefined}
      data-mod-origin={origin}
      data-newly-added={showNew ? 'true' : 'false'}
      data-divine-changed={showChanged ? 'true' : 'false'}
      data-whittling-target={isWhittlingGuaranteed ? 'true' : 'false'}
      data-cow-locked={isCoWLocked ? 'true' : 'false'}
      title={ilvlText ? `${tierLabel} · ${ilvlText}` : tierLabel}
      onClick={(e) => {
        if (isForgemarkTarget && onRowClick) {
          e.stopPropagation();
          onRowClick();
        }
      }}
      onMouseEnter={() => {
        if (highlightKind) onDismissHighlight();
        onHoverEnter?.();
      }}
      onMouseLeave={() => {
        onHoverLeave?.();
      }}
    >
      {/* Left column: discreet section label on row 0 only */}
      <div className={styles.poe2SideCol}>
        {sideLabel && <span className={styles.poe2SideLabel}>{sideLabel}</span>}
      </div>

      {/* Center column: centered PoE 2 blue modifier text with inline ranges */}
      <div className={styles.poe2CenterCol}>
        <div className={styles.poe2ModText}>
          <InlineTokenLines
            lines={tokenLines}
            highlightValues={isReroll}
            changedValues={showChanged}
          />
        </div>
        {(showNew ||
          showChanged ||
          roll.fractured ||
          roll.desecrated ||
          roll.conqueror ||
          isRemove ||
          isVaalRisk ||
          isProtected ||
          isFracture ||
          isReroll ||
          isForgemarkTarget) && (
          <div className={styles.poe2StatusChips}>
            {showNew && <span className={styles.newModChip}>{t('card.mod.new')}</span>}
            {showChanged && <span className={styles.changedModChip}>{t('card.mod.changed')}</span>}
            {roll.desecrated && <span className={styles.desecratedTag}>{t('card.desecrated')}</span>}
            {isCoWLocked && (
              <span className={styles.conquerorLockedTag}>
                <svg width="9" height="9" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="2" y="5" width="8" height="6" rx="1" fill="currentColor" />
                  <path d="M4 5V3.5a2 2 0 1 1 4 0V5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                </svg>
                {t('card.forgemarkLocked')}
              </span>
            )}
            {roll.conqueror && !isCoWLocked && (
              <span className={styles.conquerorTag}>{t('card.conqueror')}</span>
            )}
            {isStandardFractured && (
              <span className={styles.fracturedTag}>
                <svg width="9" height="9" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="2" y="5" width="8" height="6" rx="1" fill="currentColor" />
                  <path d="M4 5V3.5a2 2 0 1 1 4 0V5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                </svg>
                {t('card.fractured')}
              </span>
            )}
            {isWhittlingGuaranteed && (
              <span className={styles.whittlingGuaranteedChip}>{t('card.whittlingTarget')}</span>
            )}
            {isWhittlingTie && !isWhittlingGuaranteed && (
              <span className={styles.whittlingGuaranteedChip}>
                {t('card.whittlingTie', { pct: fmtPct(linePreview.p) })}
              </span>
            )}
            {isRemove && !isWhittlingGuaranteed && !isWhittlingTie && (
              <span className={styles.riskChip}>
                {t('card.riskChip', { pct: fmtPct(linePreview.p) })}
              </span>
            )}
            {isVaalRisk && (
              <span className={styles.vaalRiskChip}>{t('card.vaalRiskChip')}</span>
            )}
            {isProtected && (
              <span className={isProtectedByOmen ? styles.protectedOmenChip : styles.protectedChip}>
                <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M6 1L10.5 3V6.2C10.5 8.7 8.4 10.6 6 11.2C3.6 10.6 1.5 8.7 1.5 6.2V3L6 1Z" fill="currentColor" />
                </svg>
                {isProtectedByOmen ? t('card.protectedOmen') : t('card.protected')}
              </span>
            )}
            {isFracture && (
              <span className={styles.fractureChip}>
                {t('card.fractureChip', { pct: fmtPct(linePreview.p) })}
              </span>
            )}
            {isReroll && (
              <span className={styles.rerollChip}>
                {t('card.rerollChip', { pct: fmtPct(linePreview.pChange) })}
              </span>
            )}
            {isForgemarkTarget && (
              <span className={styles.forgemarkBadge}>
                {linePreview.label} · {t('card.forgemarkClick')}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Right column: Tier aligned right + compact ilvl + discreet Architect controls */}
      <div className={styles.poe2RightCol} onClick={(e) => e.stopPropagation()}>
        <div className={styles.poe2TierStack}>
          <span className={styles.poe2TierLabel}>{tierLabel}</span>
          {ilvlText && <span className={styles.poe2IlvlMini}>{ilvlText}</span>}
        </div>
        <div
          className={`${styles.poe2RowControls} ${
            roll.favorite || roll.fractured ? styles.poe2RowControlsPinned : ''
          }`}
        >
          <button
            type="button"
            className={`${styles.modActionBtn} ${roll.favorite ? styles.favActive : ''}`}
            onClick={onToggleFav}
            title={roll.favorite ? t('card.favorite.remove') : t('card.favorite.add')}
            aria-label={roll.favorite ? t('card.favorite.remove') : t('card.favorite.add')}
            aria-pressed={roll.favorite}
          >
            {roll.favorite ? '★' : '☆'}
          </button>
          {editable && (
            <>
              <button
                type="button"
                className={`${styles.modActionBtn} ${roll.fractured ? styles.fracActive : ''}`}
                disabled={!roll.fractured && hasAnyFractured}
                onClick={onToggleFracture}
                title={
                  !roll.fractured && hasAnyFractured
                    ? t('card.fracture.limit')
                    : roll.fractured
                    ? t('card.fracture.remove')
                    : t('card.fracture.add')
                }
                aria-label={t('card.fracture.add')}
              >
                <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
                  <rect x="2" y="5" width="8" height="6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.2" />
                  <path d="M4 5V3.5a2 2 0 1 1 4 0V5" fill="none" stroke="currentColor" strokeWidth="1.2" />
                </svg>
              </button>
              <button
                type="button"
                className={`${styles.modActionBtn} ${styles.modRemoveBtn}`}
                onClick={onRemove}
                title={t('card.mod.remove')}
                aria-label={t('card.mod.remove')}
              >
                ×
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ItemCard({
  item,
  base,
  classData,
  corruptedData,
  phase2Data,
  preview,
  isOverAltar,
  advisorHoldingTarget = false,
  vaalHoverFocus = null,
  vaalExceedMode = 'none',
  reduced,
  viewModeOverride,
  onCardClick,
  onModRowClick,
  onSocketClick,
  onUnsocket,
  onPointerEnterAltar,
  onPointerLeaveAltar,
  flashNonce,
}: ItemCardProps) {
  const { t, dataLang } = useT();
  const setQuality = useBench((s) => s.setQuality);
  const setItemName = useBench((s) => s.setItemName);
  const toggleFavorite = useBench((s) => s.toggleFavorite);
  const toggleFracture = useBench((s) => s.toggleFracture);
  const architectRemoveMod = useBench((s) => s.architectRemoveMod);
  const storeViewMode = useBench((s) => s.settings.itemCardViewMode);
  const savedViewMode = viewModeOverride ?? storeViewMode;
  const setArchitectSlot = useUI((s) => s.setArchitectSlot);
  const setHoveredModUid = useUI((s) => s.setHoveredModUid);
  const modHighlights = useUI((s) => s.modHighlights);
  const dismissModHighlight = useUI((s) => s.dismissModHighlight);
  const tutorialCowUid = useUI((s) => s.tutorial?.cowChange?.newModUid ?? null);
  const altHeld = useUI((s) => s.altHeld);
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState('');
  const isSimpleView = savedViewMode === 'simple' && !altHeld;
  const isAltPeeking = savedViewMode === 'simple' && altHeld;

  useEffect(() => {
    setEditingName(false);
  }, [item.uid, item.rarity, item.name]);

  const statsIndex = useMemo(() => {
    // Keep classData canonical PoE 2 stat_translations key order first, appending extra league/corrupted keys
    const primary = dataLang === 'es' ? classData.statsEs : classData.statsEn;
    const merged: ClassData['statsEn'] = { ...primary };
    const extras = [
      corruptedData ? (dataLang === 'es' ? corruptedData.statsEs : corruptedData.statsEn) : null,
      phase2Data ? (dataLang === 'es' ? phase2Data.statsEs : phase2Data.statsEn) : null,
    ];
    for (const extra of extras) {
      if (!extra) continue;
      for (const [k, v] of Object.entries(extra)) {
        if (!(k in merged)) merged[k] = v;
      }
    }
    return merged;
  }, [phase2Data, corruptedData, classData, dataLang]);
  const corrStatsIndex =
    corruptedData ? (dataLang === 'es' ? corruptedData.statsEs : corruptedData.statsEn) : {};

  const allMods = useMemo(
    () => ({
      ...classData.implicitMods,
      ...classData.mods,
      ...(corruptedData?.mods ?? {}),
      ...(phase2Data?.desecratedMods ?? {}),
      ...(phase2Data?.conquerorsMods ?? {}),
      ...(phase2Data?.essenceSpecialMods ?? {}),
    }),
    [classData, corruptedData, phase2Data],
  );

  const augmentsById = useMemo(() => {
    const map = new Map<string, AugmentMeta>();
    for (const a of phase2Data?.augments ?? []) map.set(a.id, a);
    return map;
  }, [phase2Data]);

  const tierLookup = useMemo(() => buildTierLookup(classData.mods), [classData.mods]);
  const displayStats = useMemo(
    () => computeDisplayStats(item, base, allMods, augmentsById),
    [item, base, allMods, augmentsById],
  );
  const specialProps = useMemo(
    () => deriveSpecialItemProps(item, base, allMods, augmentsById, displayStats),
    [item, base, allMods, augmentsById, displayStats],
  );
  const headerOrnament = useMemo(() => getHeaderOrnament(item), [item]);

  const editable = !item.corrupted && !item.mirrored;
  const hasAnyFractured =
    item.prefixes.some((r) => r.fractured) || item.suffixes.some((r) => r.fractured);

  const isTerminalPreview = Boolean(preview?.legal && preview.terminal);
  const dropStateClass = isTerminalPreview
    ? styles.cardTerminalTarget
    : isOverAltar && preview
    ? preview.legal
      ? styles.cardValidTarget
      : styles.cardIllegalTarget
    : '';

  const rarityClass = item.corrupted
    ? styles.cardCorrupted
    : item.rarity === 'rare'
    ? styles.cardRare
    : item.rarity === 'magic'
    ? styles.cardMagic
    : styles.cardNormal;

  const isSlotOpenHighlight = (side: AffixSide, index: number) =>
    Boolean(preview?.legal && preview.openSlots.some((s) => s.side === side && s.index === index));

  const socketedEntries = (item.socketedAugments ?? [])
    .slice(0, item.sockets)
    .map((id, idx) => {
      if (id) {
        const aug = augmentsById.get(id);
        if (!aug) return null;
        const eff = matchAugmentEffectForBase(aug, base);
        return {
          idx,
          lines: eff?.text[dataLang] ?? [aug.name[dataLang]],
        };
      }
      const custom = item.customAugmentLines?.[idx];
      return custom ? { idx, lines: [custom] } : null;
    })
    .filter(Boolean) as Array<{ idx: number; lines: string[] }>;

  const simpleExplicitLines = useMemo(
    () => (isSimpleView ? buildSimpleExplicitLineEntries(item, allMods, statsIndex, dataLang) : []),
    [isSimpleView, item, allMods, statsIndex, dataLang],
  );
  const simpleRuneLines = useMemo(
    () => (isSimpleView ? buildSimpleRuneLines(item, base, augmentsById, dataLang) : []),
    [isSimpleView, item, base, augmentsById, dataLang],
  );

  const hasResists =
    displayStats.resistances.fire !== 0 ||
    displayStats.resistances.cold !== 0 ||
    displayStats.resistances.lightning !== 0 ||
    displayStats.resistances.chaos !== 0;

  return (
    <div
      key={flashNonce > 0 ? `card-${flashNonce}` : 'card'}
      className={`${styles.itemCard} ${rarityClass} ${dropStateClass} ${
        advisorHoldingTarget && !isTerminalPreview ? `${styles.cardAdvisorTarget} is-advisor-card-highlight` : ''
      } ${vaalHoverFocus === 'nothing' ? styles.cardVaalFocusNothing : ''} ${
        vaalHoverFocus === 'implicit' ? styles.cardVaalFocusImplicit : ''
      } ${vaalHoverFocus === 'reroll' ? styles.cardVaalFocusReroll : ''} ${
        vaalHoverFocus === 'exceed' ? styles.cardVaalFocusExceed : ''
      } ${flashNonce > 0 ? styles.cardFlash : ''}`}
      data-item-card="true"
      data-advisor-card-highlight={advisorHoldingTarget ? 'true' : undefined}
      data-vaal-hover-focus={vaalHoverFocus ?? undefined}
      data-tutorial-target="item-card"
      data-card-view-mode={isSimpleView ? 'simple' : 'advanced'}
      data-alt-peek={isAltPeeking ? 'true' : 'false'}
      data-header-ornament={headerOrnament}
      data-terminal-preview={isTerminalPreview ? 'true' : 'false'}
      onMouseDown={(e) => {
        if (e.shiftKey) {
          e.preventDefault();
          window.getSelection()?.removeAllRanges();
        }
      }}
      onClick={(e) => {
        if (e.shiftKey) {
          e.preventDefault();
          window.getSelection()?.removeAllRanges();
        }
        onCardClick(e.shiftKey);
      }}
      onPointerEnter={onPointerEnterAltar}
      onPointerLeave={onPointerLeaveAltar}
    >
      {/* Header */}
      <div
        className={`${styles.cardHeader} ${
          headerOrnament !== 'none' ? `${styles.cardHeaderOrnamented} ${ORNAMENT_CLASS[headerOrnament]}` : ''
        }`}
      >
        <CardHeaderOrnament kind={headerOrnament} />
        <div className={styles.cardHeaderInner}>
          <ItemSprite
            icon={base.icon}
            remoteIcon={base.remoteIcon}
            alt={base.name[dataLang]}
            className={styles.cardBaseSprite}
          />
          <div className={styles.cardTitles}>
            <div className={styles.cardRarityLabel}>
              {t(`card.rarity.${item.rarity}`)} · {classData.classMeta.label[dataLang]}
            </div>
            {item.rarity === 'rare' && item.name ? (
              <div className={styles.cardRareHeaderStack} data-rare-two-line-header="true">
                {editingName ? (
                  <form
                    className={styles.cardNameEditForm}
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={(e) => {
                      e.preventDefault();
                      setItemName(draftName);
                      setEditingName(false);
                    }}
                  >
                    <input
                      type="text"
                      className={styles.cardNameEditInput}
                      value={draftName}
                      placeholder={t('card.rareName.placeholder')}
                      maxLength={48}
                      autoFocus
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={() => {
                        setItemName(draftName);
                        setEditingName(false);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingName(false);
                        }
                      }}
                    />
                  </form>
                ) : (
                  <div className={styles.cardRareNameRow}>
                    <div
                      className={`${styles.cardName} ${styles.cardRareProperName}`}
                      data-item-rare-name="true"
                      onDoubleClick={(e) => {
                        if (!editable) return;
                        e.stopPropagation();
                        setDraftName(item.name ?? '');
                        setEditingName(true);
                      }}
                    >
                      {item.name}
                    </div>
                    {editable && (
                      <button
                        type="button"
                        className={styles.cardNameEditBtn}
                        title={t('card.rareName.edit')}
                        aria-label={t('card.rareName.edit')}
                        onClick={(e) => {
                          e.stopPropagation();
                          setDraftName(item.name ?? '');
                          setEditingName(true);
                        }}
                      >
                        ✎
                      </button>
                    )}
                  </div>
                )}
                <div className={styles.cardBaseSubtitle} data-item-base-name="true">
                  {base.name[dataLang]}
                </div>
              </div>
            ) : (
              <div className={styles.cardName} data-item-base-name="true">
                {base.name[dataLang]}
              </div>
            )}
            <div className={styles.cardBadges}>
              {!isSimpleView && (
                <span className={styles.ilvlBadge}>{t('card.ilvl')} {item.ilvl}</span>
              )}
              {headerOrnament === 'runeforged' && (
                <span className={styles.runeforgedBadge}>{t('card.origin.runeforged')}</span>
              )}
              {item.catalystType && (
                <span className={styles.catalystBadge}>
                  +{item.quality}% {item.catalystType}
                </span>
              )}
              {item.corrupted && <span className={styles.corruptedBadge}>{t('card.corrupted')}</span>}
              {item.mirrored && <span className={styles.mirroredBadge}>{t('card.mirrored')}</span>}
            </div>
          </div>
        </div>
      </div>

      <div className={styles.cardBody}>
        {/* Computed Stats + Quality + Interactive PoE 2 Rune Sockets */}
        <div className={styles.cardPropsRow}>
          <div className={styles.cardStatsCol}>
            {displayStats.armour && (
              <div>
                {t('card.armour')}:{' '}
                <strong className={displayStats.armour.modified ? styles.statModified : ''}>
                  {displayStats.armour.value}
                </strong>
              </div>
            )}
            {displayStats.evasion && (
              <div>
                {t('card.evasion')}:{' '}
                <strong className={displayStats.evasion.modified ? styles.statModified : ''}>
                  {displayStats.evasion.value}
                </strong>
              </div>
            )}
            {displayStats.energyShield && (
              <div>
                {t('card.energyShield')}:{' '}
                <strong className={displayStats.energyShield.modified ? styles.statModified : ''}>
                  {displayStats.energyShield.value}
                </strong>
              </div>
            )}
            {displayStats.ward && (
              <div>
                {t('card.ward')}:{' '}
                <strong className={displayStats.ward.modified ? styles.statModified : ''}>
                  {displayStats.ward.value}
                </strong>
              </div>
            )}
            {specialProps.runicWard && (
              <div data-special-prop="runic-ward">
                {t('card.runicWard')}:{' '}
                <strong className={styles.statModified}>{specialProps.runicWard.value}</strong>
              </div>
            )}
            {specialProps.spirit !== undefined && (
              <div data-special-prop="spirit">
                {t('card.spirit')}:{' '}
                <strong className={styles.statModified}>+{specialProps.spirit}</strong>
              </div>
            )}
            {specialProps.runeEffectPct !== undefined && (
              <div data-special-prop="rune-effect">
                {t('card.runeEffect')}:{' '}
                <strong className={styles.statModified}>+{specialProps.runeEffectPct}%</strong>
              </div>
            )}
            {displayStats.block && (
              <div>
                {t('card.block')}:{' '}
                <strong className={displayStats.block.modified ? styles.statModified : ''}>
                  {displayStats.block.value}%
                </strong>
              </div>
            )}
            {displayStats.physDamage && (
              <div>
                {t('card.physDmg')}:{' '}
                <strong className={displayStats.physDamage.modified ? styles.statModified : ''}>
                  {displayStats.physDamage.min}–{displayStats.physDamage.max}
                </strong>
              </div>
            )}
            {displayStats.fireDamage && (
              <div className={styles.dmgFire}>
                {t('card.fireDmg')}: {displayStats.fireDamage.min}–{displayStats.fireDamage.max}
              </div>
            )}
            {displayStats.coldDamage && (
              <div className={styles.dmgCold}>
                {t('card.coldDmg')}: {displayStats.coldDamage.min}–{displayStats.coldDamage.max}
              </div>
            )}
            {displayStats.lightningDamage && (
              <div className={styles.dmgLight}>
                {t('card.lightningDmg')}: {displayStats.lightningDamage.min}–{displayStats.lightningDamage.max}
              </div>
            )}
            {displayStats.chaosDamage && (
              <div className={styles.dmgChaos}>
                {t('card.chaosDmg')}: {displayStats.chaosDamage.min}–{displayStats.chaosDamage.max}
              </div>
            )}
            {displayStats.critChance && (
              <div>
                {t('card.critChance')}:{' '}
                <strong className={displayStats.critChance.modified ? styles.statModified : ''}>
                  {displayStats.critChance.value}%
                </strong>
              </div>
            )}
            {displayStats.aps && (
              <div>
                {t('card.aps')}:{' '}
                <strong className={displayStats.aps.modified ? styles.statModified : ''}>
                  {displayStats.aps.value}
                </strong>
              </div>
            )}
            {displayStats.totalDps !== undefined && displayStats.totalDps > 0 && (
              <div className={styles.dpsSummary}>
                <span>{t('card.dps')}: <strong>{displayStats.totalDps}</strong></span>
                {displayStats.pdps !== undefined && displayStats.pdps > 0 && (
                  <span>{t('card.pdps')} {displayStats.pdps}</span>
                )}
                {displayStats.edps !== undefined && displayStats.edps > 0 && (
                  <span>{t('card.edps')} {displayStats.edps}</span>
                )}
              </div>
            )}
            {hasResists && (
              <div className={styles.resistSummaryRow}>
                <span className={styles.resistLabel}>{t('card.resistSummary')}:</span>
                {displayStats.resistances.fire !== 0 && (
                  <span className={styles.dmgFire}>F +{displayStats.resistances.fire}%</span>
                )}
                {displayStats.resistances.cold !== 0 && (
                  <span className={styles.dmgCold}>C +{displayStats.resistances.cold}%</span>
                )}
                {displayStats.resistances.lightning !== 0 && (
                  <span className={styles.dmgLight}>L +{displayStats.resistances.lightning}%</span>
                )}
                {displayStats.resistances.chaos !== 0 && (
                  <span className={styles.dmgChaos}>Ch +{displayStats.resistances.chaos}%</span>
                )}
              </div>
            )}
          </div>

          <div className={styles.qualitySocketCol} onClick={(e) => e.stopPropagation()}>
            {base.classSlug !== 'jewel' &&
              base.classSlug !== 'ring' &&
              base.classSlug !== 'amulet' &&
              base.classSlug !== 'belt' &&
              base.classSlug !== 'quiver' && (
                <label
                  className={`${styles.qualityBox} ${
                    vaalHoverFocus === 'exceed' && vaalExceedMode === 'quality'
                      ? styles.qualityBoxVaalFocus
                      : ''
                  }`}
                  data-vaal-quality-focus={
                    vaalHoverFocus === 'exceed' && vaalExceedMode === 'quality' ? 'true' : undefined
                  }
                >
                  <span>{t('card.quality')}</span>
                  <select
                    value={item.quality}
                    disabled={!editable}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    aria-label={t('card.quality')}
                  >
                    {Array.from(new Set([0, 5, 10, 15, 20, 25, 30, 40, item.quality]))
                      .sort((a, b) => a - b)
                      .map((q) => (
                        <option key={q} value={q}>+{q}%</option>
                      ))}
                  </select>
                </label>
              )}

            {(item.sockets > 0 || (vaalHoverFocus === 'exceed' && vaalExceedMode === 'socket')) && (
              <div
                className={`${styles.socketRow} ${
                  vaalHoverFocus === 'exceed' && vaalExceedMode === 'socket'
                    ? styles.socketRowVaalFocus
                    : ''
                }`}
                title={`${t('card.sockets')}: ${item.sockets}`}
              >
                {Array.from({ length: item.sockets }, (_, i) => {
                  const augId = item.socketedAugments?.[i];
                  const aug = augId ? augmentsById.get(augId) : undefined;
                  return (
                    <div
                      key={i}
                      data-socket-index={i}
                      className={`${styles.poe2Socket} ${aug ? styles.poe2SocketFilled : ''} ${
                        preview?.socketHighlight ? styles.poe2SocketHighlight : ''
                      }`}
                      title={aug ? aug.name[dataLang] : `${t('card.sockets')} ${i + 1}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSocketClick?.(i);
                      }}
                    >
                      {aug && (
                        <>
                          <ItemSprite
                            icon={aug.icon}
                            remoteIcon={aug.remoteIcon}
                            alt={aug.name[dataLang]}
                            className={styles.socketedAugSprite}
                          />
                          {editable && onUnsocket && (
                            <button
                              type="button"
                              className={styles.unsocketBtn}
                              title={t('card.unsocket')}
                              aria-label={t('card.unsocket')}
                              onClick={(e) => {
                                e.stopPropagation();
                                onUnsocket(i);
                              }}
                            >
                              ×
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
                {vaalHoverFocus === 'exceed' && vaalExceedMode === 'socket' && (
                  <div
                    className={`${styles.poe2Socket} ${styles.poe2SocketVaalGhost}`}
                    data-vaal-ghost-socket="true"
                    title={t('vaal.split.ghostSocketHint')}
                  >
                    +1
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Requirements (prefer parsed in-game requirements when imported) */}
        {(() => {
          const reqs = item.reqs ?? base.reqs;
          if (!(reqs.level > 0 || reqs.str > 0 || reqs.dex > 0 || reqs.int > 0)) return null;
          return (
            <div className={styles.cardReqs} data-card-reqs="true">
              {t('card.req')}{' '}
              {[
                reqs.level > 0 ? `${t('card.lvl')} ${reqs.level}` : '',
                reqs.str > 0 ? `${reqs.str} ${t('card.str')}` : '',
                reqs.dex > 0 ? `${reqs.dex} ${t('card.dex')}` : '',
                reqs.int > 0 ? `${reqs.int} ${t('card.int')}` : '',
              ]
                .filter(Boolean)
                .join(', ')}
            </div>
          );
        })()}

        {/* Socketed Rune / Soul Core effects block */}
        {isSimpleView ? (
          simpleRuneLines.length > 0 && (
            <>
              <div className={styles.cardDivider} />
              <div className={styles.simpleBlock} data-simple-block="runes">
                {simpleRuneLines.map((ln, idx) => (
                  <div key={`srune-${idx}`} className={styles.simpleRuneLine}>
                    {ln}
                  </div>
                ))}
              </div>
            </>
          )
        ) : (
          socketedEntries.length > 0 && (
            <>
              <div className={styles.cardDivider} />
              <div className={styles.poe2Block}>
                {socketedEntries.map((entry, idx) => (
                  <div key={`sock-${entry.idx}`} className={styles.poe2ImplicitRow}>
                    <div className={styles.poe2SideCol}>
                      {idx === 0 && (
                        <span className={`${styles.poe2SideLabel} ${styles.poe2RuneLabel}`}>
                          {t('card.col.rune')}
                        </span>
                      )}
                    </div>
                    <div className={`${styles.poe2CenterCol} ${styles.runeModText}`}>
                      {entry.lines.map((ln, li) => (
                        <div key={li}>{ln}</div>
                      ))}
                    </div>
                    <div className={styles.poe2RightCol} />
                  </div>
                ))}
              </div>
            </>
          )
        )}

        {/* Vaal Hover Ghost Enchantment Preview (when hovering Card 2 in Vaal Split View) */}
        {vaalHoverFocus === 'implicit' && item.corruptedImplicits.length === 0 && (
          <>
            <div className={styles.cardDivider} />
            <div className={styles.vaalGhostEnchantRow} data-vaal-ghost-enchant="true">
              <span className={styles.vaalGhostEnchantLabel}>{t('card.col.corrupted')}</span>
              <span className={styles.vaalGhostEnchantText}>{t('vaal.split.ghostEnchantHint')}</span>
            </div>
          </>
        )}

        {/* Corrupted Implicits */}
        {item.corruptedImplicits.length > 0 && (
          <>
            <div className={styles.cardDivider} />
            {isSimpleView ? (
              <div className={styles.simpleBlock} data-simple-block="corrupted">
                {item.corruptedImplicits.flatMap((imp) => {
                  const def = corruptedData?.mods[imp.modId];
                  const lines = def
                    ? renderModLines(imp, def, dataLang, corrStatsIndex)
                    : [imp.modId];
                  return lines.map((ln, li) => (
                    <div key={`${imp.uid}-${li}`} className={`${styles.simpleModLine} ${styles.corruptedImpText}`}>
                      {ln}
                    </div>
                  ));
                })}
              </div>
            ) : (
              <div className={styles.poe2Block}>
                {item.corruptedImplicits.map((imp, idx) => {
                  const def = corruptedData?.mods[imp.modId];
                  const tokenLines = def
                    ? renderModInlineTokens(imp, def, dataLang, corrStatsIndex, true)
                    : [[{ text: imp.modId, kind: 'text' as const }]];
                  return (
                    <div key={imp.uid} className={styles.poe2ImplicitRow}>
                      <div className={styles.poe2SideCol}>
                        {idx === 0 && (
                          <span className={`${styles.poe2SideLabel} ${styles.poe2CorruptLabel}`}>
                            {t('card.col.corrupted')}
                          </span>
                        )}
                      </div>
                      <div className={`${styles.poe2CenterCol} ${styles.corruptedImpText}`}>
                        <InlineTokenLines lines={tokenLines} highlightValues={false} changedValues={false} />
                      </div>
                      <div className={styles.poe2RightCol} />
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Base Implicits (supports Omen of the Blessed preview & amber hover-to-dismiss glow) */}
        {item.implicits.length > 0 && (
          <>
            <div className={styles.cardDivider} />
            {isSimpleView ? (
              <div className={styles.simpleBlock} data-simple-block="implicits">
                {item.implicits.flatMap((imp) => {
                  const def = classData.implicitMods[imp.modId];
                  const lines = def
                    ? renderModLines(imp, def, dataLang, statsIndex)
                    : [imp.modId];
                  const impPrev = preview?.implicitLines?.[imp.uid];
                  const isReroll = impPrev?.kind === 'reroll';
                  return lines.map((ln, li) => (
                    <div
                      key={`${imp.uid}-${li}`}
                      data-simple-risk={impPrev?.kind ?? ''}
                      className={`${styles.simpleModLine} ${isReroll ? styles.modReroll : ''}`}
                    >
                      <div>{ln}</div>
                      {isReroll && li === lines.length - 1 && (
                        <div className={styles.poe2StatusChips}>
                          <span className={styles.rerollChip}>
                            {t('card.rerollChip', { pct: fmtPct(impPrev.pChange) })}
                          </span>
                        </div>
                      )}
                    </div>
                  ));
                })}
              </div>
            ) : (
              <div className={styles.poe2Block}>
                {item.implicits.map((imp, idx) => {
                  const def = classData.implicitMods[imp.modId];
                  const tokenLines = def
                    ? renderModInlineTokens(imp, def, dataLang, statsIndex, true)
                    : [[{ text: imp.modId, kind: 'text' as const }]];
                  const impPrev = preview?.implicitLines?.[imp.uid];
                  const isReroll = impPrev?.kind === 'reroll';
                  const hl = impPrev ? undefined : modHighlights[imp.uid];
                  const showChanged = hl === 'changed';
                  const impOrigin = getModOrigin(imp);
                  const showImpOriginTint = impOrigin !== 'none' && !impPrev && !showChanged;
                  return (
                    <div
                      key={imp.uid}
                      data-mod-origin={impOrigin}
                      className={`${styles.poe2ImplicitRow} ${ORIGIN_CLASS[impOrigin]} ${
                        showImpOriginTint ? styles.modOriginTint : ''
                      } ${isReroll ? styles.modReroll : ''} ${
                        showChanged ? (reduced ? styles.modChangedReduced : styles.modDivineChanged) : ''
                      }`}
                      onMouseEnter={() => {
                        if (modHighlights[imp.uid]) dismissModHighlight(imp.uid);
                      }}
                    >
                      <div className={styles.poe2SideCol}>
                        {idx === 0 && (
                          <span className={styles.poe2SideLabel}>{t('card.col.implicit')}</span>
                        )}
                      </div>
                      <div className={`${styles.poe2CenterCol} ${styles.poe2ModText}`}>
                        <InlineTokenLines
                          lines={tokenLines}
                          highlightValues={isReroll}
                          changedValues={showChanged}
                        />
                        {(isReroll || showChanged) && (
                          <div className={styles.poe2StatusChips}>
                            {isReroll && (
                              <span className={styles.rerollChip}>
                                {t('card.rerollChip', { pct: fmtPct(impPrev.pChange) })}
                              </span>
                            )}
                            {showChanged && (
                              <span className={styles.changedModChip}>{t('card.mod.changed')}</span>
                            )}
                          </div>
                        )}
                      </div>
                      <div className={styles.poe2RightCol} />
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}

        {isSimpleView ? (
          simpleExplicitLines.length > 0 && (
            <>
              <div className={styles.cardDivider} />
              <div className={styles.simpleBlock} data-simple-block="explicits">
                {simpleExplicitLines.map((line, idx) => {
                  const linePreview = resolveSimpleLinePreview(line.sourceUids, preview?.lines);
                  const isReroll = linePreview?.kind === 'reroll';
                  const isRemove = linePreview?.kind === 'remove';
                  const isVaalRisk = linePreview?.kind === 'vaal-risk';
                  const isWhittlingGuaranteed = isRemove && Boolean(linePreview.guaranteed);
                  const isWhittlingTie = isRemove && Boolean(linePreview.whittlingTie);
                  const isProtected = linePreview?.kind === 'protected';
                  const isProtectedByOmen = isProtected && Boolean(linePreview.byOmen);
                  const isFracture = linePreview?.kind === 'fracture';
                  const isForgemarkTarget = linePreview?.kind === 'forgemark-target';

                  const previewClass = isWhittlingGuaranteed
                    ? styles.modWhittlingGuaranteed
                    : isRemove || isVaalRisk
                    ? styles.modRiskRemove
                    : isProtectedByOmen
                    ? styles.modProtectedOmen
                    : isProtected
                    ? styles.modProtected
                    : isReroll
                    ? styles.modReroll
                    : isFracture
                    ? styles.modFractureCand
                    : isForgemarkTarget
                    ? styles.modForgemarkTarget
                    : '';

                  return (
                    <div
                      key={`sexp-${idx}`}
                      data-simple-tone={line.tone}
                      data-simple-risk={linePreview?.kind ?? ''}
                      data-mod-uid={line.sourceUids.length === 1 ? line.sourceUids[0] : undefined}
                      className={`${styles.simpleModLine} ${SIMPLE_TONE_CLASS[line.tone]} ${previewClass} ${
                        previewClass ? styles.simpleModLineRisked : ''
                      }`}
                      onClick={(e) => {
                        if (isForgemarkTarget && onModRowClick && line.sourceUids.length === 1) {
                          e.stopPropagation();
                          onModRowClick(line.sourceUids[0]);
                        }
                      }}
                      onMouseEnter={() => {
                        if (line.sourceUids.length === 1) setHoveredModUid(line.sourceUids[0]);
                      }}
                      onMouseLeave={() => {
                        if (line.sourceUids.length === 1) setHoveredModUid(null);
                      }}
                    >
                      <div>{line.text}</div>
                      {linePreview && (
                        <div className={styles.poe2StatusChips}>
                          {isWhittlingGuaranteed && (
                            <span className={styles.whittlingGuaranteedChip}>
                              {t('card.whittlingTarget')}
                            </span>
                          )}
                          {isWhittlingTie && !isWhittlingGuaranteed && (
                            <span className={styles.whittlingGuaranteedChip}>
                              {t('card.whittlingTie', { pct: fmtPct(linePreview.p) })}
                            </span>
                          )}
                          {isRemove && !isWhittlingGuaranteed && !isWhittlingTie && (
                            <span className={styles.riskChip}>
                              {t('card.riskChip', { pct: fmtPct(linePreview.p) })}
                            </span>
                          )}
                          {isVaalRisk && (
                            <span className={styles.vaalRiskChip}>{t('card.vaalRiskChip')}</span>
                          )}
                          {isProtected && (
                            <span
                              className={
                                isProtectedByOmen ? styles.protectedOmenChip : styles.protectedChip
                              }
                            >
                              <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden="true">
                                <path
                                  d="M6 1L10.5 3V6.2C10.5 8.7 8.4 10.6 6 11.2C3.6 10.6 1.5 8.7 1.5 6.2V3L6 1Z"
                                  fill="currentColor"
                                />
                              </svg>
                              {isProtectedByOmen ? t('card.protectedOmen') : t('card.protected')}
                            </span>
                          )}
                          {isFracture && (
                            <span className={styles.fractureChip}>
                              {t('card.fractureChip', { pct: fmtPct(linePreview.p) })}
                            </span>
                          )}
                          {isReroll && (
                            <span className={styles.rerollChip}>
                              {t('card.rerollChip', { pct: fmtPct(linePreview.pChange) })}
                            </span>
                          )}
                          {isForgemarkTarget && (
                            <span className={styles.forgemarkBadge}>
                              {linePreview.label} · {t('card.forgemarkClick')}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )
        ) : (
          <>
            <div className={styles.cardDivider} />

            {/* Prefixes Block */}
        <div className={styles.poe2Block}>
          {Array.from({ length: item.affixLimits.prefix }, (_, idx) => {
            const roll = item.prefixes[idx];
            const sectionLabel = idx === 0 ? t('card.col.prefix') : '';
            if (roll) {
              const def = allMods[roll.modId];
              const ti = tierLookup.get(roll.modId);
              return (
                <ModLineRow
                  key={roll.uid}
                  roll={roll}
                  modDef={def}
                  sideLabel={sectionLabel}
                  tierLabel={
                    roll.conqueror && (roll.fractured || roll.forgemark)
                      ? 'CoW'
                      : ti
                      ? t('card.mod.tier', { tier: ti.tier })
                      : roll.desecrated
                      ? 'DES'
                      : roll.conqueror
                      ? 'CoW'
                      : 'T?'
                  }
                  linePreview={preview?.lines[roll.uid]}
                  highlightKind={modHighlights[roll.uid]}
                  reduced={reduced}
                  statsIndex={statsIndex}
                  dataLang={dataLang}
                  editable={editable}
                  hasAnyFractured={hasAnyFractured}
                  onToggleFav={() => toggleFavorite(roll.uid)}
                  onToggleFracture={() => toggleFracture(roll.uid)}
                  onRemove={() => architectRemoveMod(roll.uid)}
                  onRowClick={onModRowClick ? () => onModRowClick(roll.uid) : undefined}
                  onHoverEnter={() => setHoveredModUid(roll.uid)}
                  onHoverLeave={() => setHoveredModUid(null)}
                  onDismissHighlight={() => dismissModHighlight(roll.uid)}
                  tutorialCowHighlight={roll.uid === tutorialCowUid}
                />
              );
            }
            const showGhost =
              preview?.legal &&
              preview.ghostMod?.side === 'prefix' &&
              idx === item.prefixes.length;
            if (showGhost && preview.ghostMod) {
              return (
                <div key={`ghost-p-${idx}`} className={styles.ghostModRow} data-ghost-mod="true">
                  <span className={styles.poe2SideCol}>
                    {sectionLabel && <span className={styles.poe2SideLabel}>{sectionLabel}</span>}
                  </span>
                  <div className={styles.poe2CenterCol}>
                    <div className={styles.ghostModText}>
                      {renderModRangeText(preview.ghostMod.mod, dataLang)}
                    </div>
                    <span className={styles.ghostModBadge}>{t('tray.essences.ghostLabel')}</span>
                  </div>
                  <span className={styles.poe2RightCol}>
                    <span className={styles.poe2TierLabel}>
                      {preview.ghostMod.tier ? `T${preview.ghostMod.tier}` : ''}
                    </span>
                  </span>
                </div>
              );
            }
            const glow = isSlotOpenHighlight('prefix', idx);
            const isDesecrateSlot = glow && Boolean(preview?.isDesecratePreview);
            return (
              <button
                key={`empty-p-${idx}`}
                type="button"
                disabled={!editable}
                data-desecrated-eligible-slot={isDesecrateSlot ? 'true' : undefined}
                className={`${styles.poe2EmptyRow} ${
                  isDesecrateSlot
                    ? styles.emptySlotDesecrated
                    : glow
                    ? styles.emptySlotEligible
                    : ''
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  setArchitectSlot({ side: 'prefix', index: idx });
                }}
              >
                <span className={styles.poe2SideCol}>
                  {sectionLabel && <span className={styles.poe2SideLabel}>{sectionLabel}</span>}
                </span>
                <span className={styles.poe2EmptyCenter}>
                  {isDesecrateSlot ? (
                    <span className={styles.desecratedSlotBadge}>{t('card.desecratedSlotHint')}</span>
                  ) : (
                    t('card.emptyPrefix')
                  )}
                </span>
                <span className={styles.poe2RightCol}>
                  <span className={styles.poe2SlotCode}>P{idx + 1}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className={styles.cardDividerSoft} />

        {/* Suffixes Block */}
        <div className={styles.poe2Block}>
          {Array.from({ length: item.affixLimits.suffix }, (_, idx) => {
            const roll = item.suffixes[idx];
            const sectionLabel = idx === 0 ? t('card.col.suffix') : '';
            if (roll) {
              const def = allMods[roll.modId];
              const ti = tierLookup.get(roll.modId);
              return (
                <ModLineRow
                  key={roll.uid}
                  roll={roll}
                  modDef={def}
                  sideLabel={sectionLabel}
                  tierLabel={
                    roll.conqueror && (roll.fractured || roll.forgemark)
                      ? 'CoW'
                      : ti
                      ? t('card.mod.tier', { tier: ti.tier })
                      : roll.desecrated
                      ? 'DES'
                      : roll.conqueror
                      ? 'CoW'
                      : 'T?'
                  }
                  linePreview={preview?.lines[roll.uid]}
                  highlightKind={modHighlights[roll.uid]}
                  reduced={reduced}
                  statsIndex={statsIndex}
                  dataLang={dataLang}
                  editable={editable}
                  hasAnyFractured={hasAnyFractured}
                  onToggleFav={() => toggleFavorite(roll.uid)}
                  onToggleFracture={() => toggleFracture(roll.uid)}
                  onRemove={() => architectRemoveMod(roll.uid)}
                  onRowClick={onModRowClick ? () => onModRowClick(roll.uid) : undefined}
                  onHoverEnter={() => setHoveredModUid(roll.uid)}
                  onHoverLeave={() => setHoveredModUid(null)}
                  onDismissHighlight={() => dismissModHighlight(roll.uid)}
                  tutorialCowHighlight={roll.uid === tutorialCowUid}
                />
              );
            }
            const showGhost =
              preview?.legal &&
              preview.ghostMod?.side === 'suffix' &&
              idx === item.suffixes.length;
            if (showGhost && preview.ghostMod) {
              return (
                <div key={`ghost-s-${idx}`} className={styles.ghostModRow} data-ghost-mod="true">
                  <span className={styles.poe2SideCol}>
                    {sectionLabel && <span className={styles.poe2SideLabel}>{sectionLabel}</span>}
                  </span>
                  <div className={styles.poe2CenterCol}>
                    <div className={styles.ghostModText}>
                      {renderModRangeText(preview.ghostMod.mod, dataLang)}
                    </div>
                    <span className={styles.ghostModBadge}>{t('tray.essences.ghostLabel')}</span>
                  </div>
                  <span className={styles.poe2RightCol}>
                    <span className={styles.poe2TierLabel}>
                      {preview.ghostMod.tier ? `T${preview.ghostMod.tier}` : ''}
                    </span>
                  </span>
                </div>
              );
            }
            const glow = isSlotOpenHighlight('suffix', idx);
            const isDesecrateSlot = glow && Boolean(preview?.isDesecratePreview);
            return (
              <button
                key={`empty-s-${idx}`}
                type="button"
                disabled={!editable}
                data-desecrated-eligible-slot={isDesecrateSlot ? 'true' : undefined}
                className={`${styles.poe2EmptyRow} ${
                  isDesecrateSlot
                    ? styles.emptySlotDesecrated
                    : glow
                    ? styles.emptySlotEligible
                    : ''
                }`}
                onClick={(e) => {
                  e.stopPropagation();
                  setArchitectSlot({ side: 'suffix', index: idx });
                }}
              >
                <span className={styles.poe2SideCol}>
                  {sectionLabel && <span className={styles.poe2SideLabel}>{sectionLabel}</span>}
                </span>
                <span className={styles.poe2EmptyCenter}>
                  {isDesecrateSlot ? (
                    <span className={styles.desecratedSlotBadge}>{t('card.desecratedSlotHint')}</span>
                  ) : (
                    t('card.emptySuffix')
                  )}
                </span>
                <span className={styles.poe2RightCol}>
                  <span className={styles.poe2SlotCode}>S{idx + 1}</span>
                </span>
              </button>
            );
          })}
        </div>
          </>
        )}
      </div>
    </div>
  );
}
