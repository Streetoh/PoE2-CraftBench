// @vitest-environment happy-dom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { translate } from '../i18n/translate';
import type {
  ClassData,
  CorruptedData,
  Item,
  Manifest,
  Phase2Data,
} from '../lib/data/types';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import { AltarWorkbench } from './AltarWorkbench';
import { CraftAdvisorModal } from './CraftAdvisorModal';
import { CraftChecklistWidget } from './CraftChecklistWidget';
import { ModPoolInspector } from './ModPoolInspector';
import { MonteCarloSimulator } from './MonteCarloSimulator';

const DATA_DIR = path.resolve(process.cwd(), 'public/data/1.0.1.2.2');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8')) as T;
}

const manifest = loadJson<Manifest>('manifest.json');
const corruptedData = loadJson<CorruptedData>('corrupted.json');
const phase2 = loadJson<Phase2Data>('phase2.json');
const bodyMeta = manifest.classes.find((c) => c.slug === 'body-armour')!;
const bodyBases = loadJson<{ bases: ClassData['bases']; implicitMods: ClassData['implicitMods'] }>(
  'bases/body-armour.json',
);
const bodyMods = loadJson<{ mods: ClassData['mods'] }>('mods/body-armour.json');
const bodyClass: ClassData = {
  classMeta: bodyMeta,
  bases: bodyBases.bases,
  implicitMods: bodyBases.implicitMods,
  mods: bodyMods.mods,
  statsEn: loadJson<ClassData['statsEn']>('i18n/stats.body-armour.en.json'),
  statsEs: loadJson<ClassData['statsEs']>('i18n/stats.body-armour.es.json'),
};
const sampleBase = bodyClass.bases[0];
const sampleItem: Item = {
  uid: 'test-beta-item',
  name: 'Dread Cloak',
  baseId: sampleBase.id,
  baseName: sampleBase.name,
  classSlug: sampleBase.classSlug,
  ilvl: 82,
  rarity: 'rare',
  corrupted: false,
  mirrored: false,
  quality: 0,
  sockets: 0,
  socketedAugments: [],
  affixLimits: { prefix: 3, suffix: 3 },
  implicits: [],
  corruptedImplicits: [],
  prefixes: [],
  suffixes: [],
  patch: manifest.patch,
};

const StubFrame = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
const StubHeading = ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>;
const StubAltar = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
const StubDanger = ({ message }: { message: string }) => <div>{message}</div>;

