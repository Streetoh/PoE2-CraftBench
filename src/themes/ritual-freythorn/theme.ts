import type { ThemeDefinition } from '../contract';
import { RitualPanelFrame } from './PanelFrame';
import { RitualAltarStage } from './AltarStage';
import { RitualHeading } from './Heading';
import { RitualDragTrail } from './DragTrail';
import { RitualDangerBanner } from './DangerBanner';
import { RitualPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'ritual-freythorn',
  category: 'factions',
  nameKey: 'themes.ritual-freythorn.name',
  taglineKey: 'themes.ritual-freythorn.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#090e0b',
      surface: '#131c16',
      'surface-raised': '#1d2921',
      border: '#324839',
      'border-input': '#75967e',
      text: '#e5e2d2',
      'text-muted': '#a1b0a3',
      accent: '#4fe09b',
      'on-accent': '#071a10',
      bone: '#dfd8c2',
      danger: '#ff6659',
      success: '#4fe09b',
      warning: '#e8b954',
    },
    font: {
      display: "'Marcellus', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 2, md: 4, lg: 6 },
    shadow: {
      panel: 'inset 0 0 0 1px #324839, inset 0 2px 0 rgba(79,224,155,.16), 0 12px 32px rgba(0,0,0,.72)',
      'glow-accent': '0 0 18px rgba(79,224,155,.38)',
    },
    motion: {
      'wisp-float': '16s',
      ease: 'cubic-bezier(.25,.75,.25,1)',
    },
  },
  Preview: RitualPreview,
  components: {
    PanelFrame: RitualPanelFrame,
    AltarStage: RitualAltarStage,
    Heading: RitualHeading,
    DragTrail: RitualDragTrail,
    DangerBanner: RitualDangerBanner,
  },
  budget: { particles: 44, reducedParticles: 6 },
};

export default theme;
