import { useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../i18n/useT';
import {
  filterBaseEntries,
  resolveFilterCategory,
  type ArmourDefenceFilter,
  type BaseFilterCategory,
  type BaseSummaryEntry,
} from '../lib/data/base-filter';
import { buildBaseStatBadges } from '../lib/data/base-stats';
import { loadAllBaseSummaries } from '../lib/data/repository';
import type { BaseItem, Manifest } from '../lib/data/types';
import { useBench } from '../store/useBench';
import { ItemSprite } from './ItemSprite';
import styles from './ui.module.css';

interface BasePickerProps {
  open: boolean;
  manifest: Manifest | null;
  onClose: () => void;
  onSelect: (base: BaseItem) => void;
}

const CATEGORIES: Array<{
  id: BaseFilterCategory;
  key:
    | 'basePicker.allSlots'
    | 'basePicker.cat.armour'
    | 'basePicker.cat.weapons1h'
    | 'basePicker.cat.weapons2h'
    | 'basePicker.cat.rangedCaster'
    | 'basePicker.cat.offhand'
    | 'basePicker.cat.jewellery'
    | 'basePicker.cat.jewels';
}> = [
  { id: 'all', key: 'basePicker.allSlots' },
  { id: 'armour', key: 'basePicker.cat.armour' },
  { id: 'weapons1h', key: 'basePicker.cat.weapons1h' },
  { id: 'weapons2h', key: 'basePicker.cat.weapons2h' },
  { id: 'rangedCaster', key: 'basePicker.cat.rangedCaster' },
  { id: 'offhand', key: 'basePicker.cat.offhand' },
  { id: 'jewellery', key: 'basePicker.cat.jewellery' },
  { id: 'jewels', key: 'basePicker.cat.jewels' },
];

const DEFENCE_CHIPS: Array<{
  id: ArmourDefenceFilter;
  key:
    | 'basePicker.def.all'
    | 'basePicker.def.armour'
    | 'basePicker.def.evasion'
    | 'basePicker.def.es'
    | 'basePicker.def.hybrid'
    | 'basePicker.def.runeforged';
}> = [
  { id: 'all', key: 'basePicker.def.all' },
  { id: 'armour', key: 'basePicker.def.armour' },
  { id: 'evasion', key: 'basePicker.def.evasion' },
  { id: 'es', key: 'basePicker.def.es' },
  { id: 'hybrid', key: 'basePicker.def.hybrid' },
  { id: 'runeforged', key: 'basePicker.def.runeforged' },
];

export function BasePicker({ open, manifest, onClose, onSelect }: BasePickerProps) {
  const { t, dataLang } = useT();
  const currentIlvl = useBench((s) => s.item?.ilvl ?? null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<BaseFilterCategory>('all');
  const [classSlug, setClassSlug] = useState<string>('all');
  const [defence, setDefence] = useState<ArmourDefenceFilter>('all');
  const [filterByIlvl, setFilterByIlvl] = useState(false);
  const [bases, setBases] = useState<BaseSummaryEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCategory('all');
      setClassSlug('all');
      setDefence('all');
      setFilterByIlvl(false);
      return;
    }
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);
    if (bases.length === 0) {
      setLoading(true);
      loadAllBaseSummaries()
        .then(setBases)
        .finally(() => setLoading(false));
    }
    return () => window.clearTimeout(focusTimer);
  }, [open, bases.length]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const classCategoryMap = useMemo(() => {
    const m = new Map<string, BaseFilterCategory>();
    for (const c of manifest?.classes ?? []) m.set(c.slug, resolveFilterCategory(c));
    return m;
  }, [manifest]);

  const classLabels = useMemo(() => {
    const m = new Map<string, { en: string; es: string }>();
    for (const c of manifest?.classes ?? []) m.set(c.slug, c.label);
    return m;
  }, [manifest]);

  const filteredClasses = useMemo(() => {
    if (!manifest) return [];
    return category === 'all'
      ? manifest.classes
      : manifest.classes.filter((c) => resolveFilterCategory(c) === category);
  }, [manifest, category]);

  const showDefenceFilters = category === 'armour' || category === 'offhand';

  const allMatches = useMemo(
    () =>
      filterBaseEntries(
        bases,
        {
          query,
          category,
          classSlug,
          defence: showDefenceFilters ? defence : 'all',
          maxIlvl: filterByIlvl && currentIlvl !== null ? currentIlvl : null,
          lang: dataLang,
          classLabels,
        },
        classCategoryMap,
      ),
    [
      bases,
      query,
      category,
      classSlug,
      defence,
      showDefenceFilters,
      filterByIlvl,
      currentIlvl,
      dataLang,
      classLabels,
      classCategoryMap,
    ],
  );

  const visibleResults = useMemo(() => allMatches.slice(0, 150), [allMatches]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    category !== 'all' ||
    classSlug !== 'all' ||
    defence !== 'all' ||
    filterByIlvl;

  const clearAllFilters = () => {
    setQuery('');
    setCategory('all');
    setClassSlug('all');
    setDefence('all');
    setFilterByIlvl(false);
    inputRef.current?.focus();
  };

  if (!open) return null;

  return (
    <div className={styles.modalBackdrop} onClick={onClose} role="presentation">
      <div
        className={styles.basePickerModal}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t('basePicker.title')}
        data-base-picker-modal="true"
        data-tutorial-target="base-picker-modal"
      >
        <div className={styles.modalHeader}>
          <div className={styles.basePickerHeaderTitle}>
            <h2>{t('basePicker.title')}</h2>
            <span className={styles.basePickerCounter} data-base-picker-counter="true">
              {t('basePicker.count', { shown: allMatches.length, total: bases.length })}
            </span>
          </div>
          <button type="button" className={styles.iconBtn} onClick={onClose}>
            {t('basePicker.close')} (Esc)
          </button>
        </div>

        <div className={styles.baseFiltersRegion} data-tutorial-target="base-picker-filters">
          <div className={styles.baseSearchWrap}>
            <input
              ref={inputRef}
              type="text"
              className={styles.modalSearch}
              data-base-picker-search="true"
              placeholder={t('basePicker.search')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query.length > 0 && (
              <button
                type="button"
                className={styles.searchClearBtn}
                data-base-picker-clear-search="true"
                aria-label={t('basePicker.clearSearch')}
                title={t('basePicker.clearSearch')}
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
              >
                ×
              </button>
            )}
          </div>

          <div className={styles.baseFilterBar}>
            <div className={styles.chipRow} role="group" aria-label={t('basePicker.title')}>
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  data-base-cat={c.id}
                  className={`${styles.filterChip} ${category === c.id ? styles.filterChipActive : ''}`}
                  onClick={() => {
                    setCategory(c.id);
                    setClassSlug('all');
                    if (c.id !== 'armour' && c.id !== 'offhand') setDefence('all');
                  }}
                >
                  {t(c.key)}
                </button>
              ))}
            </div>

            {currentIlvl !== null && (
              <label className={styles.baseIlvlToggle}>
                <input
                  type="checkbox"
                  checked={filterByIlvl}
                  data-base-ilvl-toggle="true"
                  onChange={(e) => setFilterByIlvl(e.target.checked)}
                />
                <span>{t('basePicker.ilvlFilter', { ilvl: currentIlvl })}</span>
              </label>
            )}
          </div>

          {showDefenceFilters && (
            <div className={styles.defenceChipRow} data-base-defence-row="true">
              <span className={styles.microLabel}>{t('basePicker.def.label')}:</span>
              {DEFENCE_CHIPS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  data-base-def={d.id}
                  className={`${styles.filterChipSmall} ${styles.defFilterChip} ${
                    defence === d.id ? styles.filterChipActive : ''
                  }`}
                  onClick={() => setDefence(d.id)}
                >
                  {t(d.key)}
                </button>
              ))}
            </div>
          )}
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
                data-base-class={cls.slug}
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
          ) : visibleResults.length === 0 ? (
            <div className={styles.baseEmptyState} data-base-picker-empty="true">
              <p>{t('basePicker.empty')}</p>
              {hasActiveFilters && (
                <button
                  type="button"
                  className={styles.primaryBtn}
                  data-base-picker-clear-filters="true"
                  onClick={clearAllFilters}
                >
                  {t('basePicker.clearFilters')}
                </button>
              )}
            </div>
          ) : (
            visibleResults.map(({ base, implicitTextEn, implicitTextEs }) => {
              const imp = dataLang === 'es' ? implicitTextEs : implicitTextEn;
              const statBadges = buildBaseStatBadges(base);
              const classLabel = classLabels.get(base.classSlug)?.[dataLang] ?? base.itemClass;
              return (
                <button
                  key={base.id}
                  type="button"
                  className={styles.baseRow}
                  data-base-row={base.id}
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
                      <span className={styles.baseRowClass}>{classLabel}</span>
                    </div>
                    {statBadges.length > 0 && (
                      <div className={styles.baseRowStats} data-base-stats-row="true">
                        {statBadges.map((b) => (
                          <span
                            key={b.kind}
                            className={styles.baseStatBadge}
                            data-base-stat={b.kind}
                          >
                            <span className={styles.baseStatLabel}>{t(b.labelKey)}</span>{' '}
                            <strong>{b.value}</strong>
                          </span>
                        ))}
                      </div>
                    )}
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
