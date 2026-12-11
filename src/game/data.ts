import {
  BlueprintDef,
  ConjunctionId,
  ConstellationDef,
  FloraDef,
  FloraId,
  GearModeId,
  HexCoord,
  LensDef,
  OrderDef,
  RingId,
  SeasonDef,
} from './types';

export const HEX_DIRS: readonly [number, number][] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexDistance(aq: number, ar: number, bq: number, br: number): number {
  const dq = aq - bq;
  const dr = ar - br;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
}

export function buildAllHexCoords(): HexCoord[] {
  const coords: HexCoord[] = [];
  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      const dist = hexDistance(0, 0, q, r);
      if (dist <= 2) {
        coords.push({ q, r, ring: dist });
      }
    }
  }
  coords.sort((a, b) => a.ring - b.ring || a.r - b.r || a.q - b.q);
  return coords;
}

export const ALL_HEX_COORDS: HexCoord[] = buildAllHexCoords();

export const FLORA_DEFS: Record<FloraId, FloraDef> = {
  sunmoss: {
    id: 'sunmoss',
    name: 'Sunmoss',
    subtitle: 'Radiant Cushion',
    accent: '#C4913E',
    baseCost: { light: 30 },
    costScale: 1.48,
    upgradeScale: 1.62,
    synergyText: 'Produces Sunlight. Warms adjacent plants (+35% output each).',
  },
  dewcup: {
    id: 'dewcup',
    name: 'Dewcup',
    subtitle: 'Mist Chalice',
    accent: '#4C7E8C',
    baseCost: { light: 55 },
    costScale: 1.52,
    upgradeScale: 1.65,
    synergyText: 'Condenses Dew. +55% Dew per adjacent Sunmoss; cools Sunmoss (+25% Light).',
  },
  amberbell: {
    id: 'amberbell',
    name: 'Amberbell',
    subtitle: 'Resonant Blossom',
    accent: '#BF6C4E',
    baseCost: { light: 120, dew: 28 },
    costScale: 1.58,
    upgradeScale: 1.68,
    synergyText: 'Blooms over 18s to yield Pollen. +45% speed & yield per adjacent Dewcup.',
    unlockRequirement: 'Requires Bloom Grafting blueprint',
  },
  moonlily: {
    id: 'moonlily',
    name: 'Moonlily',
    subtitle: 'Celestial Petal',
    accent: '#71679E',
    baseCost: { dew: 95, pollen: 22 },
    costScale: 1.62,
    upgradeScale: 1.72,
    synergyText: 'Distills Aether & Dew. +45% Aether per unique neighboring species; surges 2.5× in Conjunctions.',
    unlockRequirement: 'Unlocks with the Brass Orrery',
  },
  glassreed: {
    id: 'glassreed',
    name: 'Glassreed',
    subtitle: 'Harmonic Conduit',
    accent: '#5C8A76',
    baseCost: { pollen: 55, aether: 32 },
    costScale: 1.75,
    upgradeScale: 1.78,
    synergyText: 'Echoes 40% of all adjacent flora production and grants neighbors +25% harmony.',
    unlockRequirement: 'Requires Crystal Conduit blueprint',
  },
};

export const FLORA_ORDER: FloraId[] = ['sunmoss', 'dewcup', 'amberbell', 'moonlily', 'glassreed'];

export const RING_DEFS: Record<
  RingId,
  { id: RingId; name: string; subtitle: string; periodSec: number; color: string; radiusRatio: number }
> = {
  sol: {
    id: 'sol',
    name: 'Sol',
    subtitle: 'Inner Brass Ring',
    periodSec: 26,
    color: '#C7923E',
    radiusRatio: 0.42,
  },
  luna: {
    id: 'luna',
    name: 'Luna',
    subtitle: 'Silver Mist Ring',
    periodSec: 42,
    color: '#5B8A99',
    radiusRatio: 0.62,
  },
  vesper: {
    id: 'vesper',
    name: 'Vesper',
    subtitle: 'Copper Dusk Ring',
    periodSec: 68,
    color: '#BC6C4E',
    radiusRatio: 0.82,
  },
  aurelia: {
    id: 'aurelia',
    name: 'Aurelia',
    subtitle: 'Astral Outer Ring',
    periodSec: 105,
    color: '#8474B0',
    radiusRatio: 0.96,
  },
};

