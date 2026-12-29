// @vitest-environment happy-dom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it } from 'vitest';
import type {
  ClassData,
  CorruptedData,
  Item,
  Manifest,
  ModDef,
  Phase2Data,
} from '../lib/data/types';
import { createItemFromBase } from '../lib/engine/currency';
import { previewTool } from '../lib/preview/risk';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import { AltarWorkbench } from './AltarWorkbench';
import { CurrencyTray } from './CurrencyTray';

const DATA_DIR = path.resolve(process.cwd(), 'public/data/1.0.1.2.2');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8')) as T;
}

const manifest = loadJson<Manifest>('manifest.json');
const corruptedData = loadJson<CorruptedData>('corrupted.json');
const phase2 = loadJson<Phase2Data>('phase2.json');
const helmMeta = manifest.classes.find((c) => c.slug === 'helmet')!;
const helmBases = loadJson<{ bases: ClassData['bases']; implicitMods: ClassData['implicitMods'] }>(
  'bases/helmet.json',
);
const helmMods = loadJson<{ mods: ClassData['mods'] }>('mods/helmet.json');
const helmClass: ClassData = {
  classMeta: helmMeta,
  bases: helmBases.bases,
  implicitMods: helmBases.implicitMods,
  mods: helmMods.mods,
  statsEn: loadJson<ClassData['statsEn']>('i18n/stats.helmet.en.json'),
  statsEs: loadJson<ClassData['statsEs']>('i18n/stats.helmet.es.json'),
};

const warmongerBase =
  helmClass.bases.find((b) => b.name.en === 'Warmonger Greathelm') ?? helmClass.bases[0];

function buildSixModGreathelm(): Item {
  const prefixes = Object.values(helmClass.mods).filter((m) => m.side === 'prefix');
  const suffixes = Object.values(helmClass.mods).filter((m) => m.side === 'suffix');

  const lifeMod = prefixes.find(
    (m) => m.groups.includes('IncreasedLife') && m.stats[0]?.id === 'base_maximum_life',
  )!;
  const manaMod = prefixes.find(
    (m) => m.id !== lifeMod.id && !m.groups.includes('IncreasedLife'),
  )!;
  const thirdPrefix = prefixes.find(
    (m) =>
      m.id !== lifeMod.id &&
      m.id !== manaMod.id &&
      !m.groups.some((g) => lifeMod.groups.includes(g) || manaMod.groups.includes(g)),
  )!;
  const fireRes = suffixes.find((m) => m.groups.includes('FireResistance'))!;
  const lightRes = suffixes.find(
    (m) => m.id !== fireRes.id && !m.groups.some((g) => fireRes.groups.includes(g)),
  )!;
  const thirdSuffix = suffixes.find(
    (m) =>
      m.id !== fireRes.id &&
      m.id !== lightRes.id &&
      !m.groups.some((g) => fireRes.groups.includes(g) || lightRes.groups.includes(g)),
  )!;

  const toRoll = (uid: string, mod: ModDef) => ({
    uid,
    modId: mod.id,
    values: mod.stats.map((s) => s.min),
    fractured: false,
    favorite: false,
  });

  const item = createItemFromBase(warmongerBase, 78, manifest.patch, { prefix: 3, suffix: 3 });
  item.rarity = 'rare';
  item.name = 'Onslaught Guardian';
  item.prefixes = [
    { ...toRoll('p1', lifeMod), values: [151] },
    toRoll('p2', manaMod),
    toRoll('p3', thirdPrefix),
  ];
  item.suffixes = [
    toRoll('s1', fireRes),
    toRoll('s2', lightRes),
    toRoll('s3', thirdSuffix),
  ];
  return item;
}

const StubAltar = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
const StubDanger = ({
  message,
  probability,
}: {
  message: string;
  probability?: string;
}) => (
  <div>
    <span>{message}</span>
    {probability && <span>{probability}</span>}
  </div>
);
const StubFrame = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
const StubHeading = ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>;

