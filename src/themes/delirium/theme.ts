import type { ThemeDefinition } from '../contract';
import { DeliriumPanelFrame } from './PanelFrame';
import { DeliriumAltarStage } from './AltarStage';
import { DeliriumHeading } from './Heading';
import { DeliriumDragTrail } from './DragTrail';
import { DeliriumDangerBanner } from './DangerBanner';
import { DeliriumPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'delirium',
  category: 'factions',
  nameKey: 'themes.delirium.name',
  taglineKey: 'themes.delirium.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0c0d10',
      surface: '#16181e',
      'surface-raised': '#21242d',
      border: '#3d4252',
      'border-input': '#868ea3',
      text: '#e7eaf2',
      'text-muted': '#a4abb9',
      accent: '#c2a8f0',
      'on-accent': '#120e1a',
      silver: '#cfd6e6',
      danger: '#ff5e6c',
      success: '#8ed6e8',
      warning: '#e6b96a',
    },
    font: {
      display: "'Cormorant Garamond', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 0, md: 2, lg: 3 },
    shadow: {
      panel: 'inset 0 0 0 1px #3d4252, inset 0 1px 0 rgba(207,214,230,.32), 0 14px 36px rgba(0,0,0,.78)',
      'glow-accent': '0 0 18px rgba(194,168,240,.35)',
    },
    motion: {
      'mist-drift': '20s',
      ease: 'cubic-bezier(.2,.8,.2,1)',
    },
  },
  Preview: DeliriumPreview,
  components: {
    PanelFrame: DeliriumPanelFrame,
    AltarStage: DeliriumAltarStage,
    Heading: DeliriumHeading,
    DragTrail: DeliriumDragTrail,
    DangerBanner: DeliriumDangerBanner,
  },
  budget: { particles: 44, reducedParticles: 6 },
};

export default theme;