export const GEAR_MODES: Record<
  GearModeId,
  { id: GearModeId; name: string; summary: string; speedMult: number; durationMult: number; powerMult: number; driftPull: number }
> = {
  harmonic: {
    id: 'harmonic',
    name: 'Harmonic',
    summary: 'Balanced turn · +15% Conjunction duration',
    speedMult: 1.0,
    durationMult: 1.15,
    powerMult: 1.0,
    driftPull: 0,
  },
  swift: {
    id: 'swift',
    name: 'Swift Escapement',
    summary: '1.6× orbital speed · Frequent alignments',
    speedMult: 1.6,
    durationMult: 0.85,
    powerMult: 0.95,
    driftPull: 0,
  },
  tidal: {
    id: 'tidal',
    name: 'Tidal Pendulum',
    summary: '0.72× speed · +45% Conjunction strength & duration',
    speedMult: 0.72,
    durationMult: 1.45,
    powerMult: 1.45,
    driftPull: 0,
  },
  resonant: {
    id: 'resonant',
    name: 'Resonant Drift',
    summary: 'Gently draws close rings into alignment passively',
    speedMult: 0.95,
    durationMult: 1.05,
    powerMult: 1.05,
    driftPull: 1.1,
  },
};

export const CONJUNCTION_DEFS: Record<
  ConjunctionId,
  { id: ConjunctionId; name: string; pairLabel: string; summary: string; color: string; baseDuration: number }
> = {
  eclipse: {
    id: 'eclipse',
    name: 'Silver Eclipse',
    pairLabel: 'Sol + Luna',
    summary: '2.6× Dew & Aether · Distills instant Aether',
    color: '#5C8296',
    baseDuration: 18,
  },
  goldenHour: {
    id: 'goldenHour',
    name: 'Golden Hour',
    pairLabel: 'Sol + Vesper',
    summary: '2.5× Sunlight · Advances all Blooms +55%',
    color: '#C7923E',
    baseDuration: 18,
  },
  tide: {
    id: 'tide',
    name: 'Velvet Tide',
    pairLabel: 'Luna + Vesper',
    summary: 'Auto-harvests ripe Blooms (+60% Pollen) · 2.4× Glassreeds',
    color: '#5E8A75',
    baseDuration: 18,
  },
  syzygy: {
    id: 'syzygy',
    name: 'Triple Syzygy',
    pairLabel: 'Sol + Luna + Vesper',
    summary: '4.2× ALL production · Awards Starlight & rare Aether',
    color: '#A57E3F',
    baseDuration: 24,
  },
};

