import type { ThemeDefinition } from '../contract';
import { SekhemaPanelFrame } from './PanelFrame';
import { SekhemaAltarStage } from './AltarStage';
import { SekhemaHeading } from './Heading';
import { SekhemaDragTrail } from './DragTrail';
import { SekhemaDangerBanner } from './DangerBanner';
import { SekhemaPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'trial-sekhemas',
  category: 'base',
  nameKey: 'themes.trial-sekhemas.name',
  taglineKey: 'themes.trial-sekhemas.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#1b140c',
      surface: '#2a2015',
      'surface-raised': '#3a2d1d',
      border: '#6b5636',
      'border-input': '#b8975e',
      text: '#f3e6cc',
      'text-muted': '#c2ad88',
      accent: '#e6c06a',
      'on-accent': '#2a1c08',
      water: '#3fd4cf',
      danger: '#ff6b55',
      success: '#3fd4cf',
      warning: '#f2b544',
    },
    font: {
      display: "'Marcellus', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 2, md: 4, lg: 6 },
    shadow: {
      panel: 'inset 0 0 0 1px #6b5636, inset 0 -3px 0 #4a3a24, 0 10px 28px rgba(0,0,0,.5)',
      'glow-water': '0 0 16px rgba(63,212,207,.45)',
    },
    motion: {
      'sand-fall': '12s',
      'room-pulse': '6s',
      ease: 'cubic-bezier(.25,.8,.25,1)',
    },
  },
  Preview: SekhemaPreview,
  components: {
    PanelFrame: SekhemaPanelFrame,
    AltarStage: SekhemaAltarStage,
    Heading: SekhemaHeading,
    DragTrail: SekhemaDragTrail,
    DangerBanner: SekhemaDangerBanner,
  },
  budget: { particles: 48, reducedParticles: 8 },
};

export default theme;
