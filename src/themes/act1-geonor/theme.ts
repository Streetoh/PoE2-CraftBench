import type { ThemeDefinition } from '../contract';
import { Act1GeonorPanelFrame } from './PanelFrame';
import { Act1GeonorAltarStage } from './AltarStage';
import { Act1GeonorHeading } from './Heading';
import { Act1GeonorDragTrail } from './DragTrail';
import { Act1GeonorDangerBanner } from './DangerBanner';
import { Act1GeonorPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'act1-geonor',
  category: 'bosses',
  nameKey: 'themes.act1-geonor.name',
  taglineKey: 'themes.act1-geonor.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#080a0f',
      surface: '#111621',
      'surface-raised': '#1b2333',
      border: '#3a4861',
      'border-input': '#7d94ba',
      text: '#eaf1f8',
      'text-muted': '#a3b4cc',
      accent: '#96ccf0',
      'on-accent': '#08111a',
      blood: '#f25566',
      danger: '#ff6472',
      success: '#7cd4b8',
      warning: '#f2ad58',
    },
    font: {
      display: "'Cormorant Garamond', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 1, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #3a4861, inset 0 2px 0 rgba(150,204,240,.28), 0 14px 36px rgba(0,0,0,.84)',
      'glow-accent': '0 0 20px rgba(150,204,240,.38)',
    },
    motion: { 'frost-drift': '5.5s', ease: 'cubic-bezier(.25,.8,.25,1)' },
  },
  Preview: Act1GeonorPreview,
  components: {
    PanelFrame: Act1GeonorPanelFrame,
    AltarStage: Act1GeonorAltarStage,
    Heading: Act1GeonorHeading,
    DragTrail: Act1GeonorDragTrail,
    DangerBanner: Act1GeonorDangerBanner,
  },
  budget: { particles: 34, reducedParticles: 6 },
};

export default theme;