export const BLUEPRINT_DEFS: BlueprintDef[] = [
  {
    id: 'glass_canopy',
    name: 'Raise the Glass Canopy',
    chapter: 1,
    description: 'Arch warm limestone ribs and frosted panes above the basin, opening the central botanical bed.',
    effectText: 'Unlocks the Hex Garden & Dew condensation',
    cost: { light: 65 },
    minChapter: 1,
  },
  {
    id: 'bloom_graft',
    name: 'Bloom Grafting',
    chapter: 2,
    description: 'Cross terracotta vessels with mist-fed roots to cultivate rhythmic flowering flora.',
    effectText: 'Unlocks Amberbell flora & Pollen harvests',
    cost: { light: 320, dew: 55 },
    requires: ['glass_canopy'],
    minChapter: 2,
  },
  {
    id: 'brass_orrery',
    name: 'Assemble the Brass Orrery',
    chapter: 2,
    description: 'Suspend three counterweighted celestial rings from the dome crown to align sky and soil.',
    effectText: 'Unlocks the Brass Orrery, Moonlily flora & Aether',
    cost: { light: 1450, dew: 340, pollen: 52 },
    requires: ['bloom_graft'],
    minChapter: 2,
  },
  {
    id: 'atelier_kiln',
    name: 'Light the Atelier Kiln',
    chapter: 3,
    description: 'Warm the optical glass hearth beneath the terrace to grind rule-bending conservatory lenses.',
    effectText: 'Unlocks the Atelier & 3 Dome Lens Sockets',
    cost: { light: 4800, dew: 1350, pollen: 220, aether: 120 },
    requires: ['brass_orrery'],
    minChapter: 3,
  },
  {
    id: 'outer_terrace',
    name: 'Outer Terrace Ring',
    chapter: 4,
    description: 'Extend the conservatory pavers outward into a full nineteen-hex botanical sanctuary.',
    effectText: 'Expands Hex Garden from 7 → 19 tiles',
    cost: { light: 14000, dew: 4200, pollen: 560, aether: 360 },
    requires: ['atelier_kiln'],
    minChapter: 4,
  },
  {
    id: 'crystal_conduit',
    name: 'Crystal Conduit',
    chapter: 4,
    description: 'Blow hollow botanical glass stems capable of echoing neighboring flora across the terrace.',
    effectText: 'Unlocks Glassreed resonance flora',
    cost: { dew: 6800, pollen: 920, aether: 640 },
    requires: ['atelier_kiln'],
    minChapter: 4,
  },
  {
    id: 'fourth_socket',
    name: 'Fourth Brass Mount',
    chapter: 4,
    description: 'Fit an additional optical bezel along the dome meridian.',
    effectText: 'Increases active Lens sockets from 3 → 4',
    cost: { light: 42000, pollen: 1650, aether: 1250 },
    requires: ['atelier_kiln'],
    minChapter: 4,
  },
  {
    id: 'brass_automaton',
    name: 'Escapement Tender',
    chapter: 4,
    description: 'A quiet clockwork pawl that gently nudges the Orrery toward alignment while you rest.',
    effectText: 'Auto-nudges closest Orrery ring every 26s for free',
    cost: { dew: 18500, pollen: 2400, aether: 2100 },
    requires: ['atelier_kiln'],
    minChapter: 4,
  },
  {
    id: 'solstice_seal',
    name: 'Unseal the Sky Oculus',
    chapter: 4,
    description: 'Open the zenith aperture to the turning seasons and chart permanent constellations above.',
    effectText: 'Unlocks The Sky, Seasons & Starlight Constellations',
    cost: { light: 95000, dew: 32000, pollen: 4200, aether: 3800 },
    requires: ['outer_terrace'],
    minChapter: 4,
  },
];

export const LENS_DEFS: LensDef[] = [
  {
    id: 'breeze_chime',
    name: 'Breeze Chime',
    tag: 'Automation',
    description: 'Automatically harvests ripe Amberbells every 3s with +25% Pollen and softens idle gathering.',
    cost: { dew: 1100, pollen: 180, aether: 110 },
    accent: '#5E8A75',
  },
  {
    id: 'refraction_prism',
    name: 'Refraction Prism',
    tag: 'Spatial',
    description: 'Sunmoss warms plants up to 2 hexes away (at 55% strength on the second ring), creating wide webs.',
    cost: { light: 7200, pollen: 290, aether: 210 },
    accent: '#C7923E',
  },
  {
    id: 'tidal_clockwork',
    name: 'Tidal Clockwork',
    tag: 'Orrery',
    description: 'All Conjunctions last +65% longer and condense +35% bonus Dew while active.',
    cost: { dew: 2800, aether: 260 },
    accent: '#4C7E8C',
  },
  {
    id: 'nocturne_glass',
    name: 'Nocturne Glass',
    tag: 'Synergy',
    description: 'Moonlilies count as both Sunmoss & Dewcup for neighbors and distill +55% Aether.',
    cost: { dew: 4200, pollen: 460, aether: 390 },
    accent: '#71679E',
  },
  {
    id: 'amber_crucible',
    name: 'Amber Crucible',
    tag: 'Rhythm',
    description: 'Every Amberbell harvest warms the whole terrace (+35% Light & Dew for 14s, stacks up to 3×).',
    cost: { light: 12000, pollen: 640, aether: 440 },
    accent: '#BF6C4E',
  },
  {
    id: 'symbiosis_lens',
    name: 'Mosaic Glass',
    tag: 'Spatial',
    description: 'Every plant gains +28% output for each distinct flora species planted adjacent to it.',
    cost: { dew: 6500, pollen: 820, aether: 620 },
    accent: '#638C6D',
  },
  {
    id: 'terracotta_roots',
    name: 'Terracotta Roots',
    tag: 'Growth',
    description: 'Upgrading any plant enriches its hex soil permanently (+14% fertility per upgrade this season).',
    cost: { light: 22000, dew: 8400, pollen: 1100, aether: 820 },
    accent: '#B56E52',
  },
  {
    id: 'solar_condenser',
    name: 'Solar Condenser',
    tag: 'Idle',
    description: 'Keeps the Sunstone focus beam softly channeled at 100% power passively, even when idle.',
    cost: { light: 28000, dew: 6200, aether: 950 },
    accent: '#C4913E',
  },
  {
    id: 'harmonic_pendulum',
    name: 'Harmonic Pendulum',
    tag: 'Orrery',
    description: 'Nudging Orrery rings costs 55% less Dew and cools down twice as fast.',
    cost: { dew: 9800, pollen: 1350, aether: 1100 },
    accent: '#567F8F',
  },
  {
    id: 'prismatic_core',
    name: 'Prismatic Core',
    tag: 'Celestial',
    description: 'Triple Syzygy awards +2 Starlight (instead of 1) and +15% global harmony per Syzygy this season.',
    cost: { light: 54000, pollen: 2100, aether: 1850 },
    accent: '#9C7E46',
  },
];

