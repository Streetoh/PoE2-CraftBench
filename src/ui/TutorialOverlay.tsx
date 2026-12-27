import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import type { Phase2Data } from '../lib/data/types';
import {
  computeArrowPlacement,
  computeCardPlacementForTargets,
  resolveTutorialStepCue,
  type ArrowSide,
  type TutorialRect,
  type TutorialTargetSpec,
} from '../features/tutorial/tutorialMachine';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface TutorialOverlayProps {
  phase2: Phase2Data | null;
  reduced: boolean;
}

const DEFAULT_CUTOUT_PAD = 6;

interface MeasuredTarget {
  spec: TutorialTargetSpec;
  rect: TutorialRect;
  cutout: TutorialRect;
}

function BouncingGoldenArrow({
  side,
  x,
  y,
  reduced,
  targetId,
  gradId,
}: {
  side: ArrowSide;
  x: number;
  y: number;
  reduced: boolean;
  targetId: string;
  gradId: string;
}) {
  // Arrow SVG points into the spotlighted target:
  // side === 'right' -> arrow sits right of target, points LEFT
  // side === 'left' -> arrow sits left of target, points RIGHT
  // side === 'bottom' -> arrow sits below target, points UP
  // side === 'top' -> arrow sits above target, points DOWN
  const dirClass =
    side === 'right'
      ? styles.tutorialArrowLeft
      : side === 'left'
      ? styles.tutorialArrowRight
      : side === 'bottom'
      ? styles.tutorialArrowUp
      : styles.tutorialArrowDown;

  return (
    <div
      className={`${styles.tutorialArrowWrap} ${dirClass} ${reduced ? styles.tutorialArrowReduced : ''}`}
      style={{ left: x, top: y }}
      aria-hidden="true"
      data-tutorial-arrow={side}
      data-tutorial-arrow-target={targetId}
    >
      <svg width="36" height="36" viewBox="0 0 36 36" className={styles.tutorialArrowSvg}>
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff0b3" />
            <stop offset="55%" stopColor="#f0c05a" />
            <stop offset="100%" stopColor="#b57d24" />
          </linearGradient>
        </defs>
        <path
          d="M5 18 H26 M19 10 L28 18 L19 26"
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function TutorialOverlay({ phase2, reduced }: TutorialOverlayProps) {
  const { t, langMode } = useT();
  const item = useBench((s) => s.item);
  const tutorial = useUI((s) => s.tutorial);
  const trayTab = useUI((s) => s.trayTab);
  const heldTool = useUI((s) => s.heldTool);
  const basePickerOpen = useUI((s) => s.basePickerOpen);
  const wellOfSoulsOpen = useUI((s) => s.wellOfSoulsOpen);
  const pendingTargetTool = useUI((s) => s.pendingTargetTool);
  const comparisonOpen = useUI((s) => s.comparisonOpen);
  const importExportOpen = useUI((s) => s.importExportOpen);
  const craftAdvisorOpen = useUI((s) => s.craftAdvisorOpen);
  const appearanceOpen = useUI((s) => s.appearanceOpen);
  const dispatchTutorial = useUI((s) => s.dispatchTutorial);

  const heldLeagueAction = useMemo(() => {
    if (heldTool?.kind !== 'league' || !phase2) return null;
    return phase2.leagueItems.find((li) => li.key === heldTool.key)?.action ?? null;
  }, [heldTool, phase2]);

  const itemExplicitCount = (item?.prefixes.length ?? 0) + (item?.suffixes.length ?? 0);

  const cue = useMemo(
    () =>
      resolveTutorialStepCue(tutorial, {
        trayTab,
        heldTool,
        heldLeagueAction,
        itemRarity: item?.rarity ?? null,
        itemExplicitCount,
        basePickerOpen,
        wellOfSoulsOpen,
        targetPickerOpen: Boolean(pendingTargetTool),
        comparisonOpen,
        importExportOpen,
        craftAdvisorOpen,
        appearanceOpen,
        lang: langMode,
      }),
    [
      tutorial,
      trayTab,
      heldTool,
      heldLeagueAction,
      item?.rarity,
      itemExplicitCount,
      basePickerOpen,
      wellOfSoulsOpen,
      pendingTargetTool,
      comparisonOpen,
      importExportOpen,
      craftAdvisorOpen,
      appearanceOpen,
      langMode,
    ],
  );

  const isSkipCallout = tutorial.phase === 'skipped-callout';
  const activeSpecs: TutorialTargetSpec[] = useMemo(() => {
    if (isSkipCallout) {
      return [{ id: 'topbar-help', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' }];
    }
    if (!cue || cue.pausedForModal) return [];
    return cue.targets;
  }, [isSkipCallout, cue]);

  const specsSignature = activeSpecs.map((s) => s.id).join('|');

  const [measured, setMeasured] = useState<MeasuredTarget[]>([]);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1920,
    h: typeof window !== 'undefined' ? window.innerHeight : 1080,
  }));

  // Auto-dismiss skip callout after 7s (no timers inside active tutorial steps!)
  useEffect(() => {
    if (!isSkipCallout) return;
    const timer = window.setTimeout(() => {
      dispatchTutorial({ type: 'DISMISS_SKIP_CALLOUT' });
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [isSkipCallout, dispatchTutorial]);

  const measure = useCallback(() => {
    if (activeSpecs.length === 0 || typeof document === 'undefined') {
      setMeasured([]);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });

    const out: MeasuredTarget[] = [];
    for (const spec of activeSpecs) {
      const el = document.querySelector(`[data-tutorial-target="${spec.id}"]`) as HTMLElement | null;
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const pad = spec.pad ?? DEFAULT_CUTOUT_PAD;
      const left = Math.max(0, Math.min(vw, r.left - pad));
      const top = Math.max(0, Math.min(vh, r.top - pad));
      const right = Math.max(left, Math.min(vw, r.right + pad));
      const bottom = Math.max(top, Math.min(vh, r.bottom + pad));
      const width = right - left;
      const height = bottom - top;
      if (width <= 0 || height <= 0) continue;
      out.push({
        spec,
        rect: { left: r.left, top: r.top, width: r.width, height: r.height },
        cutout: { left, top, width, height },
      });
    }
    setMeasured(out);
  }, [activeSpecs]);

  // Scroll the primary arrowed target into view once when step targets change
  useEffect(() => {
    if (activeSpecs.length === 0 || typeof document === 'undefined') return;
    const focusSpec = activeSpecs.find((s) => s.arrow) ?? activeSpecs[0];
    const el = document.querySelector(`[data-tutorial-target="${focusSpec.id}"]`) as HTMLElement | null;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    }
    const raf = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(raf);
  }, [specsSignature, activeSpecs, reduced, measure]);

  useLayoutEffect(() => {
    if (activeSpecs.length === 0) {
      setMeasured([]);
      return;
    }
    measure();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && document.body) {
      ro.observe(document.body);
      for (const spec of activeSpecs) {
        const el = document.querySelector(`[data-tutorial-target="${spec.id}"]`) as HTMLElement | null;
        if (el) ro.observe(el);
      }
    }

    const onScrollOrResize = () => measure();
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    const poll = window.setInterval(measure, 160);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.clearInterval(poll);
    };
  }, [specsSignature, activeSpecs, measure]);

  if (activeSpecs.length === 0) return null;

  const arrowedTargets = measured.filter((m) => m.spec.arrow);
  const cardW = 356;
  const cardH = isSkipCallout
    ? 136
    : cue?.jokeKey
    ? 236
    : cue?.stepId === 'craft-advisor'
    ? 226
    : 186;
  const cardPos = computeCardPlacementForTargets(
    measured.map((m) => m.cutout),
    viewport.w,
    viewport.h,
    cardW,
    cardH,
  );

  return (
    <div
      className={styles.tutorialLayer}
      data-tutorial-overlay={isSkipCallout ? 'skip-callout' : 'active'}
      data-tutorial-targets-count={measured.length}
    >
      {/* Multi-cutout SVG mask leaves ALL spotlighted elements 100% illuminated & clickable */}
      {measured.length > 0 && (
        <svg
          className={styles.tutorialScrimSvg}
          width={viewport.w}
          height={viewport.h}
          viewBox={`0 0 ${viewport.w} ${viewport.h}`}
          aria-hidden="true"
        >
          <defs>
            <mask id="poe2TutorialMultiMask">
              <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
              {measured.map((m) => (
                <rect
                  key={m.spec.id}
                  x={m.cutout.left}
                  y={m.cutout.top}
                  width={m.cutout.width}
                  height={m.cutout.height}
                  rx="5"
                  ry="5"
                  fill="black"
                />
              ))}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width={viewport.w}
            height={viewport.h}
            fill="rgba(4, 3, 6, 0.72)"
            mask="url(#poe2TutorialMultiMask)"
          />
        </svg>
      )}

      {/* Golden pulsing rings for every target with ring !== false */}
      {measured.map((m) => {
        if (m.spec.ring === false) return null;
        return (
          <div
            key={`ring-${m.spec.id}`}
            className={`${styles.tutorialSpotlightRing} ${reduced ? styles.tutorialSpotlightRingStatic : ''}`}
            style={{
              left: m.cutout.left,
              top: m.cutout.top,
              width: m.cutout.width,
              height: m.cutout.height,
            }}
            aria-hidden="true"
            data-tutorial-spotlight={m.spec.id}
          />
        );
      })}

      {/* Independent bouncing golden arrows (supports 1, 2 or more simultaneous arrows) */}
      {arrowedTargets.map((m, idx) => {
        const arrow = computeArrowPlacement(m.cutout, viewport.w, viewport.h, m.spec.preferredSide);
        return (
          <BouncingGoldenArrow
            key={`arrow-${m.spec.id}`}
            side={arrow.side}
            x={arrow.x}
            y={arrow.y}
            reduced={reduced}
            targetId={m.spec.id}
            gradId={`poe2TutGold-${idx}`}
          />
        );
      })}

      {/* Floating Compact Step Card or Skip Callout Card */}
      {isSkipCallout ? (
        <div
          className={styles.tutorialCard}
          style={{ left: cardPos.x, top: cardPos.y }}
          role="status"
          data-tutorial-skip-callout="true"
        >
          <div className={styles.tutorialCardHeader}>
            <strong className={styles.tutorialCardTitle}>{t('tutorial.skipCallout.title')}</strong>
            <span className={styles.tutorialProgressBadge}>?</span>
          </div>
          <p className={styles.tutorialCardBody}>{t('tutorial.skipCallout.body')}</p>
          <div className={styles.tutorialCardFooter}>
            <span />
            <button
              type="button"
              className={styles.tutorialFinishBtn}
              data-tutorial-callout-dismiss="true"
              onClick={() => dispatchTutorial({ type: 'DISMISS_SKIP_CALLOUT' })}
            >
              {t('tutorial.gotIt')}
            </button>
          </div>
        </div>
      ) : cue ? (
        <div
          className={styles.tutorialCard}
          style={{ left: cardPos.x, top: cardPos.y }}
          role="dialog"
          aria-live="polite"
          aria-label={t(cue.titleKey)}
          data-tutorial-step={cue.stepNumber}
          data-tutorial-step-id={cue.stepId}
          data-tutorial-substep={cue.subStep ?? ''}
        >
          <div className={styles.tutorialCardHeader}>
            <strong className={styles.tutorialCardTitle}>{t(cue.titleKey)}</strong>
            <span className={styles.tutorialProgressBadge} data-tutorial-progress="true">
              {t('tutorial.progress', { step: cue.stepNumber, total: cue.totalSteps })}
            </span>
          </div>
          <p className={styles.tutorialCardBody}>{t(cue.bodyKey, cue.bodyParams)}</p>
          {cue.jokeKey && (
            <p className={styles.tutorialCardJoke} data-tutorial-cow-joke="true">
              {t(cue.jokeKey)}
            </p>
          )}
          <div className={styles.tutorialCardFooter}>
            <button
              type="button"
              className={styles.tutorialSkipLink}
              data-tutorial-skip-step="true"
              onClick={() => dispatchTutorial({ type: 'SKIP_TUTORIAL' })}
            >
              {t('tutorial.skip')}
            </button>
            {cue.isFinalStep ? (
              <button
                type="button"
                className={styles.tutorialFinishBtn}
                data-tutorial-finish="true"
                onClick={() => dispatchTutorial({ type: 'FINISH_TUTORIAL' })}
              >
                {t('tutorial.finish')}
              </button>
            ) : cue.showNextBtn ? (
              <button
                type="button"
                className={styles.tutorialNextBtn}
                data-tutorial-next="true"
                onClick={() => dispatchTutorial({ type: 'NEXT_STEP' })}
              >
                {t('tutorial.next')}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
