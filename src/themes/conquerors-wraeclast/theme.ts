import type { ThemeDefinition } from '../contract';
import { ConquerorsPanelFrame } from './PanelFrame';
import { ConquerorsAltarStage } from './AltarStage';
import { ConquerorsHeading } from './Heading';
import { ConquerorsDragTrail } from './DragTrail';
import { ConquerorsDangerBanner } from './DangerBanner';
import { ConquerorsPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'conquerors-wraeclast',
  category: 'leagues',
  nameKey: 'themes.conquerors-wraeclast.name',
  taglineKey: 'themes.conquerors-wraeclast.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0e0908',
      surface: '#1b1210',
      'surface-raised': '#281a17',
      border: '#54322a',
      'border-input': '#9c6654',
      text: '#f0e4d8',
      'text-muted': '#bfa696',
      accent: '#eb674d',
      'on-accent': '#160705',
      brass: '#d6a45c',
      danger: '#ff665e',
      success: '#68c98e',
      warning: '#f0b248',
    },
    font: {
      display: "'Cinzel', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 1, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #54322a, inset 0 2px 0 rgba(235,103,77,.28), 0 14px 36px rgba(0,0,0,.82)',
      'glow-accent': '0 0 20px rgba(235,103,77,.42)',
    },
    motion: {
      'brazier-glow': '3.4s',
      ease: 'cubic-bezier(.25,.8,.25,1)',
    },
  },
  Preview: ConquerorsPreview,
  components: {
    PanelFrame: ConquerorsPanelFrame,
    AltarStage: ConquerorsAltarStage,
    Heading: ConquerorsHeading,
    DragTrail: ConquerorsDragTrail,
    DangerBanner: ConquerorsDangerBanner,
  },
  budget: { particles: 44, reducedParticles: 6 },
};

export default theme;
