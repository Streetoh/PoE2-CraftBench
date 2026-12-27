import type { ThemeDefinition } from '../contract';
import { EzomytePanelFrame } from './PanelFrame';
import { EzomyteAltarStage } from './AltarStage';
import { EzomyteHeading } from './Heading';
import { EzomyteDragTrail } from './DragTrail';
import { EzomyteDangerBanner } from './DangerBanner';
import { EzomytePreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'ezomyte-forge',
  category: 'factions',
  nameKey: 'themes.ezomyte-forge.name',
  taglineKey: 'themes.ezomyte-forge.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0e0c0a',
      surface: '#1b1714',
      'surface-raised': '#27211c',
      border: '#4a3d33',
      'border-input': '#99816b',
      text: '#f0e4d4',
      'text-muted': '#b8a692',
      accent: '#f08b36',
      'on-accent': '#180c04',
      iron: '#9aa2a8',
      danger: '#ff604a',
      success: '#5dc293',
      warning: '#f5b642',
    },
    font: {
      display: "'Cinzel', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 1, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #4a3d33, inset 0 2px 0 rgba(154,162,168,.25), 0 12px 32px rgba(0,0,0,.7)',
      'glow-accent': '0 0 18px rgba(240,139,54,.38)',
    },
    motion: {
      'ember-rise': '14s',
      ease: 'cubic-bezier(.3,.7,.2,1)',
    },
  },
  Preview: EzomytePreview,
  components: {
    PanelFrame: EzomytePanelFrame,
    AltarStage: EzomyteAltarStage,
    Heading: EzomyteHeading,
    DragTrail: EzomyteDragTrail,
    DangerBanner: EzomyteDangerBanner,
  },
  budget: { particles: 48, reducedParticles: 8 },
};

export default theme;
