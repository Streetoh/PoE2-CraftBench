import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useT } from '../i18n/useT';
import type {
  ClassData,
  CorruptedData,
  CurrencyMeta,
  HistoryEntry,
  Manifest,
  Phase2Data,
} from '../lib/data/types';
import { renderModLines, renderModLinesWithRanges } from '../lib/i18n-data/render';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import type { HeadingProps, PanelFrameProps } from '../themes/contract';
import { ItemSprite } from './ItemSprite';
import styles from './ui.module.css';

interface HistoryDrawerProps {
  open: boolean;
  manifest: Manifest | null;
  phase2: Phase2Data | null;
  classData: ClassData | null;
  corruptedData: CorruptedData | null;
  PanelFrame: ComponentType<PanelFrameProps>;
  Heading: ComponentType<HeadingProps>;
  onClose: () => void;
}

export function HistoryDrawer({
  open,
  manifest,
  phase2,
  classData,
  corruptedData,
  PanelFrame,
  Heading,
  onClose,
}: HistoryDrawerProps) {
  const { t, dataLang } = useT();
  const item = useBench((s) => s.item);
  const historyEntries = useBench((s) => s.historyEntries);
  const cursor = useBench((s) => s.cursor);
  const spent = useBench((s) => s.spent);
  const checkpoints = useBench((s) => s.checkpoints);
  const jumpToHistoryStep = useBench((s) => s.jumpToHistoryStep);
  const saveCheckpoint = useBench((s) => s.saveCheckpoint);
  const restoreCheckpoint = useBench((s) => s.restoreCheckpoint);
  const duplicateCheckpoint = useBench((s) => s.duplicateCheckpoint);
  const renameCheckpoint = useBench((s) => s.renameCheckpoint);
  const deleteCheckpoint = useBench((s) => s.deleteCheckpoint);

  const drawerTab = useUI((s) => s.historyDrawerTab);
  const setDrawerTab = useUI((s) => s.setHistoryDrawerTab);
  const setComparisonOpen = useUI((s) => s.setComparisonOpen);
  const clearModHighlights = useUI((s) => s.clearModHighlights);

  const [cpName, setCpName] = useState('');
  const [editingCpId, setEditingCpId] = useState<string | null>(null);
  const [editingCpName, setEditingCpName] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const currencyByKey = useMemo(() => {
    const map = new Map<string, CurrencyMeta>();
    for (const c of manifest?.currencies ?? []) map.set(c.key, c);
    return map;
  }, [manifest]);

  const spentEntries = Object.entries(spent).filter(([, v]) => (v ?? 0) > 0);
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
    [classData, corruptedData, phase2, dataLang],
  );

  if (!open) return null;

  const formatMod = (modId: string, values: number[], withRange = true) => {
    const def = allMods[modId];
    if (!def) return modId;
    const lines = withRange
      ? renderModLinesWithRanges({ values }, def, dataLang, statsIndex)
      : renderModLines({ values }, def, dataLang, statsIndex);
    return lines.join(' / ');
  };

  const renderEntryTitle = (entry: HistoryEntry) => {
    if (entry.kind === 'currency' && entry.currencyKey) {
      return currencyByKey.get(entry.currencyKey)?.name[dataLang] ?? entry.currencyKey;
    }
    if (entry.toolName) return entry.toolName[dataLang];
    if (entry.kind === 'base') {
      return t('history.step.base', { base: entry.baseName?.[dataLang] ?? '—' });
    }
    if (entry.kind === 'quality-orb') {
      return t('history.step.qualityOrb', { quality: entry.qualityValue ?? 0 });
    }
    if (entry.kind === 'artificer') return t('history.step.artificer');
    if (entry.kind === 'socket-augment') {
      return t('history.step.socketAugment', {
        name: entry.augmentName?.[dataLang] ?? '',
        slot: (entry.socketIndex ?? 0) + 1,
      });
    }
    if (entry.kind === 'unsocket-augment') {
      return t('history.step.unsocketAugment', {
        name: entry.augmentName?.[dataLang] ?? '',
        slot: (entry.socketIndex ?? 0) + 1,
      });
    }
    if (entry.kind === 'desecrate-reveal') return t('history.step.desecrateReveal');
    if (entry.kind === 'import') {
      return t('history.step.import', { base: entry.baseName?.[dataLang] ?? '' });
    }
    if (entry.kind === 'checkpoint-restore') {
      return t('history.step.checkpointRestore', { name: entry.checkpointName ?? '' });
    }
    if (entry.kind === 'architect-inject') return t('history.step.architectInject');
    if (entry.kind === 'architect-remove') return t('history.step.architectRemove');
    if (entry.kind === 'architect-fracture') {
      return entry.fractured?.locked
        ? t('history.step.architectFractureLock')
        : t('history.step.architectFractureUnlock');
    }
    if (entry.kind === 'quality') return t('history.step.quality', { quality: entry.qualityValue ?? 0 });
    if (entry.kind === 'ilvl') return t('history.step.ilvl', { ilvl: entry.ilvlValue ?? 1 });
    if (entry.kind === 'mirror-load') return t('history.step.mirrorLoad');
    return '';
  };

  const indexedEntries = historyEntries
    .map((entry, idx) => ({ entry, idx }))
    .reverse();

  const resolveSpentChip = (k: string) => {
    if (k.startsWith('omen:')) {
      const o = phase2?.omens.find((x) => x.key === k.slice(5));
      return { icon: o?.icon, remoteIcon: o?.remoteIcon, label: o?.name[dataLang] ?? k };
    }
    if (k.startsWith('essence:')) {
      const e = phase2?.essences.find((x) => x.key === k.slice(8));
      return { icon: e?.icon, remoteIcon: e?.remoteIcon, label: e?.name[dataLang] ?? k };
    }
    if (k.startsWith('quality:')) {
      const q = phase2?.qualityCurrencies.find((x) => x.key === k.slice(8));
      return { icon: q?.icon, remoteIcon: q?.remoteIcon, label: q?.name[dataLang] ?? k };
    }
    if (k.startsWith('aug:')) {
      const a = phase2?.augments.find((x) => x.id === k.slice(4));
      return { icon: a?.icon, remoteIcon: a?.remoteIcon, label: a?.name[dataLang] ?? k };
    }
    if (k.startsWith('league:')) {
      const l = phase2?.leagueItems.find((x) => x.key === k.slice(7));
      return { icon: l?.icon, remoteIcon: l?.remoteIcon, label: l?.name[dataLang] ?? k };
    }
    const meta = currencyByKey.get(k);
    return {
      icon: meta?.icon,
      remoteIcon: meta?.remoteIcon,
      label: meta?.name[dataLang] ?? k,
      tier: meta?.tier,
    };
  };

  const handleSaveCheckpoint = () => {
    const defName =
      item && `${item.baseName?.[dataLang] ?? item.classSlug} · ${item.rarity} ${item.prefixes.length + item.suffixes.length}M`;
    saveCheckpoint(cpName || defName || 'Checkpoint');
    setCpName('');
  };

  return (
    <div className={styles.historyBackdrop} onClick={onClose} role="presentation">
      <aside
        className={styles.historyDrawerWrap}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="false"
        aria-label={t('history.title')}
      >
        <PanelFrame region="right" className={styles.historyPanelFrame}>
          <div className={styles.panelPad}>
            <div className={styles.historyTopRow}>
              <div style={{ flex: 1 }}>
                <Heading level={2}>{t('history.title')}</Heading>
              </div>
              <button type="button" className={styles.iconBtn} onClick={onClose}>
                {t('history.close')} (Esc)
              </button>
            </div>

            <div className={styles.drawerTabs}>
              <button
                type="button"
                className={`${styles.trayTab} ${drawerTab === 'history' ? styles.trayTabActive : ''}`}
                onClick={() => setDrawerTab('history')}
              >
                {t('history.tab.history')} ({Math.max(0, historyEntries.length - 1)})
              </button>
              <button
                type="button"
                className={`${styles.trayTab} ${drawerTab === 'checkpoints' ? styles.trayTabActive : ''}`}
                onClick={() => setDrawerTab('checkpoints')}
              >
                {t('history.tab.checkpoints')} ({checkpoints.length})
              </button>
            </div>

            {drawerTab === 'history' ? (
              <>
                <div className={styles.historySpentCard}>
                  <div className={styles.microLabel}>{t('history.spentTitle')}</div>
                  {spentEntries.length === 0 ? (
                    <div className={styles.spentEmpty}>{t('topbar.spentEmpty')}</div>
                  ) : (
                    <div className={styles.historySpentList}>
                      {spentEntries.map(([k, count]) => {
                        const info = resolveSpentChip(k);
                        return (
                          <span key={k} className={styles.spentChip} title={info.label}>
                            {info.icon && (
                              <ItemSprite
                                icon={info.icon}
                                remoteIcon={info.remoteIcon}
                                alt=""
                                className={styles.spentIcon}
                              />
                            )}
                            {info.tier === 'greater' && <span className={styles.miniTier}>G</span>}
                            {info.tier === 'perfect' && <span className={styles.miniTier}>P</span>}
                            <span>×{count}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className={styles.historyHintRow}>
                  <span className={styles.historyHint}>{t('history.jumpHint')}</span>
                  {indexedEntries.length >= 2 && (
                    <button
                      type="button"
                      className={styles.compareTriggerBtn}
                      onClick={() => setComparisonOpen(true)}
                    >
                      ⇄ {t('compare.openBtn')}
                    </button>
                  )}
                </div>

                <div className={styles.historyList}>
                  {indexedEntries.length <= 1 && indexedEntries[0]?.entry.kind === 'base' ? (
                    <div className={styles.emptyState}>{t('history.empty')}</div>
                  ) : null}

                  {indexedEntries.map(({ entry, idx }) => {
                    const isActive = idx === cursor;
                    const isFuture = idx > cursor;
                    const currMeta = entry.currencyKey ? currencyByKey.get(entry.currencyKey) : undefined;
                    const iconSrc = entry.toolIcon ?? currMeta?.icon;
                    const remoteSrc = entry.toolRemoteIcon ?? currMeta?.remoteIcon;
                    const isDivine = entry.currencyKey === 'divine';
                    const isVaal = entry.currencyKey === 'vaal';

                    return (
                      <button
                        key={`${entry.step}-${idx}`}
                        type="button"
                        className={`${styles.historyItem} ${isActive ? styles.historyItemActive : ''} ${
                          isFuture ? styles.historyItemFuture : ''
                        }`}
                        onClick={() => {
                          jumpToHistoryStep(idx);
                          clearModHighlights();
                        }}
                      >
                        <div className={styles.historyItemHead}>
                          <span className={styles.historyStepNum}>#{entry.step}</span>
                          {iconSrc ? (
                            <span className={styles.historyOrbIconWrap}>
                              <ItemSprite
                                icon={iconSrc}
                                remoteIcon={remoteSrc}
                                alt=""
                                className={styles.historyOrbIcon}
                              />
                              {currMeta?.tier === 'greater' && (
                                <span className={`${styles.miniBadge} ${styles.tierGreater}`}>G</span>
                              )}
                              {currMeta?.tier === 'perfect' && (
                                <span className={`${styles.miniBadge} ${styles.tierPerfect}`}>P</span>
                              )}
                            </span>
                          ) : (
                            <span className={styles.historyGlyph}>◆</span>
                          )}
                          <strong className={styles.historyItemTitle}>{renderEntryTitle(entry)}</strong>
                          {isActive && <span className={styles.historyActivePill}>{t('history.activeStep')}</span>}
                          {isFuture && <span className={styles.historyFuturePill}>{t('history.redoable')}</span>}
                        </div>

                        {entry.omensUsed && entry.omensUsed.length > 0 && (
                          <div className={styles.historyOmensRow}>
                            {entry.omensUsed.map((ok) => {
                              const om = phase2?.omens.find((o) => o.key === ok);
                              return (
                                <span key={ok} className={styles.historyOmenPill}>
                                  {om?.icon && (
                                    <ItemSprite icon={om.icon} remoteIcon={om.remoteIcon} alt="" className={styles.miniOmenIcon} />
                                  )}
                                  {om?.name[dataLang] ?? ok}
                                </span>
                              );
                            })}
                          </div>
                        )}

                        <div className={styles.historyDiffs}>
                          {isVaal && (
                            <div className={styles.diffCorrupt}>
                              {entry.corruptedOutcome === 'implicit'
                                ? t('history.vaalImplicit')
                                : entry.corruptedOutcome === 'reroll'
                                ? t('history.vaalReroll')
                                : entry.corruptedOutcome === 'exceed-socket'
                                ? t('history.vaalExceedSocket')
                                : entry.corruptedOutcome === 'exceed-quality'
                                ? t('history.vaalExceedQuality')
                                : t('history.vaalNothing')}
                            </div>
                          )}

                          {entry.removed.map((r, ri) => (
                            <div key={`rem-${ri}`} className={styles.diffRemoved}>
                              <span className={styles.diffSign}>−</span>
                              <span>
                                {formatMod(r.modId, r.values, true)}
                                {r.tier ? ` [T${r.tier}]` : ''}
                              </span>
                            </div>
                          ))}

                          {entry.added.map((a, ai) => (
                            <div key={`add-${ai}`} className={styles.diffAdded}>
                              <span className={styles.diffSign}>+</span>
                              <span>
                                {formatMod(a.modId, a.values, true)}
                                {a.tier ? ` [T${a.tier}]` : ''}
                              </span>
                            </div>
                          ))}

                          {isDivine && entry.rerolled.length === 0 && (
                            <div className={styles.diffMuted}>{t('history.divineNoChange')}</div>
                          )}

                          {entry.rerolled.map((rr, ri) => (
                            <div key={`rer-${ri}`} className={styles.diffRerolled}>
                              <span className={styles.diffSign}>~</span>
                              <span>
                                {formatMod(rr.modId, rr.beforeValues, false)} →{' '}
                                <strong>{formatMod(rr.modId, rr.afterValues, false)}</strong>
                              </span>
                            </div>
                          ))}

                          {entry.fractured && (
                            <div className={styles.diffFractured}>
                              <span className={styles.diffSign}>🔒</span>
                              <span>
                                {entry.fractured.locked
                                  ? t('history.fracturedLocked', {
                                      mod: formatMod(entry.fractured.modId, entry.fractured.values, true),
                                    })
                                  : t('history.fracturedUnlocked', {
                                      mod: formatMod(entry.fractured.modId, entry.fractured.values, true),
                                    })}
                              </span>
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className={styles.cpContainer}>
                <div className={styles.cpSaveRow}>
                  <input
                    type="text"
                    className={styles.traySearchInput}
                    placeholder={t('cp.placeholder')}
                    value={cpName}
                    onChange={(e) => setCpName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveCheckpoint();
                    }}
                  />
                  <button
                    type="button"
                    className={styles.primaryBtn}
                    disabled={!item}
                    onClick={handleSaveCheckpoint}
                  >
                    {t('cp.save')}
                  </button>
                </div>

                <div className={styles.historyList}>
                  {checkpoints.length === 0 ? (
                    <div className={styles.emptyState}>{t('cp.empty')}</div>
                  ) : (
                    checkpoints.map((cp) => (
                      <div key={cp.id} className={styles.cpCard}>
                        {editingCpId === cp.id ? (
                          <div className={styles.cpSaveRow}>
                            <input
                              type="text"
                              className={styles.traySearchInput}
                              value={editingCpName}
                              onChange={(e) => setEditingCpName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  renameCheckpoint(cp.id, editingCpName);
                                  setEditingCpId(null);
                                }
                              }}
                              autoFocus
                            />
                            <button
                              type="button"
                              className={styles.primaryBtn}
                              onClick={() => {
                                renameCheckpoint(cp.id, editingCpName);
                                setEditingCpId(null);
                              }}
                            >
                              OK
                            </button>
                          </div>
                        ) : (
                          <div className={styles.cpCardHead}>
                            <strong className={styles.cpCardTitle}>{cp.name}</strong>
                            <span className={styles.cpCardMeta}>
                              {cp.item.baseName?.[dataLang] ?? cp.item.classSlug} · ilvl {cp.item.ilvl} ·{' '}
                              {cp.item.prefixes.length}P/{cp.item.suffixes.length}S
                            </span>
                          </div>
                        )}
                        <div className={styles.cpActions}>
                          <button
                            type="button"
                            className={styles.mirrorLoadBtn}
                            onClick={() => {
                              restoreCheckpoint(cp.id);
                              clearModHighlights();
                            }}
                          >
                            {t('cp.restore')}
                          </button>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => {
                              setEditingCpId(cp.id);
                              setEditingCpName(cp.name);
                            }}
                          >
                            {t('cp.rename')}
                          </button>
                          <button
                            type="button"
                            className={styles.iconBtn}
                            onClick={() => duplicateCheckpoint(cp.id)}
                          >
                            {t('cp.duplicate')}
                          </button>
                          <button
                            type="button"
                            className={styles.mirrorDelBtn}
                            onClick={() => deleteCheckpoint(cp.id)}
                          >
                            {t('cp.delete')}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </PanelFrame>
      </aside>
    </div>
  );
}
