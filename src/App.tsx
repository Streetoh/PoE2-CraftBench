import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useT } from './i18n/useT';
import { buildAllModsLookup, loadAllBaseSummaries, loadClass, loadCorrupted, loadManifest, loadPhase2 } from './lib/data/repository';
import {
  detectRouteDeviation,
  type AdvisorPickupAction,
  type AppliedPracticeAction,
  type CraftRoute,
} from './lib/craft-advisor';
import type { BaseItem, BenchTool, ClassData, CorruptedData, Item, Manifest, Phase2Data } from './lib/data/types';
import type { CraftContext } from './lib/engine/currency';
import { renderModLines } from './lib/i18n-data/render';
import { findBaseFromPasteText, parseItemTextWithData } from './lib/io/item-parser';
import { previewTool } from './lib/preview/risk';
import { useBench } from './store/useBench';
import { useUI } from './store/useUI';
import type { ThemeDefinition } from './themes/contract';
import { applyThemeTokens, loadAllThemes, loadTheme } from './themes/registry';
import { getThemeStageUrl, preloadThemeStages } from './themes/stage-assets';
import { preloadThemeFrames } from './themes/frame-assets';
import vaalDefault from './themes/vaal-doryani/theme';
import { TopBar } from './ui/TopBar';
import { CurrencyTray } from './ui/CurrencyTray';
import { AltarWorkbench } from './ui/AltarWorkbench';
import { ModPoolInspector } from './ui/ModPoolInspector';
import { BasePicker } from './ui/BasePicker';
import { ModPickerModal } from './ui/ModPickerModal';
import { HistoryDrawer } from './ui/HistoryDrawer';
import { WellOfSoulsModal } from './ui/WellOfSoulsModal';
import { TargetModPickerModal } from './ui/TargetModPickerModal';
import { DragLayer, type ActiveDragVisual } from './ui/DragLayer';
import { TutorialWelcomeModal } from './ui/TutorialWelcomeModal';
import { TutorialOverlay } from './ui/TutorialOverlay';
import { AdvisorTutorialOverlay } from './ui/AdvisorTutorialOverlay';
import { readTutorialSeen } from './features/tutorial/tutorialMachine';
import styles from './ui/ui.module.css';

