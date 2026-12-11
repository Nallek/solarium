import {
  ALL_HEX_COORDS,
  BLUEPRINT_DEFS,
  CONJUNCTION_DEFS,
  CONSTELLATION_DEFS,
  FLORA_DEFS,
  GEAR_MODES,
  HEX_DIRS,
  LENS_DEFS,
  ORDER_DEFS,
  RING_DEFS,
  SEASON_DEFS,
  VISITOR_TEMPLATES,
  hexDistance,
  hexKey,
} from './data';
import {
  ComputedSnapshot,
  ConjunctionId,
  FloraId,
  GameState,
  GearModeId,
  HexTileState,
  QuietVisitor,
  ResourceCost,
  ResourceId,
  RingId,
  TabId,
  TileComputed,
} from './types';

export const SAVE_KEY = 'solarium_save_v1';
export const SAVE_VERSION = 1;

export type GameEvent =
  | { type: 'conjunction'; id: ConjunctionId; withAurelia: boolean }
  | { type: 'bloomHarvest'; key: string; pollen: number; auto: boolean }
  | { type: 'orderComplete'; id: string; title: string }
  | { type: 'chapterUnlock'; chapter: number; title: string }
  | { type: 'visitorArrived'; title: string }
  | { type: 'nudge'; ring: RingId }
  | { type: 'focusPulse'; amount: number }
  | { type: 'seasonTurned'; seasonName: string; starlightEarned: number };

export interface OfflineSummary {
  elapsedSec: number;
  cappedSec: number;
  gained: Record<ResourceId, number>;
  conjunctionsTriggered: number;
  bloomsHarvested: number;
}

function emptyResources(): Record<ResourceId, number> {
  return { light: 0, dew: 0, pollen: 0, aether: 0, starlight: 0 };
}

function createInitialHexes(): Record<string, HexTileState> {
  const hexes: Record<string, HexTileState> = {};
  for (const c of ALL_HEX_COORDS) {
    const key = hexKey(c.q, c.r);
    hexes[key] = {
      key,
      q: c.q,
      r: c.r,
      ring: c.ring,
      flora: null,
      level: 0,
      bloomProgress: 0,
      fertility: 0,
    };
  }
  return hexes;
}

export function createInitialState(): GameState {
  const now = Date.now();
  return {
    version: SAVE_VERSION,
    createdAt: now,
    lastTickAt: now,
    playSeconds: 0,

    resources: emptyResources(),
    seasonEarned: emptyResources(),
    lifetimeEarned: emptyResources(),

    chapter: 1,
    unlockedTabs: ['terrace'],
    activeTab: 'terrace',

    mirrorShards: 0,
    honedBasins: 0,
    dewCollectors: 0,

    hexes: createInitialHexes(),
    amberCrucibleStacks: 0,
    amberCrucibleTimer: 0,

    rings: {
      sol: { id: 'sol', angle: 18, nudgeCount: 0 },
      luna: { id: 'luna', angle: 146, nudgeCount: 0 },
      vesper: { id: 'vesper', angle: 268, nudgeCount: 0 },
      aurelia: { id: 'aurelia', angle: 82, nudgeCount: 0 },
    },
    gearMode: 'harmonic',
    conjunctions: [],
    pairCooldowns: {},
    syzygyCountSeason: 0,
    syzygyCountTotal: 0,
    nudgeHeat: 0,
    automatonTimer: 26,

    craftedLenses: [],
    socketedLenses: [],
    blueprints: [],

    seasonIndex: 0,
    seasonsCompleted: 0,
    constellations: [],

    completedOrders: [],
    claimedOrders: [],
    visitor: null,
    visitorCooldown: 48,
    blessing: null,
    journal: [
      {
        id: 'j_start',
        time: now,
        title: 'The Quiet Basin',
        text: 'Sunlight rests on a pale limestone basin. Hold or touch the Sunstone to gather warmth.',
      },
    ],

    settings: {
      theme: 'sunlit',
      soundEnabled: true,
      hapticsEnabled: true,
      reducedMotion: false,
    },
  };
}

export function hasLens(state: GameState, lensId: string): boolean {
  return state.socketedLenses.includes(lensId);
}

export function hasBlueprint(state: GameState, bpId: string): boolean {
  return state.blueprints.includes(bpId);
}

export function hasConstellation(state: GameState, cId: string): boolean {
  return state.constellations.includes(cId);
}

