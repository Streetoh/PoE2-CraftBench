import type { ThemeDefinition } from '../contract';
import { Act5LumeriusPanelFrame } from './PanelFrame';
import { Act5LumeriusAltarStage } from './AltarStage';
import { Act5LumeriusHeading } from './Heading';
import { Act5LumeriusDragTrail } from './DragTrail';
import { Act5LumeriusDangerBanner } from './DangerBanner';
import { Act5LumeriusPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'act5-lumerius',
  category: 'bosses',
  nameKey: 'themes.act5-lumerius.name',
  taglineKey: 'themes.act5-lumerius.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0b0a0e',
      surface: '#16131c',
      'surface-raised': '#221d2b',
      border: '#483e57',
      'border-input': '#9583ab',
      text: '#f2ecf7',
      'text-muted': '#b8acc7',
      accent: '#e8c468',
      'on-accent': '#191206',
      storm: '#b596ff',
      danger: '#ff6b78',
      success: '#94c6ff',
      warning: '#f0b354',
    },
    font: {
      display: "'Cinzel', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 1, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #483e57, inset 0 2px 0 rgba(232,196,104,.28), 0 14px 36px rgba(0,0,0,.86)',
      'glow-accent': '0 0 20px rgba(232,196,104,.38)',
    },
    motion: { 'sunbeam-drift': '7s', ease: 'cubic-bezier(.25,.8,.25,1)' },
  },
  Preview: Act5LumeriusPreview,
  components: {
    PanelFrame: Act5LumeriusPanelFrame,
    AltarStage: Act5LumeriusAltarStage,
    Heading: Act5LumeriusHeading,
    DragTrail: Act5LumeriusDragTrail,
    DangerBanner: Act5LumeriusDangerBanner,
  },
  budget: { particles: 36, reducedParticles: 6 },
};

export default theme;
