import type { ThemeDefinition } from '../contract';
import { HuntPanelFrame } from './PanelFrame';
import { HuntAltarStage } from './AltarStage';
import { HuntHeading } from './Heading';
import { HuntDragTrail } from './DragTrail';
import { HuntDangerBanner } from './DangerBanner';
import { HuntPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'dawn-of-the-hunt',
  category: 'leagues',
  nameKey: 'themes.dawn-of-the-hunt.name',
  taglineKey: 'themes.dawn-of-the-hunt.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#090d16',
      surface: '#111827',
      'surface-raised': '#1b2538',
      border: '#314261',
      'border-input': '#6d88b5',
      text: '#e5edf7',
      'text-muted': '#9fb1cc',
      accent: '#f0b94d',
      'on-accent': '#171004',
      'wisp-blue': '#5cc2ff',
      'wisp-violet': '#c67eff',
      danger: '#ff6e6e',
      success: '#5cc2ff',
      warning: '#f0b94d',
    },
    font: {
      display: "'Marcellus', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 2, md: 4, lg: 6 },
    shadow: {
      panel: 'inset 0 0 0 1px #314261, inset 0 2px 0 rgba(240,185,77,.24), 0 14px 36px rgba(0,0,0,.82)',
      'glow-accent': '0 0 20px rgba(240,185,77,.38)',
    },
    motion: {
      'wisp-orbit': '6s',
      ease: 'cubic-bezier(.25,.8,.25,1)',
    },
  },
  Preview: HuntPreview,
  components: {
    PanelFrame: HuntPanelFrame,
    AltarStage: HuntAltarStage,
    Heading: HuntHeading,
    DragTrail: HuntDragTrail,
    DangerBanner: HuntDangerBanner,
  },
  budget: { particles: 44, reducedParticles: 6 },
};

export default theme;
