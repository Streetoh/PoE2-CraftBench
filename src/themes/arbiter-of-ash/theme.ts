import type { ThemeDefinition } from '../contract';
import { ArbiterPanelFrame } from './PanelFrame';
import { ArbiterAltarStage } from './AltarStage';
import { ArbiterHeading } from './Heading';
import { ArbiterDragTrail } from './DragTrail';
import { ArbiterDangerBanner } from './DangerBanner';
import { ArbiterPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'arbiter-of-ash',
  category: 'base',
  nameKey: 'themes.arbiter-of-ash.name',
  taglineKey: 'themes.arbiter-of-ash.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#070708',
      surface: '#121214',
      'surface-raised': '#1c1c1f',
      border: '#34322e',
      'border-input': '#8c8370',
      text: '#ecebe6',
      'text-muted': '#a3a09a',
      accent: '#efe2b8',
      'on-accent': '#141210',
      flame: '#ff7a2e',
      frost: '#9fd8ff',
      danger: '#ff5a4a',
      success: '#9fd8ff',
      warning: '#ffae4a',
    },
    font: {
      display: "'Cormorant Garamond', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 0, md: 0, lg: 2 },
    shadow: {
      panel: 'inset 0 0 0 1px #34322e, inset 1px 0 0 rgba(239,226,184,.25), 0 14px 36px rgba(0,0,0,.75)',
      'glow-flame': '0 0 22px rgba(255,122,46,.5)',
      'glow-frost': '0 0 22px rgba(159,216,255,.45)',
    },
    motion: {
      'ash-drift': '18s',
      'seed-ring': '8s',
      ease: 'cubic-bezier(.2,.7,.1,1)',
    },
  },
  Preview: ArbiterPreview,
  components: {
    PanelFrame: ArbiterPanelFrame,
    AltarStage: ArbiterAltarStage,
    Heading: ArbiterHeading,
    DragTrail: ArbiterDragTrail,
    DangerBanner: ArbiterDangerBanner,
  },
  budget: { particles: 50, reducedParticles: 8 },
};

export default theme;
