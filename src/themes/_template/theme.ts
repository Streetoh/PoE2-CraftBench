import type { ThemeDefinition } from '../contract';
import { PanelFrame } from './PanelFrame';
import { AltarStage } from './AltarStage';
import { Heading } from './Heading';
import { DragTrail } from './DragTrail';
import { DangerBanner } from './DangerBanner';
import { Preview } from './Preview';

const theme: ThemeDefinition = {
  id: 'template',
  category: 'factions',
  nameKey: 'themes.template.name',
  taglineKey: 'themes.template.tagline',
  status: 'soon',
  tokens: {
    color: {
      bg: '#111113',
      surface: '#1a1a1f',
      'surface-raised': '#24242b',
      border: '#3a3a45',
      'border-input': '#7a7a8f',
      text: '#ececef',
      'text-muted': '#a5a5b5',
      accent: '#d4b46c',
      'on-accent': '#14120c',
      danger: '#f06256',
      success: '#5cc9a7',
      warning: '#f0b44c',
    },
    font: {
      display: "'Cinzel', serif",
      body: "'Alegreya Sans', sans-serif",
    },
    radius: { sm: 2, md: 4, lg: 6 },
    shadow: { panel: '0 8px 24px rgba(0,0,0,0.45)' },
    motion: { ease: 'cubic-bezier(.2,.8,.2,1)' },
  },
  Preview,
  components: { PanelFrame, AltarStage, Heading, DragTrail, DangerBanner },
  budget: { particles: 28, reducedParticles: 6 },
};

export default theme;
