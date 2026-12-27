import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import type { Phase2Data } from '../lib/data/types';
import {
  computeArrowAndCardLayout,
  resolveTutorialStepCue,
  type ArrowSide,
  type TutorialRect,
} from '../features/tutorial/tutorialMachine';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface TutorialOverlayProps {
  phase2: Phase2Data | null;
  reduced: boolean;
}

const CUTOUT_PAD = 6;

function BouncingGoldenArrow({
  side,
  x,
  y,
  reduced,
}: {
  side: ArrowSide;
  x: number;
  y: number;
  reduced: boolean;
}) {
  // Arrow SVG points toward the spotlighted target:
  // side === 'right' means card/arrow sit to the right of target -> arrow points LEFT (180deg)
  // side === 'left' -> arrow points RIGHT (0deg)
  // side === 'bottom' -> arrow points UP (-90deg)
  // side === 'top' -> arrow points DOWN (90deg)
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
    >
      <svg width="36" height="36" viewBox="0 0 36 36" className={styles.tutorialArrowSvg}>
        <defs>
          <linearGradient id="poe2TutGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fff0b3" />
            <stop offset="55%" stopColor="#f0c05a" />
            <stop offset="100%" stopColor="#b57d24" />
          </linearGradient>
        </defs>
        <path
          d="M5 18 H26 M19 10 L28 18 L19 26"
          fill="none"
          stroke="url(#poe2TutGold)"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function TutorialOverlay({ phase2, reduced }: TutorialOverlayProps) {
  const { t } = useT();
  const tutorial = useUI((s) => s.tutorial);
  const trayTab = useUI((s) => s.trayTab);
  const heldTool = useUI((s) => s.heldTool);
  const basePickerOpen = useUI((s) => s.basePickerOpen);
  const wellOfSoulsOpen = useUI((s) => s.wellOfSoulsOpen);
  const pendingTargetTool = useUI((s) => s.pendingTargetTool);
  const comparisonOpen = useUI((s) => s.comparisonOpen);
  const importExportOpen = useUI((s) => s.importExportOpen);
  const appearanceOpen = useUI((s) => s.appearanceOpen);
  const dispatchTutorial = useUI((s) => s.dispatchTutorial);

  const heldLeagueAction = useMemo(() => {
    if (heldTool?.kind !== 'league' || !phase2) return null;
    return phase2.leagueItems.find((li) => li.key === heldTool.key)?.action ?? null;
  }, [heldTool, phase2]);

  const cue = useMemo(
    () =>
      resolveTutorialStepCue(tutorial, {
        trayTab,
        heldTool,
        heldLeagueAction,
        basePickerOpen,
        wellOfSoulsOpen,
        targetPickerOpen: Boolean(pendingTargetTool),
        comparisonOpen,
        importExportOpen,
        appearanceOpen,
      }),
    [
      tutorial,
      trayTab,
      heldTool,
      heldLeagueAction,
      basePickerOpen,
      wellOfSoulsOpen,
      pendingTargetTool,
      comparisonOpen,
      importExportOpen,
      appearanceOpen,
    ],
  );

  const isSkipCallout = tutorial.phase === 'skipped-callout';
  const activeTargetId = isSkipCallout
    ? 'topbar-help'
    : cue && !cue.pausedForModal
    ? cue.targetId
    : null;
  const secondaryTargetId = !isSkipCallout && cue && !cue.pausedForModal ? cue.secondaryTargetId ?? null : null;

  const [rect, setRect] = useState<TutorialRect | null>(null);
  const [secondaryRect, setSecondaryRect] = useState<TutorialRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1920,
    h: typeof window !== 'undefined' ? window.innerHeight : 1080,
  }));

  // Auto-transition from "View full pool" brief highlight -> 3 Desecrated option cards after 2.4s
  useEffect(() => {
    if (
      tutorial.phase !== 'active' ||
      !wellOfSoulsOpen ||
      cue?.stepId !== 'well-of-souls' ||
      tutorial.wellPoolHighlighted
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      dispatchTutorial({ type: 'MARK_WELL_POOL_SEEN' });
    }, 2400);
    return () => window.clearTimeout(timer);
  }, [tutorial.phase, wellOfSoulsOpen, cue?.stepId, tutorial.wellPoolHighlighted, dispatchTutorial]);

  // Auto-dismiss skip callout after 7s
  useEffect(() => {
    if (!isSkipCallout) return;
    const timer = window.setTimeout(() => {
      dispatchTutorial({ type: 'DISMISS_SKIP_CALLOUT' });
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [isSkipCallout, dispatchTutorial]);

  const measure = useCallback(() => {
    if (!activeTargetId || typeof document === 'undefined') {
      setRect(null);
      setSecondaryRect(null);
      return;
    }
    setViewport({ w: window.innerWidth, h: window.innerHeight });
    const el = document.querySelector(`[data-tutorial-target="${activeTargetId}"]`) as HTMLElement | null;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setRect({ left: r.left, top: r.top, width: r.width, height: r.height });
      } else {
        setRect(null);
      }
    } else {
      setRect(null);
    }

    if (secondaryTargetId) {
      const sec = document.querySelector(`[data-tutorial-target="${secondaryTargetId}"]`) as HTMLElement | null;
      if (sec) {
        const sr = sec.getBoundingClientRect();
        if (sr.width > 0 && sr.height > 0) {
          setSecondaryRect({ left: sr.left, top: sr.top, width: sr.width, height: sr.height });
        } else {
          setSecondaryRect(null);
        }
      } else {
        setSecondaryRect(null);
      }
    } else {
      setSecondaryRect(null);
    }
  }, [activeTargetId, secondaryTargetId]);

  // Scroll newly targeted element into view once when targetId changes
  useEffect(() => {
    if (!activeTargetId || typeof document === 'undefined') return;
    const el = document.querySelector(`[data-tutorial-target="${activeTargetId}"]`) as HTMLElement | null;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    }
    const raf = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(raf);
  }, [activeTargetId, reduced, measure]);

  useLayoutEffect(() => {
    if (!activeTargetId) {
      setRect(null);
      setSecondaryRect(null);
      return;
    }
    measure();

    const el = document.querySelector(`[data-tutorial-target="${activeTargetId}"]`) as HTMLElement | null;
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (el && ro) ro.observe(el);
    if (ro && document.body) ro.observe(document.body);

    const onScrollOrResize = () => measure();
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    const poll = window.setInterval(measure, 180);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.clearInterval(poll);
    };
  }, [activeTargetId, measure]);

  if (!activeTargetId) return null;

  const cutout = rect
    ? {
        left: Math.max(0, rect.left - CUTOUT_PAD),
        top: Math.max(0, rect.top - CUTOUT_PAD),
        width: rect.width + CUTOUT_PAD * 2,
        height: rect.height + CUTOUT_PAD * 2,
      }
    : null;

  const layout = cutout
    ? computeArrowAndCardLayout(cutout, viewport.w, viewport.h, 336, isSkipCallout ? 132 : 164)
    : {
        side: 'bottom' as ArrowSide,
        arrowX: viewport.w / 2 - 18,
        arrowY: 88,
        cardX: Math.max(16, viewport.w / 2 - 168),
        cardY: 132,
      };

  const cutoutRight = cutout ? cutout.left + cutout.width : 0;
  const cutoutBottom = cutout ? cutout.top + cutout.height : 0;

  return (
    <div className={styles.tutorialLayer} data-tutorial-overlay={isSkipCallout ? 'skip-callout' : 'active'}>
      {/* 4-panel scrim leaves the spotlighted element 100% clickable & draggable */}
      {cutout && (
        <>
          <div
            className={styles.tutorialScrimPanel}
            style={{ top: 0, left: 0, width: '100vw', height: Math.max(0, cutout.top) }}
            aria-hidden="true"
          />
          <div
            className={styles.tutorialScrimPanel}
            style={{
              top: cutoutBottom,
              left: 0,
              width: '100vw',
              height: Math.max(0, viewport.h - cutoutBottom),
            }}
            aria-hidden="true"
          />
          <div
            className={styles.tutorialScrimPanel}
            style={{
              top: cutout.top,
              left: 0,
              width: Math.max(0, cutout.left),
              height: cutout.height,
            }}
            aria-hidden="true"
          />
          <div
            className={styles.tutorialScrimPanel}
            style={{
              top: cutout.top,
              left: cutoutRight,
              width: Math.max(0, viewport.w - cutoutRight),
              height: cutout.height,
            }}
            aria-hidden="true"
          />

          <div
            className={`${styles.tutorialSpotlightRing} ${reduced ? styles.tutorialSpotlightRingStatic : ''}`}
            style={{
              left: cutout.left,
              top: cutout.top,
              width: cutout.width,
              height: cutout.height,
            }}
            aria-hidden="true"
            data-tutorial-spotlight={activeTargetId}
          />
        </>
      )}

      {secondaryRect && (
        <div
          className={`${styles.tutorialSecondaryRing} ${reduced ? styles.tutorialSpotlightRingStatic : ''}`}
          style={{
            left: Math.max(0, secondaryRect.left - 4),
            top: Math.max(0, secondaryRect.top - 4),
            width: secondaryRect.width + 8,
            height: secondaryRect.height + 8,
          }}
          aria-hidden="true"
        />
      )}

      {cutout && (
        <BouncingGoldenArrow
          side={layout.side}
          x={layout.arrowX}
          y={layout.arrowY}
          reduced={reduced}
        />
      )}

      {/* Floating Compact Step Card or Skip Callout Card */}
      {isSkipCallout ? (
        <div
          className={styles.tutorialCard}
          style={{ left: layout.cardX, top: layout.cardY }}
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
          style={{ left: layout.cardX, top: layout.cardY }}
          role="dialog"
          aria-live="polite"
          aria-label={t(cue.titleKey)}
          data-tutorial-step={cue.stepNumber}
          data-tutorial-step-id={cue.stepId}
        >
          <div className={styles.tutorialCardHeader}>
            <strong className={styles.tutorialCardTitle}>{t(cue.titleKey)}</strong>
            <span className={styles.tutorialProgressBadge} data-tutorial-progress="true">
              {t('tutorial.progress', { step: cue.stepNumber, total: cue.totalSteps })}
            </span>
          </div>
          <p className={styles.tutorialCardBody}>{t(cue.bodyKey)}</p>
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