describe('Craft Advisor BETA badges, Feedback link & non-official GGG transparency notes (EN + ES)', () => {
  beforeEach(() => {
    useBench.getState().setLangMode('en');
    useBench.getState().setWeightMode('estimated');
    useUI.getState().setCraftAdvisorOpen(false);
    useUI.getState().setFeedbackOpen(false);
    useUI.getState().clearPracticePlan();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          updatedAt: new Date().toISOString(),
          source: 'poe.ninja',
          sourceUrl: 'https://poe.ninja/poe2/economy',
          defaultLeague: 'Conquerors of Wraeclast',
          leagues: {
            'Conquerors of Wraeclast': {
              divineToExalt: 360,
              items: { 'orb:exalted': { exalt: 1, divine: 0.0028 } },
            },
          },
        }),
      })),
    );
  });

  it('renders BETA badges in Craft Advisor trigger, modal, and checklist, and opens FeedbackModal with item context', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    // 1. Trigger button under ItemCard carries BETA badge
    await act(async () => {
      root.render(
        <AltarWorkbench
          manifest={manifest}
          phase2={phase2}
          item={sampleItem}
          base={sampleBase}
          classData={bodyClass}
          corruptedData={corruptedData}
          ctx={null}
          preview={null}
          reduced={true}
          AltarStage={StubAltar}
          DangerBanner={StubDanger}
          onApplyToItem={() => {}}
        />,
      );
    });
    expect(container.querySelector('[data-advisor-beta-badge="trigger"]')?.textContent).toBe('BETA');

    // 2. Craft Checklist header carries BETA badge
    useUI.getState().startPracticePlan({
      routeId: 'recommended',
      routeTitleKey: 'advisor.route.recommended.title',
      targetName: 'Dread Cloak',
      optimalIlvl: 82,
      targetItem: sampleItem,
      originalRoute: {
        id: 'recommended',
        titleKey: 'advisor.route.recommended.title',
        badgeKey: 'advisor.route.recommended.badge',
        summaryKey: 'advisor.route.recommended.summary',
        practiceItem: sampleItem,
        steps: [
          {
            id: 's1',
            stepNumber: 1,
            stepKind: 'base',
            titleKey: 'advisor.step.baseClean.title',
            whyKey: 'advisor.step.baseClean.why',
            tools: [],
            highlightTargets: [],
          },
        ],
      },
      practiceItemTemplate: sampleItem,
      steps: [
        {
          id: 's1',
          stepNumber: 1,
          stepKind: 'base',
          titleKey: 'advisor.step.baseClean.title',
          whyKey: 'advisor.step.baseClean.why',
          tools: [],
          highlightTargets: [],
        },
      ],
    });
    await act(async () => {
      root.render(
        <CraftChecklistWidget
          manifest={manifest}
          phase2={phase2}
          item={sampleItem}
          base={sampleBase}
          classData={bodyClass}
          corruptedData={corruptedData}
        />,
      );
    });
    expect(container.querySelector('[data-advisor-beta-badge="checklist"]')?.textContent).toBe('BETA');

    // 3. CraftAdvisorModal shows BETA badge, transparency note, and Feedback shortcut opens FeedbackModal
    useUI.getState().setCraftAdvisorOpen(true, 'target');
    await act(async () => {
      root.render(
        <CraftAdvisorModal
          manifest={manifest}
          item={sampleItem}
          base={sampleBase}
          classData={bodyClass}
          corruptedData={corruptedData}
          phase2={phase2}
          onPracticeRoute={() => {}}
          onPickupAction={() => {}}
          onLoadFreshBase={() => {}}
        />,
      );
    });
    expect(container.querySelector('[data-advisor-beta-badge="modal"]')?.textContent).toBe('BETA');
    expect(container.querySelector('[data-advisor-transparency-note="true"]')?.textContent).toMatch(
      /NOT official GGG/i,
    );

    const fbBtn = container.querySelector('[data-advisor-feedback-link="true"]') as HTMLButtonElement;
    expect(fbBtn).not.toBeNull();
    await act(async () => {
      fbBtn.click();
    });
    expect(useUI.getState().craftAdvisorOpen).toBe(false);
    expect(useUI.getState().feedbackOpen).toBe(true);
    expect(useUI.getState().feedbackPrefill?.category).toBe('suggestion');
    expect(useUI.getState().feedbackPrefill?.itemText).toContain(sampleBase.name.en);

    await act(async () => root.unmount());
    container.remove();
  });

  it('displays non-official GGG community-weights transparency in ModPoolInspector, Monte Carlo, Craft Advisor & both tutorials in EN and ES', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    for (const lang of ['en', 'es'] as const) {
      useBench.getState().setLangMode(lang);

      // ModPoolInspector (i) popover + Estimated (community) label
      await act(async () => {
        root.render(
          <ModPoolInspector
            manifest={manifest}
            item={sampleItem}
            base={sampleBase}
            classData={bodyClass}
            corruptedData={corruptedData}
            preview={null}
            PanelFrame={StubFrame}
            Heading={StubHeading}
          />,
        );
      });
      const infoBtn = container.querySelector('[data-odds-info-btn="true"]') as HTMLButtonElement;
      expect(infoBtn).not.toBeNull();
      await act(async () => {
        infoBtn.click();
      });
      const popoverText = container.querySelector('[data-odds-info-popover="true"]')?.textContent ?? '';
      expect(popoverText).toContain('GGG');
      expect(popoverText).toContain('RePoE');
      const estBtnText = container.querySelector('[data-weight-mode-btn="estimated"]')?.textContent ?? '';
      expect(estBtnText).toMatch(lang === 'es' ? /Estimados \(comunidad\)/i : /Estimated \(community\)/i);

      // Monte Carlo transparency note
      await act(async () => {
        root.render(
          <MonteCarloSimulator
            manifest={manifest}
            item={sampleItem}
            base={sampleBase}
            classData={bodyClass}
            corruptedData={corruptedData}
          />,
        );
      });
      const toggle = container.querySelector('button') as HTMLButtonElement;
      await act(async () => {
        toggle.click();
      });
      const mcNote = container.querySelector('[data-mc-transparency-note="true"]')?.textContent ?? '';
      expect(mcNote).toContain('GGG');

      // Both tutorials explicitly mention Beta + non-official GGG community weights
      const mainStep8 = translate(lang, 'tutorial.step8.body');
      const mainAdvisor = translate(lang, 'tutorial.stepAdvisorA.body');
      const miniStep1 = translate(lang, 'advisorTutorial.step1.body');
      const advisorDisclaimer = translate(lang, 'advisor.disclaimer');

      expect(mainStep8).toContain('GGG');
      expect(mainAdvisor).toMatch(/beta/i);
      expect(miniStep1).toMatch(/beta/i);
      expect(miniStep1).toMatch(/feedback/i);
      expect(miniStep1).toMatch(lang === 'es' ? /estimadas|no oficiales/i : /community-estimated|non-official/i);
      expect(advisorDisclaimer).toContain('GGG');
    }

    await act(async () => root.unmount());
    container.remove();
  });
});
