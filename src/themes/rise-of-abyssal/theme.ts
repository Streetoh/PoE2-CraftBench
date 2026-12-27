import type { ThemeDefinition } from '../contract';
import { AbyssalPanelFrame } from './PanelFrame';
import { AbyssalAltarStage } from './AltarStage';
import { AbyssalHeading } from './Heading';
import { AbyssalDragTrail } from './DragTrail';
import { AbyssalDangerBanner } from './DangerBanner';
import { AbyssalPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'rise-of-abyssal',
  category: 'leagues',
  nameKey: 'themes.rise-of-abyssal.name',
  taglineKey: 'themes.rise-of-abyssal.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#070a07',
      surface: '#0f1510',
      'surface-raised': '#182119',
      border: '#2c3d2d',
      'border-input': '#638564',
      text: '#e2ece0',
      'text-muted': '#9cb29b',
      accent: '#63e86f',
      'on-accent': '#061908',
      bone: '#cfc0a5',
      danger: '#ff6b6b',
      success: '#63e86f',
      warning: '#e8b852',
    },
    font: {
      display: "'Cinzel', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 1, md: 3, lg: 5 },
    shadow: {
      panel: 'inset 0 0 0 1px #2c3d2d, inset 0 2px 0 rgba(99,232,111,.26), 0 14px 36px rgba(0,0,0,.82)',
      'glow-accent': '0 0 20px rgba(99,232,111,.42)',
    },
    motion: {
      'fissure-pulse': '3.8s',
      ease: 'cubic-bezier(.25,.8,.25,1)',
    },
  },
  Preview: AbyssalPreview,
  components: {
    PanelFrame: AbyssalPanelFrame,
    AltarStage: AbyssalAltarStage,
    Heading: AbyssalHeading,
    DragTrail: AbyssalDragTrail,
    DangerBanner: AbyssalDangerBanner,
  },
  budget: { particles: 44, reducedParticles: 6 },
};

export default theme;
