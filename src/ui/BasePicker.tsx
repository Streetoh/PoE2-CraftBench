import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/useT';
import { loadAllBaseSummaries } from '../lib/data/repository';
import type { BaseCategory, BaseItem, Manifest } from '../lib/data/types';
import { ItemSprite } from './ItemSprite';
import styles from './ui.module.css';

interface BasePickerProps {
  open: boolean;
  manifest: Manifest | null;
  onClose: () => void;
  onSelect: (base: BaseItem) => void;
}

const CATEGORIES: Array<{ id: 'all' | BaseCategory; key: 'basePicker.allSlots' | `basePicker.cat.${BaseCategory}` }> = [
  { id: 'all', key: 'basePicker.allSlots' },
  { id: 'armour', key: 'basePicker.cat.armour' },
  { id: 'offhand', key: 'basePicker.cat.offhand' },
  { id: 'jewellery', key: 'basePicker.cat.jewellery' },
  { id: 'jewels', key: 'basePicker.cat.jewels' },
  { id: 'weapons1h', key: 'basePicker.cat.weapons1h' },
  { id: 'weapons2h', key: 'basePicker.cat.weapons2h' },
];

export function BasePicker({ open, manifest, onClose, onSelect }: BasePickerProps) {
  const { t, dataLang } = useT();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | BaseCategory>('all');
  const [classSlug, setClassSlug] = useState<string>('all');
  const [bases, setBases] = useState<Array<{ base: BaseItem; implicitTextEn: string; implicitTextEs: string }>>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCategory('all');
      setClassSlug('all');
      return;
    }
    setTimeout(() => inputRef.current?.focus(), 20);
    if (bases.length === 0) {
      setLoading(true);
      loadAllBaseSummaries()
        .then(setBases)
        .finally(() => setLoading(false));
    }
  }, [open, bases.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const classMap = useMemo(() => {
    const m = new Map<string, BaseCategory>();
    for (const c of manifest?.classes ?? []) m.set(c.slug, c.category);
    return m;
  }, [manifest]);

  const filteredClasses = useMemo(() => {
    if (!manifest) return [];
    return category === 'all' ? manifest.classes : manifest.classes.filter((c) => c.category === category);
  }, [manifest, category]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return bases
      .filter((entry) => {
        if (classSlug !== 'all' && entry.base.classSlug !== classSlug) return false;
        if (category !== 'all' && classMap.get(entry.base.classSlug) !== category) return false;
        if (!q) return true;
        return (
          entry.base.name.en.toLowerCase().includes(q) ||
          entry.base.name.es.toLowerCase().includes(q) ||
          entry.implicitTextEn.toLowerCase().includes(q) ||
          entry.implicitTextEs.toLowerCase().includes(q) ||
          entry.base.itemClass.toLowerCase().includes(q)
        );
      })
      .slice(0, 120);
  }, [bases, query, category, classSlug, classMap]);

  if (!open) return null;

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={styles.basePickerModal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('basePicker.title')}
      >
        <div className={styles.modalHeader}>
          <h2>{t('basePicker.title')}</h2>
          <button type="button" className={styles.iconBtn} onClick={onClose}>
            {t('basePicker.close')} (Esc)
          </button>
        </div>

        <input
          ref={inputRef}
          type="text"
          className={styles.modalSearch}
          placeholder={t('basePicker.search')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className={styles.chipRow}>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`${styles.filterChip} ${category === c.id ? styles.filterChipActive : ''}`}
              onClick={() => {
                setCategory(c.id);
                setClassSlug('all');
              }}
            >
              {t(c.key)}
            </button>
          ))}
        </div>

        {filteredClasses.length > 1 && (
          <div className={styles.chipRow}>
            <button
              type="button"
              className={`${styles.filterChipSmall} ${classSlug === 'all' ? styles.filterChipActive : ''}`}
              onClick={() => setClassSlug('all')}
            >
              {t('basePicker.allSlots')}
            </button>
            {filteredClasses.map((cls) => (
              <button
                key={cls.slug}
                type="button"
                className={`${styles.filterChipSmall} ${classSlug === cls.slug ? styles.filterChipActive : ''}`}
                onClick={() => setClassSlug(cls.slug)}
              >
                {cls.label[dataLang]} ({cls.baseCount})
              </button>
            ))}
          </div>
        )}

        <div className={styles.baseList}>
          {loading ? (
            <div className={styles.emptyState}>{t('app.loading')}</div>
          ) : results.length === 0 ? (
            <div className={styles.emptyState}>{t('basePicker.empty')}</div>
          ) : (
            results.map(({ base, implicitTextEn, implicitTextEs }) => {
              const imp = dataLang === 'es' ? implicitTextEs : implicitTextEn;
              const stats: string[] = [];
              if (base.props.armour?.max) stats.push(`AR ${base.props.armour.max}`);
              if (base.props.evasion?.max) stats.push(`EV ${base.props.evasion.max}`);
              if (base.props.energy_shield?.max) stats.push(`ES ${base.props.energy_shield.max}`);
              if (base.props.block) stats.push(`BLK ${base.props.block}%`);
              if (base.props.physical_damage_max) {
                const aps = base.props.attack_time ? (1000 / base.props.attack_time).toFixed(2) : '';
                stats.push(`${base.props.physical_damage_min ?? 0}-${base.props.physical_damage_max}${aps ? ` · ${aps} APS` : ''}`);
              }
              return (
                <button
                  key={base.id}
                  type="button"
                  className={styles.baseRow}
                  onClick={() => {
                    onSelect(base);
                    onClose();
                  }}
                >
                  <ItemSprite
                    icon={base.icon}
                    remoteIcon={base.remoteIcon}
                    alt={base.name[dataLang]}
                    className={styles.baseRowIcon}
                  />
                  <div className={styles.baseRowMain}>
                    <div className={styles.baseRowTop}>
                      <strong>{base.name[dataLang]}</strong>
                      <span className={styles.baseRowClass}>{base.itemClass}</span>
                    </div>
                    {stats.length > 0 && <div className={styles.baseRowStats}>{stats.join(' · ')}</div>}
                    {imp && (
                      <div className={styles.baseRowImp}>
                        {t('basePicker.implicit')}: {imp}
                      </div>
                    )}
                  </div>
                  <div className={styles.baseRowReq}>
                    <span>{t('card.lvl')} {base.reqs.level || 1}</span>
                    {base.reqs.str > 0 && <span>{base.reqs.str} {t('card.str')}</span>}
                    {base.reqs.dex > 0 && <span>{base.reqs.dex} {t('card.dex')}</span>}
                    {base.reqs.int > 0 && <span>{base.reqs.int} {t('card.int')}</span>}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