export const SEASON_DEFS: SeasonDef[] = [
  {
    id: 'spring',
    name: 'Spring',
    epithet: 'Verdant Mist',
    traitTitle: 'Morning Thaw',
    traitDescription: 'Dew condenses +30% faster and new flora costs are 10% gentler.',
    skyTop: '#EDE7DA',
    skyBottom: '#F7F3EA',
    darkSkyTop: '#1B242B',
    darkSkyBottom: '#243038',
    accent: '#5C8572',
    ambientTint: 'rgba(92, 133, 114, 0.10)',
  },
  {
    id: 'summer',
    name: 'Summer',
    epithet: 'Amber Noon',
    traitTitle: 'High Zenith',
    traitDescription: 'Sunmoss warmth is +45% stronger and Sol turns 20% swifter.',
    skyTop: '#EFE4CE',
    skyBottom: '#FAF4E8',
    darkSkyTop: '#26211B',
    darkSkyBottom: '#332B22',
    accent: '#C28C3C',
    ambientTint: 'rgba(194, 140, 60, 0.11)',
  },
  {
    id: 'autumn',
    name: 'Autumn',
    epithet: 'Ochre Drift',
    traitTitle: 'Falling Pollen',
    traitDescription: 'Amberbell harvests yield +50% Pollen and gently enrich adjacent soil.',
    skyTop: '#EDE1D5',
    skyBottom: '#F7EFE6',
    darkSkyTop: '#291F1E',
    darkSkyBottom: '#352826',
    accent: '#BA6A4C',
    ambientTint: 'rgba(186, 106, 76, 0.11)',
  },
  {
    id: 'winter',
    name: 'Winter',
    epithet: 'Frost Glass',
    traitTitle: 'Crystalline Stillness',
    traitDescription: 'Orrery turns 15% calmer, but Conjunctions distill +65% Aether and +35% Starlight.',
    skyTop: '#E1E8EE',
    skyBottom: '#F2F5F7',
    darkSkyTop: '#18202B',
    darkSkyBottom: '#222D3C',
    accent: '#537C94',
    ambientTint: 'rgba(83, 124, 148, 0.11)',
  },
  {
    id: 'equinox',
    name: 'Equinox',
    epithet: 'Celestial Gold',
    traitTitle: 'Perfect Balance',
    traitDescription: 'All resources flow +35% faster and Conjunction windows widen smoothly.',
    skyTop: '#EAE4EE',
    skyBottom: '#F7F3EA',
    darkSkyTop: '#201E2E',
    darkSkyBottom: '#2B283D',
    accent: '#826FA3',
    ambientTint: 'rgba(130, 111, 163, 0.11)',
  },
];