export function addJournal(state: GameState, title: string, text: string): void {
  state.journal.unshift({
    id: `j_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    time: Date.now(),
    title,
    text,
  });
  if (state.journal.length > 35) {
    state.journal.length = 35;
  }
}

export function canAfford(state: GameState, cost: ResourceCost): boolean {
  for (const key of Object.keys(cost) as ResourceId[]) {
    const req = cost[key] ?? 0;
    if (req > 0 && state.resources[key] + 1e-6 < req) {
      return false;
    }
  }
  return true;
}

export function spendCost(state: GameState, cost: ResourceCost): boolean {
  if (!canAfford(state, cost)) return false;
  for (const key of Object.keys(cost) as ResourceId[]) {
    const req = cost[key] ?? 0;
    if (req > 0) {
      state.resources[key] = Math.max(0, state.resources[key] - req);
    }
  }
  return true;
}

export function grantResource(state: GameState, id: ResourceId, amount: number): void {
  if (amount <= 0 || !Number.isFinite(amount)) return;
  state.resources[id] += amount;
  state.seasonEarned[id] += amount;
  state.lifetimeEarned[id] += amount;
}

export function getMirrorCost(state: GameState): ResourceCost {
  return { light: Math.round(10 * Math.pow(1.36, state.mirrorShards)) };
}

export function getHonedBasinCost(state: GameState): ResourceCost {
  return { light: Math.round(24 * Math.pow(1.62, state.honedBasins)) };
}

export function getDewCollectorCost(state: GameState): ResourceCost {
  return {
    light: Math.round(70 * Math.pow(1.48, state.dewCollectors)),
    dew: state.dewCollectors >= 2 ? Math.round(14 * Math.pow(1.42, state.dewCollectors - 2)) : undefined,
  };
}

export function getFloraCount(state: GameState, flora: FloraId): number {
  let count = 0;
  for (const tile of Object.values(state.hexes)) {
    if (tile.flora === flora) count++;
  }
  return count;
}

export function getFloraPlantCost(state: GameState, flora: FloraId): ResourceCost {
  const def = FLORA_DEFS[flora];
  const count = getFloraCount(state, flora);
  const seasonDiscount = SEASON_DEFS[state.seasonIndex % SEASON_DEFS.length].id === 'spring' ? 0.9 : 1;
  const mult = Math.pow(def.costScale, count) * seasonDiscount;
  const out: ResourceCost = {};
  for (const key of Object.keys(def.baseCost) as ResourceId[]) {
    const base = def.baseCost[key];
    if (base) out[key] = Math.max(1, Math.round(base * mult));
  }
  return out;
}

export function getTileUpgradeCost(state: GameState, tile: HexTileState): ResourceCost {
  if (!tile.flora) return {};
  const def = FLORA_DEFS[tile.flora];
  const seasonDiscount = SEASON_DEFS[state.seasonIndex % SEASON_DEFS.length].id === 'spring' ? 0.9 : 1;
  const mult = Math.pow(def.upgradeScale, tile.level) * 1.15 * seasonDiscount;
  const out: ResourceCost = {};
  for (const key of Object.keys(def.baseCost) as ResourceId[]) {
    const base = def.baseCost[key];
    if (base) out[key] = Math.max(1, Math.round(base * mult));
  }
  return out;
}

function angularDiff(a: number, b: number): number {
  let d = Math.abs(((a - b) % 360 + 540) % 360 - 180);
  if (d > 180) d = 360 - d;
  return d;
}

export function computeSnapshot(state: GameState): ComputedSnapshot {
  const activeSeason = SEASON_DEFS[state.seasonIndex % SEASON_DEFS.length];
  const outerRingUnlocked = hasBlueprint(state, 'outer_terrace') || hasConstellation(state, 'c_horizon');
  const aureliaUnlocked = hasConstellation(state, 'c_astrolabe');

  let maxLensSockets = 3;
  if (hasBlueprint(state, 'fourth_socket')) maxLensSockets += 1;
  if (hasConstellation(state, 'c_fifth_socket')) maxLensSockets += 1;

  // Unlocked flora
  const unlockedFlora: FloraId[] = [];
  if (state.chapter >= 2) {
    unlockedFlora.push('sunmoss', 'dewcup');
    if (hasBlueprint(state, 'bloom_graft')) unlockedFlora.push('amberbell');
  }
  if (state.chapter >= 3) {
    unlockedFlora.push('moonlily');
  }
  if (hasBlueprint(state, 'crystal_conduit')) {
    unlockedFlora.push('glassreed');
  }

  // Conjunction multipliers
  const gear = GEAR_MODES[state.gearMode];
  const conjMults = { light: 1, dew: 1, pollen: 1, aether: 1, glassreed: 1 };
  const hasAnyConj = state.conjunctions.length > 0;
  for (const c of state.conjunctions) {
    const pwr = gear.powerMult * (c.withAurelia ? 1.85 : 1);
    if (c.id === 'eclipse') {
      conjMults.dew *= 1 + 1.6 * pwr;
      conjMults.aether *= 1 + 1.8 * pwr;
    } else if (c.id === 'goldenHour') {
      conjMults.light *= 1 + 1.5 * pwr;
      conjMults.pollen *= 1 + 0.45 * pwr;
    } else if (c.id === 'tide') {
      conjMults.pollen *= 1 + 0.65 * pwr;
      conjMults.glassreed *= 1 + 1.4 * pwr;
    } else if (c.id === 'syzygy') {
      const m = 1 + 3.2 * pwr;
      conjMults.light *= m;
      conjMults.dew *= m;
      conjMults.pollen *= m;
      conjMults.aether *= m;
    }
  }

  // Global multipliers from Constellations, Seasons, Lenses, Blessings
  let globalAll = 1;
  if (activeSeason.id === 'equinox') globalAll *= 1.35;
  if (hasConstellation(state, 'c_eternal') && state.seasonsCompleted > 0) {
    globalAll *= Math.pow(1.45, state.seasonsCompleted);
  }
  if (hasLens(state, 'prismatic_core') && state.syzygyCountSeason > 0) {
    globalAll *= 1 + 0.15 * state.syzygyCountSeason;
  }

  const floraGlobalMult = (hasConstellation(state, 'c_vessel') ? 1.6 : 1) * globalAll;
  const sproutMult = hasConstellation(state, 'c_sprout') ? 2.0 : 1.0;

  let blessingLight = 1;
  let blessingDew = 1;
  let blessingAether = 1;
  if (state.blessing) {
    if (state.blessing.effect === 'dewSurge') {
      blessingDew *= 1.75;
      blessingLight *= 1.35;
    } else if (state.blessing.effect === 'lightSurge') {
      blessingLight *= 1.8;
    } else if (state.blessing.effect === 'aetherSurge') {
      blessingAether *= 1.7;
    }
  }

  const crucibleMult =
    hasLens(state, 'amber_crucible') && state.amberCrucibleStacks > 0
      ? 1 + 0.35 * state.amberCrucibleStacks
      : 1;

  const tidalDewBonus = hasLens(state, 'tidal_clockwork') && hasAnyConj ? 1.35 : 1;
  const refractionOn = hasLens(state, 'refraction_prism');
  const nocturneOn = hasLens(state, 'nocturne_glass');
  const mosaicOn = hasLens(state, 'symbiosis_lens');

  const seasonLightMult = activeSeason.id === 'summer' ? 1.25 : 1;
  const seasonDewMult = activeSeason.id === 'spring' ? 1.3 : 1;
  const seasonPollenMult = activeSeason.id === 'autumn' ? 1.5 : 1;
  const seasonAetherMult = activeSeason.id === 'winter' && hasAnyConj ? 1.65 : 1;
  const sunmossWarmthStrength = activeSeason.id === 'summer' ? 0.5 : 0.35;

  const allTiles = Object.values(state.hexes);
  const activeTiles = allTiles.filter((t) => outerRingUnlocked || t.ring <= 1);

  const tileStats: Record<string, TileComputed> = {};

  // Pass 1: compute direct production for non-glassreed flora
  for (const tile of activeTiles) {
    const empty: TileComputed = {
      key: tile.key,
      rates: emptyResources(),
      bloomSpeed: 0,
      pollenYield: 0,
      synergyBonus: 1,
      synergyLinks: [],
      synergyNotes: [],
    };
    if (!tile.flora || tile.level <= 0) {
      tileStats[tile.key] = empty;
      continue;
    }

    const neighbors: HexTileState[] = [];
    for (const [dq, dr] of HEX_DIRS) {
      const n = state.hexes[hexKey(tile.q + dq, tile.r + dr)];
      if (n && (outerRingUnlocked || n.ring <= 1) && n.flora) {
        neighbors.push(n);
      }
    }

    // Ring-2 Sunmoss warmth if Refraction Prism is socketed
    let ring2Sunmoss = 0;
    if (refractionOn) {
      for (const other of activeTiles) {
        if (other.key === tile.key || !other.flora) continue;
        if (hexDistance(tile.q, tile.r, other.q, other.r) === 2) {
          const isWarmSource = other.flora === 'sunmoss' || (nocturneOn && other.flora === 'moonlily');
          if (isWarmSource) ring2Sunmoss++;
        }
      }
    }

    let sunNeighborCount = 0;
    let dewNeighborCount = 0;
    let glassreedNeighbors = 0;
    const uniqueSpecies = new Set<FloraId>();

    for (const n of neighbors) {
      if (!n.flora) continue;
      uniqueSpecies.add(n.flora);
      if (n.flora === 'sunmoss') sunNeighborCount++;
      if (n.flora === 'dewcup') dewNeighborCount++;
      if (n.flora === 'moonlily' && nocturneOn) {
        sunNeighborCount++;
        dewNeighborCount++;
      }
      if (n.flora === 'glassreed') glassreedNeighbors++;
    }

    const levelScale = tile.level * Math.pow(1.18, Math.max(0, tile.level - 1));
    const soilMult = 1 + tile.fertility;
    let synergy = soilMult;
    const links: string[] = [];
    const notes: string[] = [];

    if (tile.fertility > 0.01) {
      notes.push(`Rich soil +${Math.round(tile.fertility * 100)}%`);
    }

    // Sunmoss warmth applies to all adjacent plants
    if (sunNeighborCount > 0) {
      const bonus = sunNeighborCount * sunmossWarmthStrength;
      synergy *= 1 + bonus;
      notes.push(`Warmth +${Math.round(bonus * 100)}%`);
      for (const n of neighbors) {
        if (n.flora === 'sunmoss' || (n.flora === 'moonlily' && nocturneOn)) links.push(n.key);
      }
    }
    if (ring2Sunmoss > 0) {
      const bonus = ring2Sunmoss * sunmossWarmthStrength * 0.55;
      synergy *= 1 + bonus;
      notes.push(`Refracted warmth +${Math.round(bonus * 100)}%`);
    }

    // Glassreed neighbor harmony
    if (glassreedNeighbors > 0) {
      const bonus = glassreedNeighbors * 0.25;
      synergy *= 1 + bonus;
      notes.push(`Glassreed harmony +${Math.round(bonus * 100)}%`);
      for (const n of neighbors) {
        if (n.flora === 'glassreed') links.push(n.key);
      }
    }

    // Mosaic Lens
    if (mosaicOn && uniqueSpecies.size > 0) {
      const bonus = uniqueSpecies.size * 0.28;
      synergy *= 1 + bonus;
      notes.push(`Mosaic +${Math.round(bonus * 100)}%`);
    }

    // Flora-specific synergies & base rates
    if (tile.flora === 'sunmoss') {
      if (dewNeighborCount > 0) {
        const coolBonus = dewNeighborCount * 0.25;
        synergy *= 1 + coolBonus;
        notes.push(`Mist cooling +${Math.round(coolBonus * 100)}%`);
        for (const n of neighbors) {
          if (n.flora === 'dewcup' || (n.flora === 'moonlily' && nocturneOn)) links.push(n.key);
        }
      }
      empty.rates.light =
        3.4 *
        levelScale *
        synergy *
        floraGlobalMult *
        sproutMult *
        seasonLightMult *
        conjMults.light *
        blessingLight *
        crucibleMult;
    } else if (tile.flora === 'dewcup') {
      if (sunNeighborCount > 0) {
        const extraDew = sunNeighborCount * 0.2; // stacks on top of warmth for strong mutual pair
        synergy *= 1 + extraDew;
      }
      empty.rates.dew =
        1.25 *
        levelScale *
        synergy *
        floraGlobalMult *
        sproutMult *
        seasonDewMult *
        conjMults.dew *
        blessingDew *
        crucibleMult *
        tidalDewBonus;
    } else if (tile.flora === 'amberbell') {
      let dewBoost = 1;
      if (dewNeighborCount > 0) {
        dewBoost += dewNeighborCount * 0.45;
        notes.push(`Dew nourishment +${Math.round(dewNeighborCount * 45)}%`);
        for (const n of neighbors) {
          if (n.flora === 'dewcup' || (n.flora === 'moonlily' && nocturneOn)) links.push(n.key);
        }
      }
      const totalSyn = synergy * dewBoost;
      synergy = totalSyn;
      empty.rates.light =
        0.9 * levelScale * totalSyn * floraGlobalMult * seasonLightMult * conjMults.light * blessingLight;
      empty.bloomSpeed = (1 / 18) * (1 + dewNeighborCount * 0.32) * (hasAnyConj ? 1.25 : 1);
      empty.pollenYield =
        6.5 *
        levelScale *
        totalSyn *
        floraGlobalMult *
        seasonPollenMult *
        conjMults.pollen *
        (hasLens(state, 'breeze_chime') ? 1.25 : 1);
    } else if (tile.flora === 'moonlily') {
      if (uniqueSpecies.size > 0) {
        const divBonus = uniqueSpecies.size * 0.45;
        synergy *= 1 + divBonus;
        notes.push(`Petal variety +${Math.round(divBonus * 100)}%`);
        for (const n of neighbors) links.push(n.key);
      }
      const conjSurge = hasAnyConj ? 2.4 : 1.0;
      if (hasAnyConj) notes.push('Celestial Surge ×2.4');
      const nocturneBoost = nocturneOn ? 1.55 : 1.0;
      empty.rates.aether =
        0.58 *
        levelScale *
        synergy *
        conjSurge *
        nocturneBoost *
        floraGlobalMult *
        seasonAetherMult *
        conjMults.aether *
        blessingAether;
      empty.rates.dew =
        1.8 * levelScale * synergy * floraGlobalMult * seasonDewMult * conjMults.dew * blessingDew * tidalDewBonus;
    } else if (tile.flora === 'glassreed') {
      // Base aether; neighbor echoes are summed in Pass 2
      empty.rates.aether =
        0.42 *
        levelScale *
        synergy *
        floraGlobalMult *
        seasonAetherMult *
        conjMults.aether *
        conjMults.glassreed *
        blessingAether;
    }

    empty.synergyBonus = synergy;
    empty.synergyLinks = Array.from(new Set(links));
    empty.synergyNotes = notes;
    tileStats[tile.key] = empty;
  }

  // Pass 2: Glassreed resonance echoes adjacent non-glassreed flora
  for (const tile of activeTiles) {
    if (tile.flora !== 'glassreed' || tile.level <= 0) continue;
    const stat = tileStats[tile.key];
    const echoRatio = (0.38 + (tile.level - 1) * 0.08) * conjMults.glassreed;
    let echoedCount = 0;
    for (const [dq, dr] of HEX_DIRS) {
      const nKey = hexKey(tile.q + dq, tile.r + dr);
      const nTile = state.hexes[nKey];
      const nStat = tileStats[nKey];
      if (!nTile || !nStat || !nTile.flora || nTile.flora === 'glassreed') continue;
      echoedCount++;
      stat.synergyLinks.push(nKey);
      stat.rates.light += nStat.rates.light * echoRatio;
      stat.rates.dew += nStat.rates.dew * echoRatio;
      stat.rates.aether += nStat.rates.aether * echoRatio;
      if (nStat.pollenYield > 0 && nStat.bloomSpeed > 0) {
        stat.rates.pollen += nStat.pollenYield * nStat.bloomSpeed * echoRatio;
      }
    }
    if (echoedCount > 0) {
      stat.synergyLinks = Array.from(new Set(stat.synergyLinks));
      stat.synergyNotes.push(`Echoing ${echoedCount} neighbors (${Math.round(echoRatio * 100)}%)`);
      stat.synergyBonus *= 1 + echoedCount * 0.35;
    }
  }

  // Basin & Terrace base rates
  const honedMult = 1 + state.honedBasins * 0.16;
  const baseLightFromMirrors =
    state.mirrorShards *
    1.45 *
    honedMult *
    globalAll *
    sproutMult *
    seasonLightMult *
    conjMults.light *
    blessingLight *
    crucibleMult;

  const baseDewFromCollectors =
    state.dewCollectors *
    0.75 *
    honedMult *
    globalAll *
    sproutMult *
    seasonDewMult *
    conjMults.dew *
    blessingDew *
    crucibleMult *
    tidalDewBonus;

  const focusRate =
    (3.2 + state.honedBasins * 2.6 + state.mirrorShards * 0.35) *
    globalAll *
    sproutMult *
    seasonLightMult *
    conjMults.light *
    blessingLight *
    crucibleMult;

  const tapGain = focusRate * 0.55;

  const totalRates = emptyResources();
  totalRates.light += baseLightFromMirrors + (hasLens(state, 'solar_condenser') ? focusRate : 0);
  totalRates.dew += baseDewFromCollectors;

  for (const stat of Object.values(tileStats)) {
    totalRates.light += stat.rates.light;
    totalRates.dew += stat.rates.dew;
    totalRates.pollen += stat.rates.pollen;
    totalRates.aether += stat.rates.aether;
  }

  // Nudge cost
  const harmonicDiscount = hasLens(state, 'harmonic_pendulum') ? 0.45 : 1;
  const nudgeCostDew = Math.max(
    8,
    Math.round((16 + state.nudgeHeat * 14) * harmonicDiscount)
  );

  // Starlight calculation for Turning the Season (~6-10 on first Solstice, ~18-28 after long idle)
  const aetherScore = Math.pow(Math.max(0, state.seasonEarned.aether) / 2800, 0.28) * 3.8;
  const lightScore = Math.pow(Math.max(0, state.seasonEarned.light) / 80000, 0.24) * 1.9;
  const syzygyScore = Math.min(5, state.syzygyCountSeason * 0.45);
  const winterStarBonus = activeSeason.id === 'winter' ? 1.35 : 1;
  const rawStarlight = Math.floor((aetherScore + lightScore + syzygyScore) * winterStarBonus);
  const canTurnSeason = hasBlueprint(state, 'solstice_seal') && rawStarlight >= 2;

  return {
    rates: totalRates,
    focusRate,
    tapGain,
    maxLensSockets,
    outerRingUnlocked,
    aureliaUnlocked,
    tileStats,
    activeSeason,
    conjunctionMultipliers: conjMults,
    nextSeasonStarlight: Math.max(0, rawStarlight),
    canTurnSeason,
    nudgeCostDew,
    unlockedFlora,
  };
}

export function harvestAmberbell(
  state: GameState,
  key: string,
  snap: ComputedSnapshot,
  auto: boolean,
  events: GameEvent[]
): number {
  const tile = state.hexes[key];
  const stat = snap.tileStats[key];
  if (!tile || tile.flora !== 'amberbell' || !stat || tile.bloomProgress < 1) return 0;

  const pollen = stat.pollenYield;
  tile.bloomProgress = 0;
  grantResource(state, 'pollen', pollen);

  // Amber Crucible lens stacks
  if (hasLens(state, 'amber_crucible')) {
    state.amberCrucibleStacks = Math.min(3, state.amberCrucibleStacks + 1);
    state.amberCrucibleTimer = 14;
  }

  // Autumn season trait: Falling Pollen gently enriches adjacent soil
  if (snap.activeSeason.id === 'autumn') {
    for (const [dq, dr] of HEX_DIRS) {
      const n = state.hexes[hexKey(tile.q + dq, tile.r + dr)];
      if (n && n.flora && n.fertility < 0.75) {
        n.fertility = Math.min(0.75, n.fertility + 0.025);
      }
    }
  }

  events.push({ type: 'bloomHarvest', key, pollen, auto });
  return pollen;
}

function triggerConjunction(
  state: GameState,
  snap: ComputedSnapshot,
  id: ConjunctionId,
  withAurelia: boolean,
  events: GameEvent[]
): void {
  const def = CONJUNCTION_DEFS[id];
  const gear = GEAR_MODES[state.gearMode];
  const tidalExt = hasLens(state, 'tidal_clockwork') ? 1.65 : 1;
  const duration = def.baseDuration * gear.durationMult * tidalExt;

  const existing = state.conjunctions.find((c) => c.id === id);
  if (existing) {
    existing.remaining = Math.max(existing.remaining, duration);
    existing.duration = Math.max(existing.duration, duration);
    existing.withAurelia = existing.withAurelia || withAurelia;
  } else {
    state.conjunctions.push({ id, remaining: duration, duration, withAurelia });
  }

  const aureliaBoost = withAurelia ? 1.85 : 1;

  // Immediate cohesive payoffs
  if (id === 'eclipse') {
    const burst = Math.max(4, (snap.rates.aether * 10 + 4.5) * aureliaBoost);
    grantResource(state, 'aether', burst);
  } else if (id === 'goldenHour') {
    for (const tile of Object.values(state.hexes)) {
      if (tile.flora === 'amberbell') {
        tile.bloomProgress = Math.min(1, tile.bloomProgress + 0.55 * aureliaBoost);
      }
    }
  } else if (id === 'tide') {
    for (const tile of Object.values(state.hexes)) {
      if (tile.flora === 'amberbell' && tile.bloomProgress >= 0.85) {
        tile.bloomProgress = 1;
        harvestAmberbell(state, tile.key, snap, true, events);
      }
    }
  } else if (id === 'syzygy') {
    state.syzygyCountSeason += 1;
    state.syzygyCountTotal += 1;
    const starGain = (hasLens(state, 'prismatic_core') ? 2 : 1) * (withAurelia ? 2 : 1);
    grantResource(state, 'starlight', starGain);
    grantResource(state, 'aether', Math.max(18, snap.rates.aether * 22 * aureliaBoost));
    addJournal(
      state,
      'Triple Syzygy',
      `Sol, Luna, and Vesper aligned in hushed harmony, condensing ${starGain} Starlight.`
    );
  }

  events.push({ type: 'conjunction', id, withAurelia });
}

function spawnQuietVisitor(state: GameState, events: GameEvent[]): void {
  const pool = VISITOR_TEMPLATES.filter((v) => v.minChapter <= state.chapter);
  if (pool.length === 0) return;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  const visitor: QuietVisitor = {
    id: `v_${Date.now()}`,
    kind: picked.kind,
    title: picked.title,
    story: picked.story,
    x: 0.22 + Math.random() * 0.56,
    y: 0.26 + Math.random() * 0.42,
    remaining: 48,
    duration: 48,
    choices: picked.choices,
  };
  state.visitor = visitor;
  events.push({ type: 'visitorArrived', title: visitor.title });
}

export function tickSimulation(
  state: GameState,
  dt: number,
  isFocusing: boolean,
  isOffline = false
): { snap: ComputedSnapshot; events: GameEvent[] } {
  const clampedDt = Math.max(0, Math.min(dt, 10));
  const events: GameEvent[] = [];
  const snap = computeSnapshot(state);

  state.playSeconds += clampedDt;
  state.lastTickAt = Date.now();

  // 1. Passive resource production
  grantResource(state, 'light', snap.rates.light * clampedDt);
  grantResource(state, 'dew', snap.rates.dew * clampedDt);
  grantResource(state, 'pollen', snap.rates.pollen * clampedDt);
  grantResource(state, 'aether', snap.rates.aether * clampedDt);

  if (isFocusing && !hasLens(state, 'solar_condenser')) {
    grantResource(state, 'light', snap.focusRate * clampedDt);
  }

  // 2. Amberbell blooms & Breeze Chime auto-harvest
  const autoHarvest = hasLens(state, 'breeze_chime') || state.conjunctions.some((c) => c.id === 'tide');
  for (const tile of Object.values(state.hexes)) {
    if (tile.flora !== 'amberbell') continue;
    const stat = snap.tileStats[tile.key];
    if (!stat) continue;
    if (tile.bloomProgress < 1) {
      tile.bloomProgress = Math.min(1, tile.bloomProgress + stat.bloomSpeed * clampedDt);
    }
    if (tile.bloomProgress >= 1 && autoHarvest) {
      harvestAmberbell(state, tile.key, snap, true, events);
    }
  }

  // Decay Amber Crucible timer
  if (state.amberCrucibleTimer > 0) {
    state.amberCrucibleTimer = Math.max(0, state.amberCrucibleTimer - clampedDt);
    if (state.amberCrucibleTimer === 0) state.amberCrucibleStacks = 0;
  }

  // 3. Brass Orrery rotation & Conjunctions
  if (state.chapter >= 3) {
    const gear = GEAR_MODES[state.gearMode];
    const seasonSpeed = snap.activeSeason.id === 'winter' ? 0.85 : 1;
    const summerSolBoost = snap.activeSeason.id === 'summer' ? 1.2 : 1;
    const blessingSpeed = state.blessing?.effect === 'swiftOrrery' ? 1.65 : 1;
    const speedGlobal = gear.speedMult * seasonSpeed * blessingSpeed;

    const ringIds: RingId[] = snap.aureliaUnlocked
      ? ['sol', 'luna', 'vesper', 'aurelia']
      : ['sol', 'luna', 'vesper'];

    for (const rId of ringIds) {
      const def = RING_DEFS[rId];
      const degPerSec = (360 / def.periodSec) * speedGlobal * (rId === 'sol' ? summerSolBoost : 1);
      state.rings[rId].angle = (state.rings[rId].angle + degPerSec * clampedDt) % 360;
    }

    // Resonant Drift gently pulls Luna toward Sol when within 45 deg
    if (gear.driftPull > 0) {
      const diffSL = ((state.rings.sol.angle - state.rings.luna.angle + 540) % 360) - 180;
      if (Math.abs(diffSL) > 4 && Math.abs(diffSL) < 60) {
        state.rings.luna.angle = (state.rings.luna.angle + Math.sign(diffSL) * gear.driftPull * clampedDt + 360) % 360;
      }
    }

    // Brass Automaton auto-nudge
    if (hasBlueprint(state, 'brass_automaton')) {
      state.automatonTimer -= clampedDt;
      if (state.automatonTimer <= 0) {
        state.automatonTimer = 26;
        // Nudge Luna or Vesper slightly closer to Sol
        const target = state.rings.sol.angle;
        const dLuna = ((target - state.rings.luna.angle + 540) % 360) - 180;
        const dVesp = ((target - state.rings.vesper.angle + 540) % 360) - 180;
        const pick: RingId = Math.abs(dLuna) >= Math.abs(dVesp) ? 'luna' : 'vesper';
        const delta = pick === 'luna' ? dLuna : dVesp;
        const step = Math.sign(delta) * Math.min(Math.abs(delta), 22);
        state.rings[pick].angle = (state.rings[pick].angle + step + 360) % 360;
      }
    }

    // Decay pair cooldowns & nudge heat
    const heatDecay = hasLens(state, 'harmonic_pendulum') ? 0.14 : 0.07;
    state.nudgeHeat = Math.max(0, state.nudgeHeat - heatDecay * clampedDt);
    for (const k of Object.keys(state.pairCooldowns)) {
      state.pairCooldowns[k] = Math.max(0, state.pairCooldowns[k] - clampedDt);
    }

    // Active conjunction timers
    for (const c of state.conjunctions) {
      c.remaining -= clampedDt;
    }
    state.conjunctions = state.conjunctions.filter((c) => c.remaining > 0);

    // Detect alignments
    const windowDeg = snap.activeSeason.id === 'equinox' ? 16 : 12.5;
    const dSL = angularDiff(state.rings.sol.angle, state.rings.luna.angle);
    const dSV = angularDiff(state.rings.sol.angle, state.rings.vesper.angle);
    const dLV = angularDiff(state.rings.luna.angle, state.rings.vesper.angle);
    const aureliaNear =
      snap.aureliaUnlocked &&
      (angularDiff(state.rings.aurelia.angle, state.rings.sol.angle) < 22 ||
        angularDiff(state.rings.aurelia.angle, state.rings.luna.angle) < 22);

    // Triple Syzygy check first
    if (dSL < windowDeg + 7 && dSV < windowDeg + 7 && dLV < windowDeg + 7 && (state.pairCooldowns.syzygy ?? 0) <= 0) {
      state.pairCooldowns.syzygy = 30;
      state.pairCooldowns.eclipse = Math.max(state.pairCooldowns.eclipse ?? 0, 14);
      state.pairCooldowns.goldenHour = Math.max(state.pairCooldowns.goldenHour ?? 0, 14);
      state.pairCooldowns.tide = Math.max(state.pairCooldowns.tide ?? 0, 14);
      triggerConjunction(state, snap, 'syzygy', aureliaNear, events);
    } else {
      if (dSL < windowDeg && (state.pairCooldowns.eclipse ?? 0) <= 0) {
        state.pairCooldowns.eclipse = 16;
        triggerConjunction(state, snap, 'eclipse', aureliaNear, events);
      }
      if (dSV < windowDeg && (state.pairCooldowns.goldenHour ?? 0) <= 0) {
        state.pairCooldowns.goldenHour = 18;
        triggerConjunction(state, snap, 'goldenHour', aureliaNear, events);
      }
      if (dLV < windowDeg && (state.pairCooldowns.tide ?? 0) <= 0) {
        state.pairCooldowns.tide = 20;
        triggerConjunction(state, snap, 'tide', aureliaNear, events);
      }
    }
  }

  // 4. Blessings & Quiet Visitors (online only)
  if (state.blessing) {
    state.blessing.remaining -= clampedDt;
    if (state.blessing.remaining <= 0) state.blessing = null;
  }

  if (!isOffline) {
    if (state.visitor) {
      state.visitor.remaining -= clampedDt;
      if (state.visitor.remaining <= 0) {
        state.visitor = null;
        state.visitorCooldown = 70 + Math.random() * 45;
      }
    } else if (state.playSeconds > 28) {
      state.visitorCooldown -= clampedDt;
      if (state.visitorCooldown <= 0) {
        spawnQuietVisitor(state, events);
      }
    }
  }

  // 5. Check Orders / Milestones
  for (const ord of ORDER_DEFS) {
    if (!state.completedOrders.includes(ord.id) && ord.check(state, snap)) {
      state.completedOrders.push(ord.id);
      events.push({ type: 'orderComplete', id: ord.id, title: ord.title });
    }
  }

  return { snap, events };
}

// --- Player Actions ---

export function pulseSunstone(state: GameState): { gained: number; event: GameEvent } {
  const snap = computeSnapshot(state);
  grantResource(state, 'light', snap.tapGain);
  return { gained: snap.tapGain, event: { type: 'focusPulse', amount: snap.tapGain } };
}

export function buyMirrorShard(state: GameState): boolean {
  if (!spendCost(state, getMirrorCost(state))) return false;
  state.mirrorShards += 1;
  return true;
}

export function buyHonedBasin(state: GameState): boolean {
  if (!spendCost(state, getHonedBasinCost(state))) return false;
  state.honedBasins += 1;
  return true;
}

export function buyDewCollector(state: GameState): boolean {
  if (state.chapter < 2) return false;
  if (!spendCost(state, getDewCollectorCost(state))) return false;
  state.dewCollectors += 1;
  return true;
}

export function purchaseBlueprint(state: GameState, bpId: string): GameEvent | null {
  if (hasBlueprint(state, bpId)) return null;
  const def = BLUEPRINT_DEFS.find((b) => b.id === bpId);
  if (!def) return null;
  if (def.requires && !def.requires.every((r) => hasBlueprint(state, r))) return null;
  if (!spendCost(state, def.cost)) return null;

  state.blueprints.push(bpId);

  const ensureTab = (tab: TabId) => {
    if (!state.unlockedTabs.includes(tab)) state.unlockedTabs.push(tab);
  };

  if (bpId === 'glass_canopy') {
    state.chapter = Math.max(state.chapter, 2);
    ensureTab('garden');
    addJournal(state, 'The Glass Canopy', 'Warm arched panes now shelter a seven-hex botanical bed. Dew begins to gather.');
    return { type: 'chapterUnlock', chapter: 2, title: 'Chapter II · The Hex Garden' };
  }
  if (bpId === 'bloom_graft') {
    addJournal(state, 'Bloom Grafting', 'Amberbell cuttings take root — their chimes swell with golden pollen.');
  }
  if (bpId === 'brass_orrery') {
    state.chapter = Math.max(state.chapter, 3);
    ensureTab('orrery');
    addJournal(state, 'The Brass Orrery', 'Three counterweighted rings descend above the dome. Moonlilies awaken in their turning.');
    return { type: 'chapterUnlock', chapter: 3, title: 'Chapter III · The Brass Orrery' };
  }
  if (bpId === 'atelier_kiln') {
    state.chapter = Math.max(state.chapter, 4);
    ensureTab('atelier');
    addJournal(state, 'The Atelier Kiln', 'The glass hearth glows softly. Optical lenses can now reshape conservatory harmonies.');
    return { type: 'chapterUnlock', chapter: 4, title: 'Chapter IV · The Lens Atelier' };
  }
  if (bpId === 'outer_terrace') {
    addJournal(state, 'Outer Terrace Ring', 'Twelve outer limestone beds open around the inner circle, expanding the garden to nineteen hexes.');
  }
  if (bpId === 'crystal_conduit') {
    addJournal(state, 'Crystal Conduit', 'Hollow Glassreeds can now echo the warmth, mist, and shimmer of every neighboring plant.');
  }
  if (bpId === 'solstice_seal') {
    state.chapter = Math.max(state.chapter, 5);
    ensureTab('sky');
    addJournal(state, 'The Sky Oculus', 'The zenith aperture parts. You may now turn the Season and trace permanent constellations.');
    return { type: 'chapterUnlock', chapter: 5, title: 'Chapter V · The Turning Sky' };
  }
  return null;
}

export function plantFlora(state: GameState, key: string, flora: FloraId): boolean {
  const tile = state.hexes[key];
  const snap = computeSnapshot(state);
  if (!tile || tile.flora !== null) return false;
  if (tile.ring > 1 && !snap.outerRingUnlocked) return false;
  if (!snap.unlockedFlora.includes(flora)) return false;

  const cost = getFloraPlantCost(state, flora);
  if (!spendCost(state, cost)) return false;

  tile.flora = flora;
  tile.level = 1;
  tile.bloomProgress = 0;
  return true;
}

export function upgradeTile(state: GameState, key: string): boolean {
  const tile = state.hexes[key];
  if (!tile || !tile.flora) return false;
  const cost = getTileUpgradeCost(state, tile);
  if (!spendCost(state, cost)) return false;

  tile.level += 1;
  if (hasLens(state, 'terracotta_roots')) {
    tile.fertility = Math.min(1.8, tile.fertility + 0.14);
  }
  return true;
}

export function swapTiles(state: GameState, keyA: string, keyB: string): boolean {
  if (keyA === keyB) return false;
  const a = state.hexes[keyA];
  const b = state.hexes[keyB];
  const snap = computeSnapshot(state);
  if (!a || !b) return false;
  if ((a.ring > 1 || b.ring > 1) && !snap.outerRingUnlocked) return false;

  const tmpFlora = a.flora;
  const tmpLevel = a.level;
  const tmpBloom = a.bloomProgress;

  a.flora = b.flora;
  a.level = b.level;
  a.bloomProgress = b.bloomProgress;

  b.flora = tmpFlora;
  b.level = tmpLevel;
  b.bloomProgress = tmpBloom;
  return true;
}

export function uprootTile(state: GameState, key: string): boolean {
  const tile = state.hexes[key];
  if (!tile || !tile.flora) return false;
  // Refund 65% of base plant cost so experimenting feels welcoming
  const def = FLORA_DEFS[tile.flora];
  for (const res of Object.keys(def.baseCost) as ResourceId[]) {
    const base = def.baseCost[res];
    if (base) state.resources[res] += Math.round(base * 0.65);
  }
  tile.flora = null;
  tile.level = 0;
  tile.bloomProgress = 0;
  return true;
}

export function nudgeRing(state: GameState, ringId: RingId): boolean {
  const snap = computeSnapshot(state);
  if (state.chapter < 3) return false;
  if (ringId === 'aurelia' && !snap.aureliaUnlocked) return false;
  if (!spendCost(state, { dew: snap.nudgeCostDew })) return false;

  state.rings[ringId].angle = (state.rings[ringId].angle + 26) % 360;
  state.rings[ringId].nudgeCount += 1;
  state.nudgeHeat = Math.min(8, state.nudgeHeat + 1.15);
  return true;
}

export function setGearMode(state: GameState, mode: GearModeId): void {
  state.gearMode = mode;
}

export function craftLens(state: GameState, lensId: string): boolean {
  if (state.craftedLenses.includes(lensId)) return false;
  const def = LENS_DEFS.find((l) => l.id === lensId);
  if (!def) return false;
  if (!spendCost(state, def.cost)) return false;

  state.craftedLenses.push(lensId);
  const snap = computeSnapshot(state);
  if (state.socketedLenses.length < snap.maxLensSockets) {
    state.socketedLenses.push(lensId);
  }
  return true;
}

export function toggleSocketLens(state: GameState, lensId: string): boolean {
  if (!state.craftedLenses.includes(lensId)) return false;
  const idx = state.socketedLenses.indexOf(lensId);
  if (idx >= 0) {
    state.socketedLenses.splice(idx, 1);
    return true;
  }
  const snap = computeSnapshot(state);
  if (state.socketedLenses.length >= snap.maxLensSockets) return false;
  state.socketedLenses.push(lensId);
  return true;
}

export function claimOrder(state: GameState, orderId: string): boolean {
  if (!state.completedOrders.includes(orderId) || state.claimedOrders.includes(orderId)) return false;
  const def = ORDER_DEFS.find((o) => o.id === orderId);
  if (!def) return false;
  state.claimedOrders.push(orderId);
  for (const res of Object.keys(def.reward) as ResourceId[]) {
    const amt = def.reward[res];
    if (amt) grantResource(state, res, amt);
  }
  return true;
}

export function resolveVisitorChoice(state: GameState, choiceIndex: number): string | null {
  const v = state.visitor;
  if (!v) return null;
  const choice = v.choices[choiceIndex];
  if (!choice) return null;

  const snap = computeSnapshot(state);
  let feedback = '';

  if (choice.action === 'giftLightDew') {
    const lGain = Math.max(28, snap.rates.light * 28);
    const dGain = state.chapter >= 2 ? Math.max(12, snap.rates.dew * 28) : 0;
    grantResource(state, 'light', lGain);
    if (dGain > 0) grantResource(state, 'dew', dGain);
    feedback = dGain > 0 ? `Gathered +${Math.round(lGain)} Light & +${Math.round(dGain)} Dew` : `Gathered +${Math.round(lGain)} Light`;
  } else if (choice.action === 'giftPollenAether') {
    const pGain = Math.max(10, snap.rates.pollen * 35 + 8);
    const aGain = state.chapter >= 3 ? Math.max(8, snap.rates.aether * 30 + 6) : 0;
    grantResource(state, 'pollen', pGain);
    if (aGain > 0) grantResource(state, 'aether', aGain);
    feedback = aGain > 0 ? `Collected +${Math.round(pGain)} Pollen & +${Math.round(aGain)} Aether` : `Collected +${Math.round(pGain)} Pollen`;
  } else if (choice.action === 'bloomAll') {
    let count = 0;
    const evs: GameEvent[] = [];
    for (const tile of Object.values(state.hexes)) {
      if (tile.flora === 'amberbell') {
        tile.bloomProgress = 1;
        harvestAmberbell(state, tile.key, snap, false, evs);
        count++;
      }
    }
    const bonusPollen = Math.max(8, count * 6 + 6);
    grantResource(state, 'pollen', bonusPollen);
    feedback = count > 0 ? `Ripened ${count} Amberbells (+${Math.round(bonusPollen)} bonus Pollen)` : `Gathered +${Math.round(bonusPollen)} Pollen`;
  } else if (choice.action === 'blessingDew') {
    state.blessing = {
      id: 'b_dew',
      title: 'Hillside Mist',
      description: '+75% Dew · +35% Sunlight',
      remaining: 75,
      duration: 75,
      effect: 'dewSurge',
    };
    feedback = 'Hillside Mist settles over the terrace (75s)';
  } else if (choice.action === 'blessingOrrery') {
    state.blessing = {
      id: 'b_orrery',
      title: 'Brass Resonance',
      description: '+65% Orrery turning speed',
      remaining: 75,
      duration: 75,
      effect: 'swiftOrrery',
    };
    feedback = 'The Orrery hums swiftly (75s)';
  } else if (choice.action === 'blessingAether') {
    state.blessing = {
      id: 'b_aether',
      title: 'Lucid Ratio',
      description: '+70% Aether distillation',
      remaining: 75,
      duration: 75,
      effect: 'aetherSurge',
    };
    feedback = 'Aether distills clearly (75s)';
  } else if (choice.action === 'nudgeAlign') {
    state.rings.luna.angle = (state.rings.sol.angle + 8) % 360;
    state.rings.vesper.angle = (state.rings.sol.angle - 10 + 360) % 360;
    feedback = 'The brass rings glide into near-alignment!';
  }

  state.visitor = null;
  state.visitorCooldown = 78 + Math.random() * 45;
  return feedback;
}

export function buyConstellation(state: GameState, cId: string): boolean {
  if (hasConstellation(state, cId)) return false;
  const def = CONSTELLATION_DEFS.find((c) => c.id === cId);
  if (!def) return false;
  if (def.requires && !def.requires.every((r) => hasConstellation(state, r))) return false;
  if (!spendCost(state, { starlight: def.cost })) return false;

  state.constellations.push(cId);
  addJournal(state, `Charted ${def.name}`, def.description);
  return true;
}

export function turnSeason(state: GameState): GameEvent | null {
  const snap = computeSnapshot(state);
  if (!snap.canTurnSeason) return null;

  const earned = snap.nextSeasonStarlight;
  grantResource(state, 'starlight', earned);
  state.seasonsCompleted += 1;
  state.seasonIndex = (state.seasonIndex + 1) % SEASON_DEFS.length;
  const nextSeason = SEASON_DEFS[state.seasonIndex];

  // Reset seasonal resources & terrace
  state.resources.light = 0;
  state.resources.dew = 0;
  state.resources.pollen = 0;
  state.resources.aether = 0;
  state.seasonEarned = emptyResources();

  state.mirrorShards = 0;
  state.honedBasins = 0;
  state.dewCollectors = 0;
  state.hexes = createInitialHexes();
  state.amberCrucibleStacks = 0;
  state.amberCrucibleTimer = 0;
  state.conjunctions = [];
  state.pairCooldowns = {};
  state.syzygyCountSeason = 0;
  state.nudgeHeat = 0;
  state.blessing = null;

  // Keep Lenses if Glass Keeper charted
  if (!hasConstellation(state, 'c_keeper')) {
    state.craftedLenses = [];
    state.socketedLenses = [];
  }

  // Carry over Constellation starter blueprints
  const startBlueprints: string[] = ['solstice_seal']; // Sky remains accessible!
  let startChapter = 1;
  const startTabs: TabId[] = ['terrace', 'sky'];

  if (hasConstellation(state, 'c_sprout')) {
    startBlueprints.push('glass_canopy');
    startChapter = Math.max(startChapter, 2);
    startTabs.push('garden');
  }
  if (hasConstellation(state, 'c_sundial')) {
    if (!startBlueprints.includes('glass_canopy')) startBlueprints.push('glass_canopy');
    startBlueprints.push('bloom_graft', 'brass_orrery');
    startChapter = Math.max(startChapter, 3);
    if (!startTabs.includes('garden')) startTabs.push('garden');
    startTabs.push('orrery');
  }
  if (hasConstellation(state, 'c_horizon')) {
    if (!startBlueprints.includes('glass_canopy')) startBlueprints.push('glass_canopy');
    if (!startBlueprints.includes('bloom_graft')) startBlueprints.push('bloom_graft');
    if (!startBlueprints.includes('brass_orrery')) startBlueprints.push('brass_orrery');
    startBlueprints.push('atelier_kiln', 'outer_terrace');
    startChapter = Math.max(startChapter, 4);
    if (!startTabs.includes('garden')) startTabs.push('garden');
    if (!startTabs.includes('orrery')) startTabs.push('orrery');
    startTabs.push('atelier');
  }

  // Keep ordered tabs
  const orderedTabs: TabId[] = (['terrace', 'garden', 'orrery', 'atelier', 'sky'] as TabId[]).filter((t) =>
    startTabs.includes(t)
  );
  state.blueprints = startBlueprints;
  state.chapter = Math.max(startChapter, 1);
  state.unlockedTabs = orderedTabs;
  state.activeTab = orderedTabs.includes('garden') ? 'garden' : 'terrace';

  addJournal(
    state,
    `${nextSeason.name} — ${nextSeason.epithet}`,
    `The wheel turned, granting ${earned} Starlight. ${nextSeason.traitTitle}: ${nextSeason.traitDescription}`
  );

  return { type: 'seasonTurned', seasonName: `${nextSeason.name} (${nextSeason.epithet})`, starlightEarned: earned };
}

// --- Offline Progress & Persistence ---

export function simulateOffline(state: GameState, elapsedSec: number): OfflineSummary | null {
  if (elapsedSec < 20) return null;
  const maxOffline = hasConstellation(state, 'c_slumber') ? 24 * 3600 : 12 * 3600;
  const cappedSec = Math.min(elapsedSec, maxOffline);
  const efficiency = hasConstellation(state, 'c_slumber') ? 1.0 : 0.85;
  const effectiveSec = cappedSec * efficiency;

  const before = { ...state.resources };
  let conjunctionsTriggered = 0;
  let bloomsHarvested = 0;

  // Simulate in chunks of up to 8s (capped at 450 iterations, scale excess analytically)
  const stepDt = 6;
  const maxSteps = 320;
  const simTime = Math.min(effectiveSec, maxSteps * stepDt);
  const remainingAnalytical = Math.max(0, effectiveSec - simTime);

  const steps = Math.floor(simTime / stepDt);
  for (let i = 0; i < steps; i++) {
    const { events } = tickSimulation(state, stepDt, false, true);
    for (const ev of events) {
      if (ev.type === 'conjunction') conjunctionsTriggered++;
      if (ev.type === 'bloomHarvest') bloomsHarvested++;
    }
  }

  if (remainingAnalytical > 0) {
    const snap = computeSnapshot(state);
    grantResource(state, 'light', snap.rates.light * remainingAnalytical);
    grantResource(state, 'dew', snap.rates.dew * remainingAnalytical);
    grantResource(state, 'pollen', snap.rates.pollen * remainingAnalytical);
    grantResource(state, 'aether', snap.rates.aether * remainingAnalytical);
    if (hasLens(state, 'breeze_chime')) {
      for (const tile of Object.values(state.hexes)) {
        if (tile.flora === 'amberbell') {
          const st = snap.tileStats[tile.key];
          if (st && st.bloomSpeed > 0) {
            const harvests = Math.floor(st.bloomSpeed * remainingAnalytical);
            if (harvests > 0) {
              grantResource(state, 'pollen', st.pollenYield * harvests);
              bloomsHarvested += harvests;
            }
          }
        }
      }
    }
    state.playSeconds += remainingAnalytical;
  }

  const gained: Record<ResourceId, number> = {
    light: Math.max(0, state.resources.light - before.light),
    dew: Math.max(0, state.resources.dew - before.dew),
    pollen: Math.max(0, state.resources.pollen - before.pollen),
    aether: Math.max(0, state.resources.aether - before.aether),
    starlight: Math.max(0, state.resources.starlight - before.starlight),
  };

  const anyGain = Object.values(gained).some((v) => v > 0.5);
  if (!anyGain) return null;

  return {
    elapsedSec,
    cappedSec,
    gained,
    conjunctionsTriggered,
    bloomsHarvested,
  };
}

export function saveGame(state: GameState): void {
  try {
    state.lastTickAt = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadGame(): { state: GameState; offline: OfflineSummary | null } {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: createInitialState(), offline: null };
    const parsed = JSON.parse(raw) as Partial<GameState>;
    const base = createInitialState();
    const merged: GameState = {
      ...base,
      ...parsed,
      resources: { ...base.resources, ...(parsed.resources ?? {}) },
      seasonEarned: { ...base.seasonEarned, ...(parsed.seasonEarned ?? {}) },
      lifetimeEarned: { ...base.lifetimeEarned, ...(parsed.lifetimeEarned ?? {}) },
      hexes: { ...base.hexes, ...(parsed.hexes ?? {}) },
      rings: { ...base.rings, ...(parsed.rings ?? {}) },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
    };

    const elapsedSec = Math.max(0, (Date.now() - (merged.lastTickAt || Date.now())) / 1000);
    const offline = simulateOffline(merged, elapsedSec);
    merged.lastTickAt = Date.now();
    return { state: merged, offline };
  } catch {
    return { state: createInitialState(), offline: null };
  }
}

export function exportSaveString(state: GameState): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(state))));
}

export function importSaveString(encoded: string): GameState | null {
  try {
    const json = decodeURIComponent(escape(atob(encoded.trim())));
    const parsed = JSON.parse(json) as Partial<GameState>;
    if (!parsed || typeof parsed.version !== 'number') return null;
    const base = createInitialState();
    return {
      ...base,
      ...parsed,
      resources: { ...base.resources, ...(parsed.resources ?? {}) },
      seasonEarned: { ...base.seasonEarned, ...(parsed.seasonEarned ?? {}) },
      lifetimeEarned: { ...base.lifetimeEarned, ...(parsed.lifetimeEarned ?? {}) },
      hexes: { ...base.hexes, ...(parsed.hexes ?? {}) },
      rings: { ...base.rings, ...(parsed.rings ?? {}) },
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      lastTickAt: Date.now(),
    };
  } catch {
    return null;
  }
}
