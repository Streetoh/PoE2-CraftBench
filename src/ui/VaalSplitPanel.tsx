import { useT } from '../i18n/useT';
import type {
  VaalHoverOutcome,
  VaalOutcomeCardData,
  VaalOutcomeId,
  VaalSplitModel,
} from '../lib/preview/vaal-preview';
import styles from './ui.module.css';

interface VaalSplitPanelProps {
  model: VaalSplitModel;
  hoveredOutcome: VaalHoverOutcome;
  resultPulseOutcome: VaalOutcomeId | null;
  reduced: boolean;
  onHoverOutcome: (outcome: VaalHoverOutcome) => void;
}

function OutcomeGlyph({ id }: { id: VaalOutcomeId }) {
  switch (id) {
    case 'nothing':
      return (
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
          <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'implicit':
      return (
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M8 1.6L9.7 6.3L14.4 8L9.7 9.7L8 14.4L6.3 9.7L1.6 8L6.3 6.3L8 1.6Z"
            stroke="currentColor"
            strokeWidth="1.35"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'reroll':
      return (
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M3 5.5h8.2l-1.9-2M13 10.5H4.8l1.9 2"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'exceed':
      return (
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="5.8" stroke="currentColor" strokeWidth="1.35" />
          <path d="M8 5.2v5.6M5.2 8h5.6" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
        </svg>
      );
  }
}

export function VaalSplitPanel({
  model,
  hoveredOutcome,
  resultPulseOutcome,
  reduced,
  onHoverOutcome,
}: VaalSplitPanelProps) {
  const { t } = useT();

  const renderCardContent = (card: VaalOutcomeCardData) => {
    switch (card.id) {
      case 'nothing':
        return {
          title: t('vaal.split.card.nothing.title'),
          desc: t('vaal.split.card.nothing.desc'),
          metric: card.disabledByOmen
            ? t('vaal.split.removedByOmen')
            : t('vaal.split.card.nothing.badge'),
        };
      case 'implicit':
        return {
          title: t('vaal.split.card.implicit.title'),
          desc: t('vaal.split.card.implicit.desc'),
          metric: t('vaal.split.card.implicit.badge', {
            count: card.enchantEligibleCount ?? 0,
          }),
        };
      case 'reroll': {
        const atRisk = card.atRiskModCount ?? 0;
        const prot = card.protectedModCount ?? 0;
        return {
          title: t('vaal.split.card.reroll.title'),
          desc: t('vaal.split.card.reroll.desc'),
          metric:
            prot > 0
              ? t('vaal.split.card.reroll.badgeWithProt', { risk: atRisk, protected: prot })
              : t('vaal.split.card.reroll.badge', { risk: atRisk }),
        };
      }
      case 'exceed': {
        if (card.exceedMode === 'quality') {
          return {
            title: t('vaal.split.card.exceedQuality.title'),
            desc: t('vaal.split.card.exceedQuality.desc'),
            metric: t('vaal.split.card.exceedQuality.badge', {
              cur: card.currentQuality ?? 0,
              max: card.maxCorruptedQuality ?? 23,
            }),
          };
        }
        if (card.exceedMode === 'socket') {
          return {
            title: t('vaal.split.card.exceedSocket.title'),
            desc: t('vaal.split.card.exceedSocket.desc', {
              max: card.maxCorruptedSockets ?? 2,
            }),
            metric: t('vaal.split.card.exceedSocket.badge', {
              from: card.currentSockets ?? 0,
              to: card.nextSockets ?? 1,
            }),
          };
        }
        return {
          title: t('vaal.split.card.exceedSocket.title'),
          desc: t('vaal.split.card.exceedNone.desc'),
          metric: t('vaal.split.card.exceedNone.badge'),
        };
      }
    }
  };

  return (
    <section
      className={`${styles.vaalSplitPanel} ${reduced ? styles.vaalSplitReduced : ''}`}
      aria-label={t('vaal.split.headerTitle')}
      data-vaal-split-panel="true"
    >
      <header className={styles.vaalSplitHeader} data-vaal-split-header="true">
        <div className={styles.vaalSplitHeaderLeft}>
          <span className={styles.vaalSplitDot} aria-hidden="true" />
          <span className={styles.vaalSplitTitle}>{t('vaal.split.headerTitle')}</span>
        </div>
        <span className={styles.vaalSplitUnpublished} data-vaal-unpublished-badge="true">
          {t('vaal.split.unpublishedBadge')}
        </span>
      </header>

      <div className={styles.vaalSplitList}>
        {model.cards.map((card, idx) => {
          const content = renderCardContent(card);
          const isHovered = hoveredOutcome === card.id;
          const isPulsing = resultPulseOutcome === card.id;
          const isMuted = card.disabledByOmen || !card.applicable;
          const accentClass =
            card.id === 'nothing'
              ? styles.vaalCardNothing
              : card.id === 'implicit'
              ? styles.vaalCardImplicit
              : card.id === 'reroll'
              ? styles.vaalCardReroll
              : styles.vaalCardExceed;

          return (
            <div
              key={card.id}
              tabIndex={card.disabledByOmen ? -1 : 0}
              role="region"
              aria-label={content.title}
              aria-disabled={card.disabledByOmen ? 'true' : undefined}
              data-vaal-card={card.id}
              data-vaal-card-disabled={card.disabledByOmen ? 'true' : 'false'}
              data-vaal-card-applicable={card.applicable ? 'true' : 'false'}
              data-vaal-card-hovered={isHovered ? 'true' : 'false'}
              data-vaal-card-result={isPulsing ? 'true' : 'false'}
              className={`${styles.vaalOutcomeCard} ${accentClass} ${
                isMuted ? styles.vaalOutcomeCardMuted : ''
              } ${card.disabledByOmen ? styles.vaalOutcomeCardStruck : ''} ${
                isHovered ? styles.vaalOutcomeCardActive : ''
              } ${isPulsing ? styles.vaalOutcomeCardResultPulse : ''}`}
              style={!reduced ? { animationDelay: `${idx * 45}ms` } : undefined}
              onMouseEnter={() => {
                if (!card.disabledByOmen) onHoverOutcome(card.id);
              }}
              onMouseLeave={() => onHoverOutcome(null)}
              onFocus={() => {
                if (!card.disabledByOmen) onHoverOutcome(card.id);
              }}
              onBlur={() => onHoverOutcome(null)}
            >
              <div className={styles.vaalCardTopRow}>
                <span className={styles.vaalCardIconWrap}>
                  <OutcomeGlyph id={card.id} />
                </span>
                <span className={styles.vaalCardTitle}>{content.title}</span>
                <span
                  className={`${styles.vaalCardMetric} ${
                    card.disabledByOmen ? styles.vaalCardMetricOmen : ''
                  }`}
                >
                  {content.metric}
                </span>
              </div>
              <p className={styles.vaalCardDesc}>{content.desc}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