export const CONSTELLATION_DEFS: ConstellationDef[] = [
  {
    id: 'c_sprout',
    name: 'The First Sprout',
    description: 'Begin every Season with the Glass Canopy already raised and +100% Sunlight & Dew.',
    cost: 2,
    x: 50,
    y: 82,
  },
  {
    id: 'c_vessel',
    name: 'The Vessel',
    description: 'All flora produce +60% more across every season.',
    cost: 3,
    x: 26,
    y: 66,
    requires: ['c_sprout'],
  },
  {
    id: 'c_sundial',
    name: 'The Sundial',
    description: 'Begin every Season with Bloom Grafting & the Brass Orrery already assembled.',
    cost: 4,
    x: 74,
    y: 66,
    requires: ['c_sprout'],
  },
  {
    id: 'c_keeper',
    name: 'The Glass Keeper',
    description: 'Retain all crafted Atelier Lenses permanently when Turning the Season.',
    cost: 6,
    x: 22,
    y: 42,
    requires: ['c_vessel'],
  },
  {
    id: 'c_horizon',
    name: 'The Wide Terrace',
    description: 'Start every Season with all 19 Hex tiles open and Atelier Kiln lit.',
    cost: 6,
    x: 50,
    y: 50,
    requires: ['c_sprout'],
  },
  {
    id: 'c_astrolabe',
    name: 'Aurelia’s Ring',
    description: 'Unlocks the 4th Celestial Ring (Aurelia), doubling any Conjunction it aligns with!',
    cost: 7,
    x: 78,
    y: 42,
    requires: ['c_sundial'],
  },
  {
    id: 'c_fifth_socket',
    name: 'The Crown Bezel',
    description: 'Adds +1 permanent Lens Socket to the conservatory dome.',
    cost: 9,
    x: 34,
    y: 22,
    requires: ['c_keeper', 'c_horizon'],
  },
  {
    id: 'c_slumber',
    name: 'Deep Slumber',
    description: 'Extends offline conservatory progress to 24 hours at 100% rate + passive Syzygies.',
    cost: 8,
    x: 66,
    y: 22,
    requires: ['c_astrolabe', 'c_horizon'],
  },
  {
    id: 'c_eternal',
    name: 'Eternal Solstice',
    description: 'Each completed Season grants a permanent +45% compounding harmony to everything.',
    cost: 14,
    x: 50,
    y: 10,
    requires: ['c_fifth_socket', 'c_slumber'],
  },
];

export const ORDER_DEFS: OrderDef[] = [
  {
    id: 'ord_first_canopy',
    title: 'Under Glass',
    description: 'Raise the Glass Canopy over the stone basin.',
    chapter: 1,
    rewardText: '+45 Sunlight',
    reward: { light: 45 },
    check: (s) => s.blueprints.includes('glass_canopy'),
  },
  {
    id: 'ord_symbiosis',
    title: 'Warmth & Mist',
    description: 'Plant a Dewcup adjacent to at least 2 Sunmoss tiles.',
    chapter: 2,
    rewardText: '+20 Dew',
    reward: { dew: 20 },
    check: (s) => {
      const tiles = Object.values(s.hexes);
      return tiles.some((t) => {
        if (t.flora !== 'dewcup') return false;
        let sunNeighbors = 0;
        for (const [dq, dr] of HEX_DIRS) {
          const n = s.hexes[hexKey(t.q + dq, t.r + dr)];
          if (n && n.flora === 'sunmoss') sunNeighbors++;
        }
        return sunNeighbors >= 2;
      });
    },
  },
  {
    id: 'ord_first_pollen',
    title: 'Golden Harvest',
    description: 'Harvest Amber Pollen from a blooming Amberbell.',
    chapter: 2,
    rewardText: '+12 Pollen',
    reward: { pollen: 12 },
    check: (s) => s.lifetimeEarned.pollen >= 1,
  },
  {
    id: 'ord_full_inner',
    title: 'Full Inner Circle',
    description: 'Cultivate flora on all 7 inner hexes of the terrace.',
    chapter: 2,
    rewardText: '+90 Dew · +15 Pollen',
    reward: { dew: 90, pollen: 15 },
    check: (s) => Object.values(s.hexes).filter((t) => t.ring <= 1 && t.flora !== null).length >= 7,
  },
  {
    id: 'ord_first_conjunction',
    title: 'First Alignment',
    description: 'Witness your first Brass Orrery Conjunction.',
    chapter: 3,
    rewardText: '+16 Aether',
    reward: { aether: 16 },
    check: (s) => s.conjunctions.length > 0 || s.lifetimeEarned.aether >= 8,
  },
  {
    id: 'ord_first_lens',
    title: 'Ground Optics',
    description: 'Craft and socket an Optical Lens in the Atelier.',
    chapter: 4,
    rewardText: '+28 Aether · +40 Pollen',
    reward: { aether: 28, pollen: 40 },
    check: (s) => s.socketedLenses.length >= 1,
  },
  {
    id: 'ord_syzygy',
    title: 'Triple Syzygy',
    description: 'Align Sol, Luna, and Vesper in a Triple Syzygy.',
    chapter: 3,
    rewardText: '+2 Starlight',
    reward: { starlight: 2 },
    check: (s) => s.syzygyCountTotal >= 1,
  },
  {
    id: 'ord_mosaic',
    title: 'Living Mosaic',
    description: 'Have all 5 flora species growing in the garden at once.',
    chapter: 4,
    rewardText: '+120 Aether · +1 Starlight',
    reward: { aether: 120, starlight: 1 },
    check: (s) => {
      const present = new Set(Object.values(s.hexes).map((t) => t.flora).filter(Boolean));
      return present.size >= 5;
    },
  },
  {
    id: 'ord_harmony_web',
    title: 'Harmonic Web',
    description: 'Achieve at least 2.8× synergy on any single hex tile.',
    chapter: 3,
    rewardText: '+80 Pollen · +60 Aether',
    reward: { pollen: 80, aether: 60 },
    check: (_s, snap) => Object.values(snap.tileStats).some((t) => t.synergyBonus >= 2.8),
  },
  {
    id: 'ord_turn_season',
    title: 'Wheel of Seasons',
    description: 'Turn the Season once via the Sky Oculus.',
    chapter: 5,
    rewardText: '+3 Starlight',
    reward: { starlight: 3 },
    check: (s) => s.seasonsCompleted >= 1,
  },
];

