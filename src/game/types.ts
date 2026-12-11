export type ResourceId = 'light' | 'dew' | 'pollen' | 'aether' | 'starlight';

export type ResourceCost = Partial<Record<ResourceId, number>>;

export type FloraId = 'sunmoss' | 'dewcup' | 'amberbell' | 'moonlily' | 'glassreed';

export type RingId = 'sol' | 'luna' | 'vesper' | 'aurelia';

export type GearModeId = 'harmonic' | 'swift' | 'tidal' | 'resonant';

export type ConjunctionId = 'eclipse' | 'goldenHour' | 'tide' | 'syzygy';

export type SeasonId = 'spring' | 'summer' | 'autumn' | 'winter' | 'equinox';

export type TabId = 'terrace' | 'garden' | 'orrery' | 'atelier' | 'sky';

export type ThemeId = 'sunlit' | 'nocturne';

export interface HexCoord {
  q: number;
  r: number;
  ring: number; // 0 = center, 1 = inner 6, 2 = outer 12
}

export interface HexTileState {
  key: string; // `${q},${r}`
  q: number;
  r: number;
  ring: number;
  flora: FloraId | null;
  level: number;
  bloomProgress: number; // 0..1 for amberbell
  fertility: number; // soil bonus from Terracotta Roots / Autumn drift
}

export interface RingState {
  id: RingId;
  angle: number; // 0..360 degrees
  nudgeCount: number;
}

export interface ActiveConjunction {
  id: ConjunctionId;
  remaining: number;
  duration: number;
  withAurelia: boolean;
}

export interface ActiveBlessing {
  id: string;
  title: string;
  description: string;
  remaining: number;
  duration: number;
  effect: 'dewSurge' | 'lightSurge' | 'swiftOrrery' | 'aetherSurge';
}

export interface QuietVisitor {
  id: string;
  kind: 'moth' | 'mist' | 'firefly' | 'botanist' | 'dewdrop';
  title: string;
  story: string;
  x: number; // 0.15..0.85 normalized canvas pos
  y: number; // 0.2..0.75 normalized canvas pos
  remaining: number;
  duration: number;
  choices: {
    label: string;
    detail: string;
    action: 'giftLightDew' | 'giftPollenAether' | 'bloomAll' | 'blessingDew' | 'blessingOrrery' | 'blessingAether' | 'nudgeAlign';
  }[];
}

export interface JournalEntry {
  id: string;
  time: number;
  title: string;
  text: string;
}

export interface GameSettings {
  theme: ThemeId;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  reducedMotion: boolean;
}

export interface GameState {
  version: number;
  createdAt: number;
  lastTickAt: number;
  playSeconds: number;

  // Resources
  resources: Record<ResourceId, number>;
  seasonEarned: Record<ResourceId, number>;
  lifetimeEarned: Record<ResourceId, number>;

  // Unlocks / Chapters (1..5)
  chapter: number;
  unlockedTabs: TabId[];
  activeTab: TabId;

  // Phase 1: Basin
  mirrorShards: number;
  honedBasins: number;
  dewCollectors: number;

  // Phase 2: Hex Garden
  hexes: Record<string, HexTileState>;
  amberCrucibleStacks: number;
  amberCrucibleTimer: number;

  // Phase 3: Brass Orrery
  rings: Record<RingId, RingState>;
  gearMode: GearModeId;
  conjunctions: ActiveConjunction[];
  pairCooldowns: Record<string, number>;
  syzygyCountSeason: number;
  syzygyCountTotal: number;
  nudgeHeat: number; // decays over time so nudging stays rhythmic
  automatonTimer: number;

  // Phase 4: Atelier
  craftedLenses: string[];
  socketedLenses: string[];
  blueprints: string[];

  // Phase 5: Sky & Seasons
  seasonIndex: number; // 0..4 cycling
  seasonsCompleted: number;
  constellations: string[];

  // Freshness & Guidance
  completedOrders: string[];
  claimedOrders: string[];
  visitor: QuietVisitor | null;
  visitorCooldown: number;
  blessing: ActiveBlessing | null;
  journal: JournalEntry[];

  // Runtime/Settings
  settings: GameSettings;
}

export interface TileComputed {
  key: string;
  rates: Record<ResourceId, number>;
  bloomSpeed: number;
  pollenYield: number;
  synergyBonus: number; // multiplier e.g. 1.7
  synergyLinks: string[]; // connected neighbor keys for visual threads
  synergyNotes: string[];
}

export interface ComputedSnapshot {
  rates: Record<ResourceId, number>;
  focusRate: number;
  tapGain: number;
  maxLensSockets: number;
  outerRingUnlocked: boolean;
  aureliaUnlocked: boolean;
  tileStats: Record<string, TileComputed>;
  activeSeason: SeasonDef;
  conjunctionMultipliers: {
    light: number;
    dew: number;
    pollen: number;
    aether: number;
    glassreed: number;
  };
  nextSeasonStarlight: number;
  canTurnSeason: boolean;
  nudgeCostDew: number;
  unlockedFlora: FloraId[];
}

export interface FloraDef {
  id: FloraId;
  name: string;
  subtitle: string;
  accent: string;
  baseCost: ResourceCost;
  costScale: number;
  upgradeScale: number;
  synergyText: string;
  unlockRequirement?: string;
}

export interface LensDef {
  id: string;
  name: string;
  tag: string;
  description: string;
  cost: ResourceCost;
  accent: string;
}

export interface BlueprintDef {
  id: string;
  name: string;
  chapter: number;
  description: string;
  effectText: string;
  cost: ResourceCost;
  requires?: string[];
  minChapter?: number;
}

export interface ConstellationDef {
  id: string;
  name: string;
  description: string;
  cost: number; // Starlight
  x: number; // 0..100 SVG coords
  y: number; // 0..100 SVG coords
  requires?: string[];
}

export interface SeasonDef {
  id: SeasonId;
  name: string;
  epithet: string;
  traitTitle: string;
  traitDescription: string;
  skyTop: string;
  skyBottom: string;
  darkSkyTop: string;
  darkSkyBottom: string;
  accent: string;
  ambientTint: string;
}

export interface OrderDef {
  id: string;
  title: string;
  description: string;
  chapter: number;
  rewardText: string;
  reward: ResourceCost;
  check: (state: GameState, snap: ComputedSnapshot) => boolean;
}