const AppearanceModal = lazy(() =>
  import('./ui/AppearanceModal').then((m) => ({ default: m.AppearanceModal })),
);
const ImportExportModal = lazy(() =>
  import('./ui/ImportExportModal').then((m) => ({ default: m.ImportExportModal })),
);
const CraftHistoryComparison = lazy(() =>
  import('./ui/CraftHistoryComparison').then((m) => ({ default: m.CraftHistoryComparison })),
);
const FeedbackModal = lazy(() =>
  import('./ui/FeedbackModal').then((m) => ({ default: m.FeedbackModal })),
);
const CraftAdvisorModal = lazy(() =>
  import('./ui/CraftAdvisorModal').then((m) => ({ default: m.CraftAdvisorModal })),
);

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export function App() {
  const { t } = useT();
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [phase2, setPhase2] = useState<Phase2Data | null>(null);
  const [corruptedData, setCorruptedData] = useState<CorruptedData | null>(null);
  const [classData, setClassData] = useState<ClassData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [themes, setThemes] = useState<ThemeDefinition[]>([vaalDefault]);
  const [activeTheme, setActiveTheme] = useState<ThemeDefinition>(vaalDefault);

  const item = useBench((s) => s.item);
  const themeId = useBench((s) => s.settings.themeId);
  const perfMode = useBench((s) => s.settings.performanceMode);
  const weightMode = useBench((s) => s.settings.weightMode);
  const activeOmens = useBench((s) => s.activeOmens);
  const selectBase = useBench((s) => s.selectBase);
  const applyTool = useBench((s) => s.applyTool);
  const unsocketAt = useBench((s) => s.unsocketAt);
  const rerollDesecration = useBench((s) => s.rerollDesecration);
  const chooseDesecration = useBench((s) => s.chooseDesecration);
  const importParsedItem = useBench((s) => s.importParsedItem);
  const undo = useBench((s) => s.undo);
  const redo = useBench((s) => s.redo);

  const heldTool = useUI((s) => s.heldTool);
  const draggingTool = useUI((s) => s.draggingTool);
  const hoveredTool = useUI((s) => s.hoveredTool);
  const isOverAltar = useUI((s) => s.isOverAltar);
  const basePickerOpen = useUI((s) => s.basePickerOpen);
  const appearanceOpen = useUI((s) => s.appearanceOpen);
  const historyOpen = useUI((s) => s.historyOpen);
  const comparisonOpen = useUI((s) => s.comparisonOpen);
  const swUpdateReady = useUI((s) => s.swUpdateReady);
  const setHeldTool = useUI((s) => s.setHeldTool);
  const setDraggingTool = useUI((s) => s.setDraggingTool);
  const setBasePickerOpen = useUI((s) => s.setBasePickerOpen);
  const setAppearanceOpen = useUI((s) => s.setAppearanceOpen);
  const setHistoryOpen = useUI((s) => s.setHistoryOpen);
  const setComparisonOpen = useUI((s) => s.setComparisonOpen);
  const setImportExportOpen = useUI((s) => s.setImportExportOpen);
  const setFeedbackOpen = useUI((s) => s.setFeedbackOpen);
  const setCraftAdvisorOpen = useUI((s) => s.setCraftAdvisorOpen);
  const startPracticePlan = useUI((s) => s.startPracticePlan);
  const markPracticeStepsDone = useUI((s) => s.markPracticeStepsDone);
  const setPracticeDeviation = useUI((s) => s.setPracticeDeviation);
  const setWellOfSoulsOpen = useUI((s) => s.setWellOfSoulsOpen);
  const setPendingTargetTool = useUI((s) => s.setPendingTargetTool);
  const setIsOverAltar = useUI((s) => s.setIsOverAltar);
  const setAltHeld = useUI((s) => s.setAltHeld);
  const triggerApplyFlash = useUI((s) => s.triggerApplyFlash);
  const addModHighlights = useUI((s) => s.addModHighlights);
  const pruneModHighlights = useUI((s) => s.pruneModHighlights);
  const clearModHighlights = useUI((s) => s.clearModHighlights);
  const tutorial = useUI((s) => s.tutorial);
  const pendingRestoreSnapshot = useUI((s) => s.pendingRestoreSnapshot);
  const dispatchTutorial = useUI((s) => s.dispatchTutorial);
  const consumePendingRestore = useUI((s) => s.consumePendingRestore);
  const setTrayTab = useUI((s) => s.setTrayTab);

  const osReduced = usePrefersReducedMotion();
  const reduced = perfMode || osReduced;

  const pointerRef = useRef({ x: 0, y: 0 });
  const dragStartRef = useRef<{ tool: BenchTool; x: number; y: number; moved: boolean } | null>(null);
  const getPointer = useCallback(() => pointerRef.current, []);

  const boot = useCallback(async () => {
    setLoadError(null);
    try {
      const initialThemeId = useBench.getState().settings.themeId;
      const [m, corr, p2, initialTheme] = await Promise.all([
        loadManifest(),
        loadCorrupted(),
        loadPhase2(),
        loadTheme(initialThemeId),
      ]);
      setManifest(m);
      setCorruptedData(corr);
      setPhase2(p2);
      setActiveTheme(initialTheme);
      applyThemeTokens(initialTheme);

      const curItem = useBench.getState().item;
      const clearedByUser = useBench.getState().clearedByUser;
      if (curItem) {
        const cls = await loadClass(curItem.classSlug);
        setClassData(cls);
      } else if (!clearedByUser) {
        const starterCls = await loadClass('body-armour');
        setClassData(starterCls);
        const starter =
          starterCls.bases.find((b) => b.dropLevel >= 60 && b.tags.includes('str_armour')) ??
          starterCls.bases[0];
        if (starter) {
          useBench
            .getState()
            .selectBase(starter, m.patch, starterCls.classMeta.affixLimits, starterCls.implicitMods);
        }
      }

      if (!readTutorialSeen()) {
        useUI.getState().dispatchTutorial({ type: 'OPEN_WELCOME' });
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    boot();
  }, [boot]);

  useEffect(() => {
    let alive = true;
    loadTheme(themeId).then((def) => {
      if (!alive) return;
      setActiveTheme(def);
      applyThemeTokens(def);
    });
    return () => {
      alive = false;
    };
  }, [themeId]);

  useEffect(() => {
    applyThemeTokens(activeTheme);
  }, [activeTheme]);

  // Expose reduced-motion / Performance Mode flag on <html> so all 18 border overlays pause cleanly
  useEffect(() => {
    document.documentElement.dataset.reduced = reduced ? 'true' : 'false';
  }, [reduced]);

  // Low-priority background preload of all 18 theme stages, frames + metadata after initial UI mount
  useEffect(() => {
    if (!manifest) return;
    const cancelStages = preloadThemeStages(activeTheme.id);
    const cancelFrames = preloadThemeFrames(activeTheme.id);
    const timer = window.setTimeout(() => {
      loadAllThemes().then((all) => {
        if (all.length > 0) setThemes(all);
      });
    }, 900);
    return () => {
      cancelStages();
      cancelFrames();
      window.clearTimeout(timer);
    };
  }, [manifest, activeTheme.id]);

  // Ensure all 18 themes are loaded immediately if user opens Appearance before idle timer fires
  useEffect(() => {
    if (!appearanceOpen || themes.length >= 18) return;
    loadAllThemes().then((all) => {
      if (all.length > 0) setThemes(all);
    });
  }, [appearanceOpen, themes.length]);

  // Restore original user piece & history whenever the tutorial finishes or is skipped
  useEffect(() => {
    if (!pendingRestoreSnapshot) return;
    const snap = consumePendingRestore();
    if (!snap) return;
    useBench.getState().restoreTutorialSnapshot(snap);
    clearModHighlights();
    setHeldTool(null);
    setWellOfSoulsOpen(false);
    setPendingTargetTool(null);
    if (snap.item) {
      loadClass(snap.item.classSlug).then(setClassData).catch(() => {});
    }
  }, [
    pendingRestoreSnapshot,
    consumePendingRestore,
    clearModHighlights,
    setHeldTool,
    setWellOfSoulsOpen,
    setPendingTargetTool,
  ]);

  const handleStartTutorial = useCallback(async () => {
    const bench = useBench.getState();
    const snapshot = bench.captureTutorialSnapshot();

    setBasePickerOpen(false);
    setAppearanceOpen(false);
    setHistoryOpen(false);
    setComparisonOpen(false);
    setImportExportOpen(false);
    setFeedbackOpen(false);
    setCraftAdvisorOpen(false);
    setWellOfSoulsOpen(false);
    setPendingTargetTool(null);
    setHeldTool(null);
    clearModHighlights();
    setTrayTab('orbs');
    bench.setUsableOnly(false);

    try {
      const m = manifest ?? (await loadManifest());
      const cls = await loadClass('body-armour');
      setClassData(cls);
      const practiceBase =
        cls.bases.find((b) => b.name.en === 'Dastard Armour') ??
        cls.bases.find((b) => b.dropLevel >= 60 && b.tags.includes('str_dex_armour')) ??
        cls.bases[0];
      if (practiceBase) {
        bench.selectBase(practiceBase, m.patch, cls.classMeta.affixLimits, cls.implicitMods);
        useBench.getState().setIlvl(67);
        useBench.getState().resetSession();
      }
    } catch {
      // keep existing base if loading fails
    }

    dispatchTutorial({ type: 'START_TUTORIAL', snapshot });
  }, [
    manifest,
    setBasePickerOpen,
    setAppearanceOpen,
    setHistoryOpen,
    setComparisonOpen,
    setImportExportOpen,
    setFeedbackOpen,
    setCraftAdvisorOpen,
    setWellOfSoulsOpen,
    setPendingTargetTool,
    setHeldTool,
    clearModHighlights,
    setTrayTab,
    dispatchTutorial,
  ]);

  const handleSkipWelcome = useCallback(() => {
    dispatchTutorial({ type: 'SKIP_TUTORIAL' });
  }, [dispatchTutorial]);

  useEffect(() => {
    if (!item || !manifest) return;
    if (classData?.classMeta.slug === item.classSlug) return;
    loadClass(item.classSlug).then(setClassData);
  }, [item?.classSlug, manifest, classData]);

  const activeBase: BaseItem | null = useMemo(() => {
    if (!item || !classData) return null;
    return classData.bases.find((b) => b.id === item.baseId) ?? null;
  }, [item, classData]);

  const allLookup = useMemo(
    () => buildAllModsLookup(classData, corruptedData, phase2),
    [classData, corruptedData, phase2],
  );

  const craftCtx: CraftContext | null = useMemo(() => {
    if (!activeBase || !classData) return null;
    return {
      base: activeBase,
      mods: classData.mods,
      implicitMods: classData.implicitMods,
      corruptedMods: corruptedData?.mods,
      phase2: phase2 ?? undefined,
      allMods: allLookup.mods,
      activeOmens,
      weightMode,
    };
  }, [activeBase, classData, corruptedData, phase2, allLookup, activeOmens, weightMode]);

  const activePreviewTool: BenchTool | null = draggingTool ?? heldTool ?? hoveredTool;

  const preview = useMemo(() => {
    if (!item || !craftCtx || !activePreviewTool) return null;
    return previewTool(item, activePreviewTool, craftCtx);
  }, [item, craftCtx, activePreviewTool]);

  const executeTool = useCallback(
    (tool: BenchTool, keepHeld: boolean, opts?: { targetUid?: string; socketIndex?: number }) => {
      if (!craftCtx) return;

      // Conquerors Forgemark/Upgrade/Bloodvial need a target modifier
      if (tool.kind === 'league' && phase2) {
        const li = phase2.leagueItems.find((x) => x.key === tool.key);
        if (li && li.action !== 'desecrate' && !opts?.targetUid) {
          setPendingTargetTool(tool);
          if (!keepHeld) setHeldTool(null);
          return;
        }
      }

      const prevItemSnapshot = useBench.getState().item;
      const omensBeforeApply = [...useBench.getState().activeOmens];
      const out = applyTool(tool, craftCtx, opts);
      if (out.applied) {
        triggerApplyFlash();
        // Brief result pulse on the winning Vaal outcome card before settling
        if (tool.kind === 'orb' && tool.key === 'vaal' && !reduced) {
          const st = useBench.getState();
          const latest = st.historyEntries[st.cursor];
          const co = latest?.corruptedOutcome;
          const mappedOutcome =
            co === 'implicit'
              ? 'implicit'
              : co === 'reroll'
              ? 'reroll'
              : co === 'exceed-socket' || co === 'exceed-quality'
              ? 'exceed'
              : 'nothing';
          useUI.getState().triggerVaalResultPulse(mappedOutcome);
          window.setTimeout(() => {
            useUI.getState().clearVaalResultPulse();
          }, 680);
        }
        const cur = useBench.getState().item;
        if (cur) {
          const validUids = new Set([
            ...cur.implicits.map((r) => r.uid),
            ...cur.prefixes.map((r) => r.uid),
            ...cur.suffixes.map((r) => r.uid),
          ]);
          pruneModHighlights(validUids);
        }
        if (out.addedUids.length > 0) addModHighlights(out.addedUids, 'new');
        if (out.changedUids.length > 0) addModHighlights(out.changedUids, 'changed');
        if (out.openedWellOfSouls) setWellOfSoulsOpen(true);

        // Evaluate Craft Checklist route progress / deviation (non-blocking)
        const uiState = useUI.getState();
        const plan = uiState.practicePlan;
        if (
          plan &&
          uiState.tutorial.phase === 'idle' &&
          prevItemSnapshot &&
          cur &&
          activeBase &&
          !out.openedWellOfSouls
        ) {
          const activeStep = plan.steps.find((s) => !plan.checkedIds[s.id]);
          if (activeStep) {
            const action: AppliedPracticeAction =
              tool.kind === 'league' &&
              phase2?.leagueItems.find((li) => li.key === tool.key)?.league === 'conquerors'
                ? { kind: 'cow', leagueKey: tool.key }
                : { kind: 'tool', tool, activeOmens: omensBeforeApply };
            const devRes = detectRouteDeviation({
              activeStep,
              allSteps: plan.steps,
              checkedIds: plan.checkedIds,
              action,
              prevItem: prevItemSnapshot,
              nextItem: cur,
              base: activeBase,
              ctx: { manifest, phase2 },
              lang: useBench.getState().settings.langMode,
            });
            if (devRes.status === 'deviated' || devRes.status === 'corrupted_terminal') {
              setPracticeDeviation(devRes);
            } else {
              if (devRes.status === 'on_track' && plan.deviation) {
                setPracticeDeviation(null);
              }
              if (devRes.autoCompleteStepIds && devRes.autoCompleteStepIds.length > 0) {
                markPracticeStepsDone(devRes.autoCompleteStepIds);
              }
            }
          }
        }

        if (useUI.getState().tutorial.phase === 'active') {
          if (tool.kind === 'orb') {
            if (tool.key.startsWith('transmutation')) {
              dispatchTutorial({ type: 'TRANSMUTATION_APPLIED' });
            } else if (tool.key.startsWith('augmentation')) {
              dispatchTutorial({ type: 'AUGMENTATION_APPLIED' });
            } else if (tool.key.startsWith('regal')) {
              dispatchTutorial({ type: 'REGAL_APPLIED' });
            } else if (tool.key.startsWith('exalted')) {
              const totalExplicitCount = (cur?.prefixes.length ?? 0) + (cur?.suffixes.length ?? 0);
              dispatchTutorial({ type: 'EXALTED_APPLIED', totalExplicitCount });
            }
          } else if (tool.kind === 'league' && phase2) {
            const li = phase2.leagueItems.find((x) => x.key === tool.key);
            if (li && li.action !== 'desecrate') {
              const benchState = useBench.getState();
              const latestEntry = benchState.historyEntries[benchState.cursor];
              const removedRec = latestEntry?.removed[0];
              const addedRec = latestEntry?.added[0];
              const buildSnapshot = (
                rec: { modId: string; values: number[] } | undefined,
                fallbackEn: string,
                fallbackEs: string,
              ) => {
                const def = rec ? allLookup.mods[rec.modId] : undefined;
                const formatLang = (lang: 'en' | 'es', fallback: string): string => {
                  if (!rec) return fallback;
                  if (!def) return rec.modId;
                  const sIdx = lang === 'es' ? allLookup.statsEs : allLookup.statsEn;
                  return renderModLines({ values: rec.values }, def, lang, sIdx).join(' / ');
                };
                const primaryStat = def?.stats[0];
                const primaryValue = rec?.values[0];
                return {
                  text: {
                    en: formatLang('en', fallbackEn),
                    es: formatLang('es', fallbackEs),
                  },
                  statId: primaryStat?.id ?? null,
                  value: typeof primaryValue === 'number' ? primaryValue : null,
                  min: typeof primaryStat?.min === 'number' ? primaryStat.min : null,
                  max: typeof primaryStat?.max === 'number' ? primaryStat.max : null,
                };
              };
              dispatchTutorial({
                type: 'COW_APPLIED',
                change: {
                  oldMod: buildSnapshot(removedRec, 'previous modifier', 'modificador anterior'),
                  newMod: buildSnapshot(addedRec, 'Conqueror modifier', 'modificador de Conquistador'),
                  newModUid: out.addedUids[0] ?? '',
                },
              });
            }
          }
        }
      }
      if (!keepHeld && useUI.getState().heldTool) setHeldTool(null);
    },
    [
      craftCtx,
      phase2,
      manifest,
      activeBase,
      allLookup,
      applyTool,
      triggerApplyFlash,
      pruneModHighlights,
      addModHighlights,
      setWellOfSoulsOpen,
      setPendingTargetTool,
      setHeldTool,
      dispatchTutorial,
      markPracticeStepsDone,
      setPracticeDeviation,
    ],
  );

  const handleCardClick = useCallback(
    (shiftKey: boolean) => {
      if (shiftKey) {
        window.getSelection()?.removeAllRanges();
      }
      if (!heldTool) return;
      executeTool(heldTool, shiftKey);
    },
    [heldTool, executeTool],
  );

  const handleModRowClick = useCallback(
    (uid: string) => {
      if (!heldTool || heldTool.kind !== 'league') return;
      executeTool(heldTool, false, { targetUid: uid });
    },
    [heldTool, executeTool],
  );

  const handleSocketClick = useCallback(
    (socketIndex: number) => {
      if (!heldTool || heldTool.kind !== 'augment') return;
      executeTool(heldTool, false, { socketIndex });
    },
    [heldTool, executeTool],
  );

  const handleUnsocket = useCallback(
    (socketIndex: number) => {
      if (!craftCtx) return;
      unsocketAt(socketIndex, craftCtx);
    },
    [craftCtx, unsocketAt],
  );

  const handleStartDrag = useCallback(
    (tool: BenchTool, e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.shiftKey) {
        e.preventDefault();
        window.getSelection()?.removeAllRanges();
      }
      pointerRef.current = { x: e.clientX, y: e.clientY };
      dragStartRef.current = { tool, x: e.clientX, y: e.clientY, moved: false };
    },
    [],
  );

  useEffect(() => {
    const toolEq = (a: BenchTool | null, b: BenchTool): boolean => {
      if (!a || a.kind !== b.kind) return false;
      if (a.kind === 'augment' && b.kind === 'augment') return a.id === b.id;
      if (a.kind !== 'augment' && b.kind !== 'augment') return a.key === b.key;
      return false;
    };

    const onMove = (e: PointerEvent) => {
      pointerRef.current = { x: e.clientX, y: e.clientY };
      const ds = dragStartRef.current;
      if (ds && !ds.moved) {
        const dist = Math.hypot(e.clientX - ds.x, e.clientY - ds.y);
        if (dist > 6) {
          ds.moved = true;
          setDraggingTool(ds.tool);
          setHeldTool(null);
        }
      }
      if (dragStartRef.current?.moved || useUI.getState().heldTool) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const overCard = Boolean(el?.closest('[data-item-card="true"]'));
        setIsOverAltar(overCard);
      }
    };

    const onUp = (e: PointerEvent) => {
      const ds = dragStartRef.current;
      if (!ds) return;
      dragStartRef.current = null;

      if (ds.moved) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const socketEl = el?.closest('[data-socket-index]') as HTMLElement | null;
        const modEl = el?.closest('[data-mod-uid]') as HTMLElement | null;
        const droppedOnCard = Boolean(el?.closest('[data-item-card="true"]'));
        setDraggingTool(null);
        setIsOverAltar(false);
        if (droppedOnCard) {
          const socketIndex = socketEl ? Number(socketEl.dataset.socketIndex) : undefined;
          const targetUid = modEl?.dataset.modUid;
          executeTool(ds.tool, false, { socketIndex, targetUid });
        }
      } else {
        const curHeld = useUI.getState().heldTool;
        setHeldTool(toolEq(curHeld, ds.tool) ? null : ds.tool);
      }
    };

    const onContext = (e: MouseEvent) => {
      if (useUI.getState().heldTool || useUI.getState().draggingTool) {
        e.preventDefault();
        setHeldTool(null);
        setDraggingTool(null);
        setIsOverAltar(false);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('contextmenu', onContext);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('contextmenu', onContext);
    };
  }, [executeTool, setDraggingTool, setHeldTool, setIsOverAltar]);

  // Global keyboard shortcuts + global Ctrl+V PoE 2 item paste
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName ?? '';
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Alt') {
        if (!isTyping) {
          if (useBench.getState().settings.itemCardViewMode === 'simple' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
            e.preventDefault();
          }
          setAltHeld(true);
        }
        return;
      }

      if (e.key === 'Escape') {
        if (useUI.getState().heldTool || useUI.getState().draggingTool) {
          setHeldTool(null);
          setDraggingTool(null);
          setIsOverAltar(false);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setBasePickerOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (!isTyping) {
          e.preventDefault();
          undo();
          clearModHighlights();
          setPracticeDeviation(null);
        }
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        if (!isTyping) {
          e.preventDefault();
          redo();
          clearModHighlights();
        }
      } else if (
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'h' &&
        !isTyping &&
        !useUI.getState().basePickerOpen &&
        !useUI.getState().appearanceOpen &&
        !useUI.getState().importExportOpen &&
        !useUI.getState().feedbackOpen &&
        !useUI.getState().craftAdvisorOpen &&
        !useUI.getState().architectSlot
      ) {
        e.preventDefault();
        setHistoryOpen(!useUI.getState().historyOpen);
      }
    };

    const onPaste = async (e: ClipboardEvent) => {
      const tag = document.activeElement?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (!/(Item Class:|Clase de objeto:|Rarity:|Rareza:)/i.test(text)) return;
      e.preventDefault();
      try {
        const allBases = await loadAllBaseSummaries();
        const { base: matchedBase } = findBaseFromPasteText(
          text,
          allBases.map((x) => x.base),
        );
        if (!matchedBase) {
          setImportExportOpen(true, text, []);
          return;
        }
        const cls = await loadClass(matchedBase.classSlug);
        const parsed = parseItemTextWithData(text, matchedBase, cls, corruptedData, phase2);
        if (parsed.ok && parsed.item) {
          setClassData(cls);
          importParsedItem(parsed.item, matchedBase.name.en);
          clearModHighlights();
          const hasVerificationIssue = Boolean(parsed.verification && !parsed.verification.ok);
          if (parsed.unresolvedLines.length > 0 || hasVerificationIssue) {
            setImportExportOpen(true, text, parsed.unresolvedLines, parsed.verification ?? null);
          }
        } else {
          setImportExportOpen(true, text, [], null);
        }
      } catch {
        setImportExportOpen(true, text, []);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setAltHeld(false);
    };
    const onWindowBlur = () => setAltHeld(false);
    const onVisibility = () => {
      if (document.hidden) setAltHeld(false);
    };

    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('paste', onPaste);
    };
  }, [
    undo,
    redo,
    corruptedData,
    phase2,
    importParsedItem,
    clearModHighlights,
    setBasePickerOpen,
    setHistoryOpen,
    setImportExportOpen,
    setHeldTool,
    setDraggingTool,
    setIsOverAltar,
    setAltHeld,
    setPracticeDeviation,
  ]);

  const handleSelectBase = useCallback(
    async (base: BaseItem) => {
      if (!manifest) return;
      const cls = await loadClass(base.classSlug);
      setClassData(cls);
      selectBase(base, manifest.patch, cls.classMeta.affixLimits, cls.implicitMods);
      clearModHighlights();
      setHeldTool(null);
      dispatchTutorial({ type: 'BASE_SELECTED' });
    },
    [manifest, selectBase, clearModHighlights, setHeldTool, dispatchTutorial],
  );

  const handlePracticeRoute = useCallback(
    (
      route: CraftRoute,
      targetCls: ClassData,
      targetName: string,
      optimalIlvl: number,
      targetItem: Item,
    ) => {
      setClassData(targetCls);
      importParsedItem(route.practiceItem, targetName);
      clearModHighlights();
      setHeldTool(null);
      startPracticePlan({
        routeId: route.id,
        routeTitleKey: route.titleKey,
        targetName,
        optimalIlvl,
        targetItem,
        originalRoute: route,
        practiceItemTemplate: route.practiceItem,
        steps: route.steps,
      });
      setCraftAdvisorOpen(false);
    },
    [importParsedItem, clearModHighlights, setHeldTool, startPracticePlan, setCraftAdvisorOpen],
  );

  const handleAdvisorLoadFreshBase = useCallback(
    (freshItem: Item) => {
      importParsedItem(freshItem, freshItem.baseName?.en ?? freshItem.baseId);
      clearModHighlights();
      setHeldTool(null);
      setCraftAdvisorOpen(false);
    },
    [importParsedItem, clearModHighlights, setHeldTool, setCraftAdvisorOpen],
  );

  const handleAdvisorPickup = useCallback(
    (action: AdvisorPickupAction) => {
      if (action.omenKeys && action.omenKeys.length > 0) {
        useBench.getState().activateOmens(action.omenKeys);
      }
      setTrayTab(action.tab);
      setHeldTool(action.tool);
      setCraftAdvisorOpen(false);
    },
    [setTrayTab, setHeldTool, setCraftAdvisorOpen],
  );

  const activeDragVisual: ActiveDragVisual | null = useMemo(() => {
    const tool = draggingTool ?? heldTool;
    if (!tool) return null;
    if (tool.kind === 'orb' && manifest) {
      const c = manifest.currencies.find((x) => x.key === tool.key);
      if (!c) return null;
      return {
        icon: c.icon,
        remoteIcon: c.remoteIcon,
        badge: c.tier === 'perfect' ? 'P' : c.tier === 'greater' ? 'G' : undefined,
        badgeColor: c.tier === 'perfect' ? '#d4a843' : '#5fd3c0',
      };
    }
    if (tool.kind === 'essence' && phase2) {
      const e = phase2.essences.find((x) => x.key === tool.key);
      return e ? { icon: e.icon, remoteIcon: e.remoteIcon } : null;
    }
    if (tool.kind === 'quality' && phase2) {
      const q = phase2.qualityCurrencies.find((x) => x.key === tool.key);
      return q ? { icon: q.icon, remoteIcon: q.remoteIcon } : null;
    }
    if (tool.kind === 'augment' && phase2) {
      const a = phase2.augments.find((x) => x.id === tool.id);
      return a ? { icon: a.icon, remoteIcon: a.remoteIcon } : null;
    }
    if (tool.kind === 'league' && phase2) {
      const l = phase2.leagueItems.find((x) => x.key === tool.key);
      return l ? { icon: l.icon, remoteIcon: l.remoteIcon } : null;
    }
    return null;
  }, [draggingTool, heldTool, manifest, phase2]);

  const dragTone: 'neutral' | 'valid' | 'danger' =
    preview && (isOverAltar || Boolean(preview.terminal))
      ? !preview.legal || preview.favorites.length > 0 || Boolean(preview.terminal)
        ? 'danger'
        : 'valid'
      : 'neutral';

  const { PanelFrame, AltarStage, Heading, DragTrail, DangerBanner } = activeTheme.components;
  const stageUrl = getThemeStageUrl(activeTheme.id);

  return (
    <>
      <div className="desktopOnlyNotice" role="alert">
        <h1>{t('app.desktopOnly.title')}</h1>
        <p>{t('app.desktopOnly.body')}</p>
      </div>

      <div className={styles.appShell}>
        {stageUrl && (
          <div className={styles.stageBackdropLayer} aria-hidden="true">
            <img src={stageUrl} alt="" className={styles.stageBackdropImg} />
            <div className={styles.stageBackdropVignette} />
          </div>
        )}

        <TopBar manifest={manifest} phase2={phase2} activeBase={activeBase} PanelFrame={PanelFrame} />

        {loadError ? (
          <div className={styles.emptyState}>
            <p>{t('app.loadError')} ({loadError})</p>
            <button type="button" className={styles.primaryBtn} onClick={boot}>
              {t('app.retry')}
            </button>
          </div>
        ) : (
          <div className={styles.workspace}>
            <CurrencyTray
              manifest={manifest}
              phase2={phase2}
              item={item}
              base={activeBase}
              classData={classData}
              ctx={craftCtx}
              PanelFrame={PanelFrame}
              Heading={Heading}
              onStartDrag={handleStartDrag}
            />

            <AltarWorkbench
              manifest={manifest}
              phase2={phase2}
              item={item}
              base={activeBase}
              classData={classData}
              corruptedData={corruptedData}
              ctx={craftCtx}
              preview={preview}
              reduced={reduced}
              AltarStage={AltarStage}
              DangerBanner={DangerBanner}
              onApplyToItem={handleCardClick}
              onModRowClick={handleModRowClick}
              onSocketClick={handleSocketClick}
              onUnsocket={handleUnsocket}
            />

            <ModPoolInspector
              manifest={manifest}
              phase2={phase2}
              item={item}
              base={activeBase}
              classData={classData}
              corruptedData={corruptedData}
              ctx={craftCtx}
              activeTool={activePreviewTool}
              preview={preview}
              PanelFrame={PanelFrame}
              Heading={Heading}
            />
          </div>
        )}

        <footer className={styles.footerBar}>
          <span>{t('app.disclaimer')}</span>
          <span>
            {manifest ? `RePoE PoE2 v${manifest.patch} · ${manifest.totalBases} bases` : t('app.loading')}
          </span>
        </footer>
      </div>

      <HistoryDrawer
        open={historyOpen}
        manifest={manifest}
        phase2={phase2}
        classData={classData}
        corruptedData={corruptedData}
        PanelFrame={PanelFrame}
        Heading={Heading}
        onClose={() => setHistoryOpen(false)}
      />

      <WellOfSoulsModal
        item={item}
        base={activeBase}
        phase2={phase2}
        classData={classData}
        ctx={craftCtx}
        onRerollEchoes={() => {
          if (craftCtx) rerollDesecration(craftCtx);
        }}
        onChooseOption={(idx) => {
          if (!craftCtx) return;
          const prevSnap = useBench.getState().item;
          const boneKey = prevSnap?.pendingDesecration?.boneKey;
          const out = chooseDesecration(idx, craftCtx);
          if (out.applied) {
            triggerApplyFlash();
            if (out.addedUids.length > 0) addModHighlights(out.addedUids, 'new');
            dispatchTutorial({ type: 'DESECRATED_REVEALED' });
            const uiState = useUI.getState();
            const plan = uiState.practicePlan;
            const cur = useBench.getState().item;
            if (plan && uiState.tutorial.phase === 'idle' && prevSnap && cur && activeBase) {
              const activeStep = plan.steps.find((s) => !plan.checkedIds[s.id]);
              if (activeStep) {
                const devRes = detectRouteDeviation({
                  activeStep,
                  allSteps: plan.steps,
                  checkedIds: plan.checkedIds,
                  action: { kind: 'desecrate-reveal', boneKey },
                  prevItem: prevSnap,
                  nextItem: cur,
                  base: activeBase,
                  ctx: { manifest, phase2 },
                  lang: useBench.getState().settings.langMode,
                });
                if (devRes.status === 'deviated' || devRes.status === 'corrupted_terminal') {
                  setPracticeDeviation(devRes);
                } else {
                  if (plan.deviation) setPracticeDeviation(null);
                  if (devRes.autoCompleteStepIds && devRes.autoCompleteStepIds.length > 0) {
                    markPracticeStepsDone(devRes.autoCompleteStepIds);
                  }
                }
              }
            }
          }
        }}
      />

      <Suspense fallback={null}>
        <ImportExportModal
          manifest={manifest}
          item={item}
          base={activeBase}
          classData={classData}
          corruptedData={corruptedData}
          phase2Data={phase2}
          onImportedBase={(cls) => setClassData(cls)}
        />
        <FeedbackModal
          manifest={manifest}
          item={item}
          base={activeBase}
          classData={classData}
          corruptedData={corruptedData}
          phase2Data={phase2}
        />
        <CraftAdvisorModal
          manifest={manifest}
          item={item}
          base={activeBase}
          classData={classData}
          corruptedData={corruptedData}
          phase2={phase2}
          onPracticeRoute={handlePracticeRoute}
          onPickupAction={handleAdvisorPickup}
          onLoadFreshBase={handleAdvisorLoadFreshBase}
        />
      </Suspense>

      <TargetModPickerModal
        item={item}
        ctx={craftCtx}
        classData={classData}
        phase2={phase2}
        onSelectTarget={(tool, targetUid) => executeTool(tool, false, { targetUid })}
      />

      <BasePicker
        open={basePickerOpen}
        manifest={manifest}
        onClose={() => setBasePickerOpen(false)}
        onSelect={handleSelectBase}
      />

      <ModPickerModal item={item} base={activeBase} classData={classData} />

      <Suspense fallback={null}>
        <AppearanceModal
          open={appearanceOpen}
          themes={themes}
          onClose={() => setAppearanceOpen(false)}
        />

        <CraftHistoryComparison
          open={comparisonOpen}
          base={activeBase}
          classData={classData}
          corruptedData={corruptedData}
          phase2={phase2}
          onClose={() => setComparisonOpen(false)}
        />
      </Suspense>

      <DragLayer
        activeVisual={activeDragVisual}
        getPointer={getPointer}
        tone={dragTone}
        reduced={reduced}
        DragTrail={DragTrail}
      />

      <TutorialWelcomeModal
        open={tutorial.phase === 'welcome'}
        onStart={handleStartTutorial}
        onSkip={handleSkipWelcome}
      />

      <TutorialOverlay phase2={phase2} reduced={reduced} />

      <AdvisorTutorialOverlay reduced={reduced} />

      {swUpdateReady && (
        <div className={styles.swToast} role="status">
          <span>{t('app.swUpdate.message')}</span>
          <button
            type="button"
            className={styles.primaryBtn}
            onClick={() => {
              const fn = (window as unknown as { __poe2UpdateSW?: (r?: boolean) => Promise<void> }).__poe2UpdateSW;
              fn?.(true);
            }}
          >
            {t('app.swUpdate.reload')}
          </button>
        </div>
      )}
    </>
  );
}