export const VISITOR_TEMPLATES: {
  kind: 'moth' | 'mist' | 'firefly' | 'botanist' | 'dewdrop';
  minChapter: number;
  title: string;
  story: string;
  choices: {
    label: string;
    detail: string;
    action: 'giftLightDew' | 'giftPollenAether' | 'bloomAll' | 'blessingDew' | 'blessingOrrery' | 'blessingAether' | 'nudgeAlign';
  }[];
}[] = [
  {
    kind: 'dewdrop',
    minChapter: 1,
    title: 'Sunlit Droplet',
    story: 'A bead of clear rainwater hangs from the arch, catching a warm prism of afternoon light.',
    choices: [
      { label: 'Gather in Basin', detail: 'Instant burst of Sunlight & Dew', action: 'giftLightDew' },
      { label: 'Condense Mist', detail: '+65% Dew & Sunlight for 60s', action: 'blessingDew' },
    ],
  },
  {
    kind: 'moth',
    minChapter: 2,
    title: 'Silver Moth',
    story: 'A pale lunar moth alights silently on the rim of your terracotta planter, dusting its wings.',
    choices: [
      { label: 'Wake the Blossoms', detail: 'Instantly ripen all Amberbells + Pollen', action: 'bloomAll' },
      { label: 'Collect Shimmer', detail: 'Gift of Pollen & Dew', action: 'giftPollenAether' },
    ],
  },
  {
    kind: 'mist',
    minChapter: 2,
    title: 'Hillside Mist',
    story: 'A cool ribbon of valley fog curls through the conservatory louvers, hushed and fragrant.',
    choices: [
      { label: 'Cool the Leaves', detail: '+75% Dew condensation for 75s', action: 'blessingDew' },
      { label: 'Distill Quietly', detail: 'Instant Dew & Sunlight gift', action: 'giftLightDew' },
    ],
  },
  {
    kind: 'firefly',
    minChapter: 3,
    title: 'Brass Firefly',
    story: 'A warm ember-light drifts upward into the Orrery gears, humming in sympathetic pitch.',
    choices: [
      { label: 'Align the Rings', detail: 'Draws the Orrery rings close to Conjunction', action: 'nudgeAlign' },
      { label: 'Quicken Escapement', detail: '+65% Orrery speed for 75s', action: 'blessingOrrery' },
    ],
  },
  {
    kind: 'botanist',
    minChapter: 3,
    title: 'Pressed Field Note',
    story: 'Tucked beneath a sandstone paver lies a neat vellum sketch of lunar petals and brass ratios.',
    choices: [
      { label: 'Study the Ratio', detail: '+70% Aether distillation for 75s', action: 'blessingAether' },
      { label: 'Gather Samples', detail: 'Instant Pollen & Aether gift', action: 'giftPollenAether' },
    ],
  },
];
