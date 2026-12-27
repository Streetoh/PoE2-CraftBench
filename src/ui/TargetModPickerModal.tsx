import { useEffect } from 'react';
import { useT } from '../i18n/useT';
import type { BenchTool, ClassData, Item, Phase2Data } from '../lib/data/types';
import { getEligibleConquerorTargets } from '../lib/engine/leagues';
import type { CraftContext } from '../lib/engine/currency';
import { renderModLinesWithRanges } from '../lib/i18n-data/render';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface TargetModPickerModalProps {
  item: Item | null;
  ctx: CraftContext | null;
  classData: ClassData | null;
  phase2: Phase2Data | null;
  onSelectTarget: (tool: BenchTool, targetUid: string) => void;
}

export function TargetModPickerModal({
  item,
  ctx,
  classData,
  phase2,
  onSelectTarget,
}: TargetModPickerModalProps) {
  const { t, dataLang } = useT();
  const tool = useUI((s) => s.pendingTargetTool);
  const setTool = useUI((s) => s.setPendingTargetTool);

  useEffect(() => {
    if (!tool) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTool(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tool, setTool]);

  if (!tool || tool.kind !== 'league' || !item || !ctx || !phase2 || !classData) return null;
  const li = phase2.leagueItems.find((x) => x.key === tool.key);
  if (!li || li.action === 'desecrate') return null;

  const targets = getEligibleConquerorTargets(item, li, ctx);
  const statsIndex = dataLang === 'es' ? classData.statsEs : classData.statsEn;

  return (
    <div className={styles.modalBackdrop} onClick={() => setTool(null)} role="presentation">
      <div
        className={`${styles.modalBox} ${styles.targetModalBox}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('target.title')}
        data-tutorial-target="target-modal"
      >
        <div className={styles.modalHeader}>
          <h2>
            {t('target.title')} — {li.name[dataLang]}
          </h2>
          <button type="button" className={styles.iconBtn} onClick={() => setTool(null)}>
            {t('basePicker.close')}
          </button>
        </div>
        <p className={styles.ieHint}>{t('target.hint')}</p>
        <div className={styles.targetList} data-tutorial-target="target-mod-list">
          {targets.map((tg) => {
            const def = classData.mods[tg.roll.modId];
            const text = def
              ? renderModLinesWithRanges(tg.roll, def, dataLang, statsIndex).join(' / ')
              : tg.roll.modId;
            return (
              <button
                key={tg.roll.uid}
                type="button"
                className={styles.targetRowBtn}
                onClick={() => {
                  onSelectTarget(tool, tg.roll.uid);
                  setTool(null);
                }}
              >
                <span className={styles.wellSideTag}>
                  {tg.side === 'prefix' ? `P${tg.index + 1}` : `S${tg.index + 1}`}
                </span>
                <span className={styles.targetRowText}>{text}</span>
                <span className={styles.forgemarkBadge}>{tg.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
