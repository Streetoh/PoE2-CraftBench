import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useT } from '../i18n/useT';
import { resolveAdvisorTutorialCue } from '../features/tutorial/advisorTutorialMachine';
import {
  computeArrowPlacement,
  computeCardPlacementForTargets,
  type ArrowSide,
  type TutorialRect,
  type TutorialTargetSpec,
} from '../features/tutorial/tutorialMachine';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface AdvisorTutorialOverlayProps {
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
      data-advisor-tutorial-arrow={side}
      data-advisor-tutorial-arrow-target={targetId}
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

export function AdvisorTutorialOverlay({ reduced }: AdvisorTutorialOverlayProps) {
  const { t } = useT();
  const craftAdvisorOpen = useUI((s) => s.craftAdvisorOpen);
  const mainTutorialPhase = useUI((s) => s.tutorial.phase);
  const advisorTutorial = useUI((s) => s.advisorTutorial);
  const dispatchAdvisorTutorial = useUI((s) => s.dispatchAdvisorTutorial);

  const isSkipCallout = advisorTutorial.phase === 'skipped-callout';
  const cue = useMemo(() => resolveAdvisorTutorialCue(advisorTutorial), [advisorTutorial]);

  // Strict mutual exclusion & clean teardown when modal closes
  const canRender = craftAdvisorOpen && mainTutorialPhase === 'idle' && advisorTutorial.phase !== 'idle';

  const activeSpecs: TutorialTargetSpec[] = useMemo(() => {
    if (!canRender) return [];
    if (isSkipCallout) {
      return [
        { id: 'advisor-modal', arrow: false, ring: false, pad: 4 },
        { id: 'advisor-help-btn', arrow: true, ring: true, pad: 6, preferredSide: 'bottom' },
      ];
    }
    return cue ? cue.targets : [];
  }, [canRender, isSkipCallout, cue]);

  const specsSignature = activeSpecs.map((s) => s.id).join('|');
  const [measured, setMeasured] = useState<MeasuredTarget[]>([]);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1920,
    h: typeof window !== 'undefined' ? window.innerHeight : 1080,
  }));

  useEffect(() => {
    if (!isSkipCallout || !canRender) return;
    const timer = window.setTimeout(() => {
      dispatchAdvisorTutorial({ type: 'DISMISS_SKIP_CALLOUT' });
    }, 7000);
    return () => window.clearTimeout(timer);
  }, [isSkipCallout, canRender, dispatchAdvisorTutorial]);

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

  if (!canRender || activeSpecs.length === 0) return null;

  const arrowedTargets = measured.filter((m) => m.spec.arrow);
  const cardW = 348;
  const cardH = isSkipCallout ? 140 : 196;

  // Prefer placing the floating card outside the modal (right or left gutter) so CraftAdvisorModal stays 100% legible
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
      data-advisor-tutorial-overlay={isSkipCallout ? 'skip-callout' : 'active'}
      data-advisor-tutorial-targets-count={measured.length}
    >
      {measured.length > 0 && (
        <svg
          className={styles.tutorialScrimSvg}
          width={viewport.w}
          height={viewport.h}
          viewBox={`0 0 ${viewport.w} ${viewport.h}`}
          aria-hidden="true"
        >
          <defs>
            <mask id="poe2AdvisorTutorialMask">
              <rect x="0" y="0" width={viewport.w} height={viewport.h} fill="white" />
              {measured.map((m) => (
                <rect
                  key={m.spec.id}
                  x={m.cutout.left}
                  y={m.cutout.top}
                  width={m.cutout.width}
                  height={m.cutout.height}
                  rx="6"
                  ry="6"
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
            fill="rgba(4, 3, 6, 0.56)"
            mask="url(#poe2AdvisorTutorialMask)"
          />
        </svg>
      )}

      {measured.map((m) => {
        if (m.spec.ring === false) return null;
        return (
          <div
            key={`adv-ring-${m.spec.id}`}
            className={`${styles.tutorialSpotlightRing} ${reduced ? styles.tutorialSpotlightRingStatic : ''}`}
            style={{
              left: m.cutout.left,
              top: m.cutout.top,
              width: m.cutout.width,
              height: m.cutout.height,
            }}
            aria-hidden="true"
            data-advisor-tutorial-spotlight={m.spec.id}
          />
        );
      })}

      {arrowedTargets.map((m, idx) => {
        const arrow = computeArrowPlacement(m.cutout, viewport.w, viewport.h, m.spec.preferredSide);
        return (
          <BouncingGoldenArrow
            key={`adv-arrow-${m.spec.id}`}
            side={arrow.side}
            x={arrow.x}
            y={arrow.y}
            reduced={reduced}
            targetId={m.spec.id}
            gradId={`poe2AdvTutGold-${idx}`}
          />
        );
      })}

      {isSkipCallout ? (
        <div
          className={styles.tutorialCard}
          style={{ left: cardPos.x, top: cardPos.y }}
          role="status"
          data-advisor-tutorial-skip-callout="true"
        >
          <div className={styles.tutorialCardHeader}>
            <strong className={styles.tutorialCardTitle}>{t('advisorTutorial.skipCallout.title')}</strong>
            <span className={styles.tutorialProgressBadge}>?</span>
          </div>
          <p className={styles.tutorialCardBody}>{t('advisorTutorial.skipCallout.body')}</p>
          <div className={styles.tutorialCardFooter}>
            <span />
            <button
              type="button"
              className={styles.tutorialFinishBtn}
              data-advisor-tutorial-callout-dismiss="true"
              onClick={() => dispatchAdvisorTutorial({ type: 'DISMISS_SKIP_CALLOUT' })}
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
          data-advisor-tutorial-step={cue.stepNumber}
          data-advisor-tutorial-step-id={cue.stepId}
        >
          <div className={styles.tutorialCardHeader}>
            <strong className={styles.tutorialCardTitle}>{t(cue.titleKey)}</strong>
            <span className={styles.tutorialProgressBadge} data-advisor-tutorial-progress="true">
              {t('tutorial.progress', { step: cue.stepNumber, total: cue.totalSteps })}
            </span>
          </div>
          <p className={styles.tutorialCardBody}>{t(cue.bodyKey)}</p>
          <div className={styles.tutorialCardFooter}>
            <button
              type="button"
              className={styles.tutorialSkipLink}
              data-advisor-tutorial-skip="true"
              onClick={() => dispatchAdvisorTutorial({ type: 'SKIP' })}
            >
              {t('tutorial.skip')}
            </button>
            {cue.isFinalStep ? (
              <button
                type="button"
                className={styles.tutorialFinishBtn}
                data-advisor-tutorial-finish="true"
                onClick={() => dispatchAdvisorTutorial({ type: 'FINISH' })}
              >
                {t('advisorTutorial.finish')}
              </button>
            ) : (
              <button
                type="button"
                className={styles.tutorialNextBtn}
                data-advisor-tutorial-next="true"
                onClick={() => dispatchAdvisorTutorial({ type: 'NEXT_STEP' })}
              >
                {t('tutorial.next')}
              </button>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