describe('Essence outcome banner on ItemCard & Essence list preview in CurrencyTray', () => {
  beforeEach(() => {
    useBench.getState().setLangMode('en');
    useUI.getState().setHeldTool(null);
    useUI.getState().setDraggingTool(null);
    useUI.getState().setTrayTab('essences');
    useUI.getState().clearPracticePlan();
  });

  it('renders exact added mod + blocked conflict notice for duplicate group, and risk + added mod for non-conflicting Perfect Essence (EN & ES)', async () => {
    const item = buildSixModGreathelm();
    const perfBody = phase2.essences.find(
      (e) => e.tier === 'perfect' && e.name.en.includes('Body'),
    )!;
    const perfCold = phase2.essences.find(
      (e) => e.tier === 'perfect' && e.name.en.includes('Ice'),
    )!;
    const bodyTool = { kind: 'essence' as const, key: perfBody.key };
    const coldTool = { kind: 'essence' as const, key: perfCold.key };
    const ctx = {
      base: warmongerBase,
      mods: helmClass.mods,
      allMods: {
        ...helmClass.mods,
        ...phase2.desecratedMods,
        ...phase2.conquerorsMods,
        ...phase2.essenceSpecialMods,
      },
      implicitMods: helmClass.implicitMods,
      phase2,
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      // Case 1: Holding Perfect Essence of the Body when item already has maximum Life -> blocked conflict + added mod shown
      await act(async () => {
        useUI.getState().setHeldTool(bodyTool);
        root.render(
          <AltarWorkbench
            manifest={manifest}
            phase2={phase2}
            item={item}
            base={warmongerBase}
            classData={helmClass}
            corruptedData={corruptedData}
            ctx={ctx}
            preview={previewTool(item, bodyTool, ctx)}
            reduced={true}
            AltarStage={StubAltar}
            DangerBanner={StubDanger}
            onApplyToItem={() => {}}
          />,
        );
      });

      const outcomeBanner = container.querySelector('[data-essence-outcome-banner="true"]');
      const conflictBanner = container.querySelector('[data-essence-conflict-banner="true"]');
      expect(outcomeBanner?.textContent).toContain('Adds [Prefix]:');
      expect(outcomeBanner?.textContent?.toLowerCase()).toContain('maximum life');
      expect(conflictBanner?.textContent).toContain('Mod group conflict');

      // Case 2: Holding Perfect Essence of Ice (Cold Resistance NOT on helmet) -> 17% replacement risk + exact added mod
      await act(async () => {
        useUI.getState().setHeldTool(coldTool);
        root.render(
          <AltarWorkbench
            manifest={manifest}
            phase2={phase2}
            item={item}
            base={warmongerBase}
            classData={helmClass}
            corruptedData={corruptedData}
            ctx={ctx}
            preview={previewTool(item, coldTool, ctx)}
            reduced={true}
            AltarStage={StubAltar}
            DangerBanner={StubDanger}
            onApplyToItem={() => {}}
          />,
        );
      });

      const riskBanner = container.querySelector('[data-action-risk-banner="true"]');
      const coldOutcome = container.querySelector('[data-essence-outcome-banner="true"]');
      expect(riskBanner?.textContent).toContain('17%');
      expect(coldOutcome?.textContent).toContain('Adds [Suffix]:');
      expect(coldOutcome?.textContent?.toLowerCase()).toContain('cold resistance');

      // Switch to ES and verify translated outcome & conflict banners on Body
      await act(async () => {
        useBench.getState().setLangMode('es');
        useUI.getState().setHeldTool(bodyTool);
        root.render(
          <AltarWorkbench
            manifest={manifest}
            phase2={phase2}
            item={item}
            base={warmongerBase}
            classData={helmClass}
            corruptedData={corruptedData}
            ctx={ctx}
            preview={previewTool(item, bodyTool, ctx)}
            reduced={true}
            AltarStage={StubAltar}
            DangerBanner={StubDanger}
            onApplyToItem={() => {}}
          />,
        );
      });

      const outcomeEs = container.querySelector('[data-essence-outcome-banner="true"]');
      const conflictEs = container.querySelector('[data-essence-conflict-banner="true"]');
      expect(outcomeEs?.textContent).toContain('Añade [Prefijo]:');
      expect(conflictEs?.textContent).toContain('Conflicto de familia');
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });

  it('displays per-base Essence modifier preview lines and filters by stat text in CurrencyTray', async () => {
    const item = buildSixModGreathelm();
    const ctx = {
      base: warmongerBase,
      mods: helmClass.mods,
      allMods: {
        ...helmClass.mods,
        ...phase2.desecratedMods,
        ...phase2.conquerorsMods,
        ...phase2.essenceSpecialMods,
      },
      implicitMods: helmClass.implicitMods,
      phase2,
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        useUI.getState().setTrayTab('essences');
        root.render(
          <CurrencyTray
            manifest={manifest}
            phase2={phase2}
            item={item}
            base={warmongerBase}
            classData={helmClass}
            ctx={ctx}
            PanelFrame={StubFrame}
            Heading={StubHeading}
            onStartDrag={() => {}}
          />,
        );
      });

      const modLines = container.querySelectorAll('[data-essence-mod-line="true"]');
      expect(modLines.length).toBeGreaterThan(20);

      const conflictBadges = container.querySelectorAll('[data-essence-conflict-badge="true"]');
      expect(conflictBadges.length).toBeGreaterThan(0);

      // Search by stat "life" even though "life" is not in "Essence of the Body"
      const searchInput = container.querySelector('input[type="text"]') as HTMLInputElement;
      expect(searchInput).not.toBeNull();
      expect(searchInput.placeholder.toLowerCase()).toContain('stat');

      await act(async () => {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          'value',
        )?.set;
        setter?.call(searchInput, 'life');
        searchInput.dispatchEvent(new Event('input', { bubbles: true }));
        searchInput.dispatchEvent(new Event('change', { bubbles: true }));
      });

      const visibleRows = Array.from(container.querySelectorAll('[data-essence-key]'));
      expect(visibleRows.length).toBeGreaterThan(0);
      expect(visibleRows.some((el) => el.textContent?.includes('Body'))).toBe(true);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
