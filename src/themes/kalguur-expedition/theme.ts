import type { ThemeDefinition } from '../contract';
import { KalguurPanelFrame } from './PanelFrame';
import { KalguurAltarStage } from './AltarStage';
import { KalguurHeading } from './Heading';
import { KalguurDragTrail } from './DragTrail';
import { KalguurDangerBanner } from './DangerBanner';
import { KalguurPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'kalguur-expedition',
  category: 'factions',
  nameKey: 'themes.kalguur-expedition.name',
  taglineKey: 'themes.kalguur-expedition.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#081018',
      surface: '#101c28',
      'surface-raised': '#19293a',
      border: '#2c465c',
      'border-input': '#6f96ad',
      text: '#e4edf5',
      'text-muted': '#9ab3c7',
      accent: '#57d4be',
      'on-accent': '#06181c',
      bronze: '#d4a662',
      ice: '#87d8ff',
      danger: '#ff6b5e',
      success: '#57d4be',
      warning: '#ebb658',
    },
    font: {
      display: "'Cinzel', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 1, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #2c465c, inset 0 2px 0 rgba(212,166,98,.26), 0 12px 32px rgba(0,0,0,.74)',
      'glow-accent': '0 0 18px rgba(87,212,190,.36)',
    },
    motion: {
      'star-twinkle': '14s',
      ease: 'cubic-bezier(.25,.8,.25,1)',
    },
  },
  Preview: KalguurPreview,
  components: {
    PanelFrame: KalguurPanelFrame,
    AltarStage: KalguurAltarStage,
    Heading: KalguurHeading,
    DragTrail: KalguurDragTrail,
    DangerBanner: KalguurDangerBanner,
  },
  budget: { particles: 44, reducedParticles: 6 },
};

export default theme;
