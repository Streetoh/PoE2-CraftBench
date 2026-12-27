import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/useT';
import type { BaseItem, ClassData, Item } from '../lib/data/types';
import { computeModPool } from '../lib/engine/pool';
import { renderModRangeText } from '../lib/i18n-data/render';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import styles from './ui.module.css';

interface ModPickerModalProps {
  item: Item | null;
  base: BaseItem | null;
  classData: ClassData | null;
}

export function ModPickerModal({ item, base, classData }: ModPickerModalProps) {
  const { t, dataLang } = useT();
  const target = useUI((s) => s.architectSlot);
  const setArchitectSlot = useUI((s) => s.setArchitectSlot);
  const inject = useBench((s) => s.architectInjectMod);
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!target) return;
    setQuery('');
    setTimeout(() => inputRef.current?.focus(), 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setArchitectSlot(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target, setArchitectSlot]);

  const candidates = useMemo(() => {
    if (!target || !item || !base || !classData) return [];
    const pool = computeModPool(item, base, classData.mods, {
      side: target.side,
      capMode: 'rare',
    });
    const q = query.trim().toLowerCase();
    return pool.candidates
      .filter((c) => {
        if (!q) return true;
        return (
          renderModRangeText(c.mod, dataLang).toLowerCase().includes(q) ||
          c.mod.family.toLowerCase().includes(q) ||
          c.mod.name[dataLang].toLowerCase().includes(q) ||
          c.mod.modTags.some((tag) => tag.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.mod.family.localeCompare(b.mod.family) || a.tier - b.tier);
  }, [target, item, base, classData, query, dataLang]);

  if (!target || !item || !base || !classData) return null;

  const sideLabel = target.side === 'prefix' ? t('pool.prefixes') : t('pool.suffixes');
  const slotLabel = `${target.side === 'prefix' ? 'P' : 'S'}${target.index + 1}`;

  return (
    <div className={styles.modalBackdrop} onClick={() => setArchitectSlot(null)} role="presentation">
      <div
        className={styles.modPickerModal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('card.architect.pickTitle', { side: sideLabel, slot: slotLabel })}
      >
        <div className={styles.modalHeader}>
          <h2>{t('card.architect.pickTitle', { side: sideLabel, slot: slotLabel })}</h2>
          <button type="button" className={styles.iconBtn} onClick={() => setArchitectSlot(null)}>
            {t('card.architect.cancel')} (Esc)
          </button>
        </div>

        <input
          ref={inputRef}
          type="text"
          className={styles.modalSearch}
          placeholder={t('card.architect.search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className={styles.modPickerList}>
          {candidates.length === 0 ? (
            <div className={styles.emptyState}>{t('card.architect.noEligible')}</div>
          ) : (
            candidates.map((c) => (
              <button
                key={c.mod.id}
                type="button"
                className={styles.modPickerRow}
                onClick={() => {
                  inject(target.side, c.mod, c.tier);
                  setArchitectSlot(null);
                }}
              >
                <span className={styles.modTier}>{t('card.mod.tier', { tier: c.tier })}</span>
                <span className={styles.modIlvl}>{t('card.mod.ilvl', { ilvl: c.mod.reqLevel })}</span>
                <span className={styles.modPickerText}>{renderModRangeText(c.mod, dataLang)}</span>
                <span className={styles.modPickerAction}>{t('card.architect.inject')}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
