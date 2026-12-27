import type { ThemeDefinition } from '../contract';
import { Act2JamanraPanelFrame } from './PanelFrame';
import { Act2JamanraAltarStage } from './AltarStage';
import { Act2JamanraHeading } from './Heading';
import { Act2JamanraDragTrail } from './DragTrail';
import { Act2JamanraDangerBanner } from './DangerBanner';
import { Act2JamanraPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'act2-jamanra',
  category: 'bosses',
  nameKey: 'themes.act2-jamanra.name',
  taglineKey: 'themes.act2-jamanra.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0c0907',
      surface: '#18120e',
      'surface-raised': '#251c15',
      border: '#4d3b2c',
      'border-input': '#9e7b59',
      text: '#f2e7d8',
      'text-muted': '#c0ab92',
      accent: '#e8b366',
      'on-accent': '#1a1106',
      arc: '#8aaeff',
      danger: '#ff6b5c',
      success: '#8aaeff',
      warning: '#f0b84f',
    },
    font: {
      display: "'Marcellus', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 1, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #4d3b2c, inset 0 2px 0 rgba(232,179,102,.28), 0 14px 36px rgba(0,0,0,.84)',
      'glow-accent': '0 0 20px rgba(232,179,102,.38)',
    },
    motion: { 'sand-drift': '7s', ease: 'cubic-bezier(.25,.8,.25,1)' },
  },
  Preview: Act2JamanraPreview,
  components: {
    PanelFrame: Act2JamanraPanelFrame,
    AltarStage: Act2JamanraAltarStage,
    Heading: Act2JamanraHeading,
    DragTrail: Act2JamanraDragTrail,
    DangerBanner: Act2JamanraDangerBanner,
  },
  budget: { particles: 36, reducedParticles: 6 },
};

export default theme;
