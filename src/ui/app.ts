import { audio } from '../game/audio';
import {
  ALL_HEX_COORDS,
  BLUEPRINT_DEFS,
  CONJUNCTION_DEFS,
  CONSTELLATION_DEFS,
  FLORA_DEFS,
  FLORA_ORDER,
  GEAR_MODES,
  LENS_DEFS,
  ORDER_DEFS,
  RING_DEFS,
  SEASON_DEFS,
  hexKey,
} from '../game/data';
import {
  GameEvent,
  OfflineSummary,
  buyConstellation,
  buyDewCollector,
  buyHonedBasin,
  buyMirrorShard,
  canAfford,
  claimOrder,
  computeSnapshot,
  craftLens,
  createInitialState,
  exportSaveString,
  getDewCollectorCost,
  getFloraPlantCost,
  getHonedBasinCost,
  getMirrorCost,
  getTileUpgradeCost,
  harvestAmberbell,
  hasBlueprint,
  hasConstellation,
  importSaveString,
  loadGame,
  nudgeRing,
  plantFlora,
  pulseSunstone,
  purchaseBlueprint,
  resolveVisitorChoice,
  saveGame,
  setGearMode,
  swapTiles,
  tickSimulation,
  toggleSocketLens,
  turnSeason,
  upgradeTile,
  uprootTile,
} from '../game/engine';
import { RESOURCE_META, formatCost, formatDuration, formatNumber, formatRate } from '../game/format';
import { ComputedSnapshot, FloraId, GameState, GearModeId, ResourceId, RingId, TabId } from '../game/types';
import { UI_ICONS, floraSvgGlyph, tabIconSvg } from './icons';
import { ConservatoryCanvas } from './sceneCanvas';

type OverlayKind = null | 'visitor' | 'journal' | 'settings' | 'offline' | 'seasonConfirm';

const TAB_LABELS: Record<TabId, string> = {
  terrace: 'Terrace',
  garden: 'Garden',
  orrery: 'Orrery',
  atelier: 'Atelier',
  sky: 'Sky',
};

export class SolariumApp {
  private root: HTMLElement;
  private state: GameState;
  private snap: ComputedSnapshot;
  private canvasCtrl!: ConservatoryCanvas;

  private isFocusing = false;
  private selectedHexKey = '0,0';
  private swapSourceKey: string | null = null;
  private selectedStarId: string | null = 'c_sprout';
  private overlay: OverlayKind = null;
  private offlineSummary: OfflineSummary | null = null;
  private toastTimeout: number | null = null;
  private lastFrameTime = performance.now();
  private liveAccum = 0;
  private saveAccum = 0;

  // Cached DOM refs
  private seasonChipEl!: HTMLElement;
  private journalDotEl!: HTMLElement;
  private themeBtnEl!: HTMLButtonElement;
  private overlayBadgesEl!: HTMLElement;
  private toastEl!: HTMLElement;
  private resourceBarEl!: HTMLElement;
  private workspaceEl!: HTMLElement;
  private tabBarEl!: HTMLElement;
  private modalRootEl!: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    const loaded = loadGame();
    this.state = loaded.state;
    this.offlineSummary = loaded.offline;
    if (this.offlineSummary) {
      this.overlay = 'offline';
    }
    this.snap = computeSnapshot(this.state);

    this.applyTheme();
    audio.setOptions(this.state.settings.soundEnabled, this.state.settings.hapticsEnabled);
    this.buildShell();
    this.renderAll();

    window.addEventListener('resize', () => this.canvasCtrl.resize());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.isFocusing = false;
        saveGame(this.state);
      } else {
        // Catch up if mobile browser paused RAF while backgrounded
        const elapsed = (Date.now() - this.state.lastTickAt) / 1000;
        if (elapsed > 2) {
          this.state.lastTickAt = Date.now();
          const { snap, events } = tickSimulation(this.state, Math.min(elapsed, 10), false);
          this.snap = snap;
          this.handleEvents(events);
          this.renderAll();
        }
      }
    });
    window.addEventListener('pagehide', () => saveGame(this.state));

    requestAnimationFrame(this.loop);
  }

  private applyTheme(): void {
    const t = this.state.settings.theme;
    document.documentElement.setAttribute('data-theme', t);
    const meta = document.getElementById('meta-theme-color');
    if (meta) meta.setAttribute('content', t === 'nocturne' ? '#171D24' : '#F4EFE6');
  }

  private buildShell(): void {
    this.root.innerHTML = `
      <div class="shell">
        <header class="topbar">
          <div class="brand">
            <h1 class="brand-title">Solarium</h1>
            <span class="season-chip" id="season-chip">Spring</span>
          </div>
          <div class="topbar-actions">
            <button class="icon-btn" id="btn-journal" aria-label="Orders and Journal">
              ${UI_ICONS.journal}
              <span class="notif-dot" id="journal-dot" style="display:none"></span>
            </button>
            <button class="icon-btn" id="btn-theme" aria-label="Toggle Theme"></button>
            <button class="icon-btn" id="btn-settings" aria-label="Settings">${UI_ICONS.settings}</button>
          </div>
        </header>

        <section class="scene-wrap">
          <canvas class="scene-canvas" id="scene-canvas"></canvas>
          <div class="scene-overlay-badges" id="scene-badges"></div>
          <div class="toast-bar" id="toast-bar"></div>
        </section>

        <div class="resource-bar" id="resource-bar"></div>

        <main class="workspace" id="workspace"></main>

        <nav class="tabbar" id="tabbar"></nav>
      </div>
      <div id="modal-root"></div>
    `;

    this.seasonChipEl = this.root.querySelector('#season-chip')!;
    this.journalDotEl = this.root.querySelector('#journal-dot')!;
    this.themeBtnEl = this.root.querySelector('#btn-theme')!;
    this.overlayBadgesEl = this.root.querySelector('#scene-badges')!;
    this.toastEl = this.root.querySelector('#toast-bar')!;
    this.resourceBarEl = this.root.querySelector('#resource-bar')!;
    this.workspaceEl = this.root.querySelector('#workspace')!;
    this.tabBarEl = this.root.querySelector('#tabbar')!;
    this.modalRootEl = this.root.querySelector('#modal-root')!;

    const canvasEl = this.root.querySelector('#scene-canvas') as HTMLCanvasElement;
    this.canvasCtrl = new ConservatoryCanvas(canvasEl, {
      onFocusStart: () => {
        this.isFocusing = true;
      },
      onFocusEnd: () => {
        this.isFocusing = false;
      },
      onSunstoneTap: () => {
        const { gained } = pulseSunstone(this.state);
        audio.playTap();
        this.canvasCtrl.addWhisper(`+${formatNumber(gained, 1)} Light`, '#A57A34');
      },
      onVisitorTap: () => {
        if (this.state.visitor) {
          audio.playTap();
          this.overlay = 'visitor';
          this.renderModal();
        }
      },
    });

    // Header buttons
    this.root.querySelector('#btn-journal')!.addEventListener('click', () => {
      audio.playTap();
      this.overlay = 'journal';
      this.renderModal();
    });
    this.themeBtnEl.addEventListener('click', () => {
      this.state.settings.theme = this.state.settings.theme === 'sunlit' ? 'nocturne' : 'sunlit';
      this.applyTheme();
      this.updateHeader();
      saveGame(this.state);
      audio.playTap();
    });
    this.root.querySelector('#btn-settings')!.addEventListener('click', () => {
      audio.playTap();
      this.overlay = 'settings';
      this.renderModal();
    });

    // Scene visitor badge click
    this.overlayBadgesEl.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest('[data-action="open-visitor"]');
      if (target && this.state.visitor) {
        audio.playTap();
        this.overlay = 'visitor';
        this.renderModal();
      }
    });

    // Delegated workspace interactions
    this.workspaceEl.addEventListener('click', (e) => this.onWorkspaceClick(e));
    this.workspaceEl.addEventListener('pointerdown', (e) => {
      const btn = (e.target as HTMLElement).closest('[data-focus-hold]');
      if (btn) {
        this.isFocusing = true;
        btn.classList.add('holding');
      }
    });
    const endFocusHold = () => {
      if (this.isFocusing) {
        this.isFocusing = false;
        this.workspaceEl.querySelectorAll('[data-focus-hold].holding').forEach((el) => el.classList.remove('holding'));
      }
    };
    window.addEventListener('pointerup', endFocusHold);
    window.addEventListener('pointercancel', endFocusHold);

    // Tab bar delegation
    this.tabBarEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-tab]');
      if (!btn) return;
      const tab = btn.dataset.tab as TabId;
      if (tab && this.state.unlockedTabs.includes(tab) && tab !== this.state.activeTab) {
        this.state.activeTab = tab;
        this.swapSourceKey = null;
        audio.playTap();
        this.renderTabs();
        this.renderWorkspace();
      }
    });

    // Modal delegation
    this.modalRootEl.addEventListener('click', (e) => this.onModalClick(e));
  }

  private showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('visible');
    if (this.toastTimeout) window.clearTimeout(this.toastTimeout);
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
    }, 3000);
  }

  private loop = (now: number): void => {
    const dt = Math.min(0.25, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    const prevVisitorId = this.state.visitor?.id ?? null;
    const prevConjKey = this.state.conjunctions.map((c) => c.id).join(',');

    const { snap, events } = tickSimulation(this.state, dt, this.isFocusing);
    this.snap = snap;

    if (events.length > 0) {
      this.handleEvents(events);
    }

    const curVisitorId = this.state.visitor?.id ?? null;
    const curConjKey = this.state.conjunctions.map((c) => c.id).join(',');
    if (prevVisitorId !== curVisitorId || prevConjKey !== curConjKey) {
      this.renderSceneBadges();
      if (this.state.activeTab === 'orrery' && prevConjKey !== curConjKey) {
        this.renderWorkspace();
      }
    }

    this.canvasCtrl.render(this.state, this.snap, dt, this.isFocusing);

    this.liveAccum += dt;
    if (this.liveAccum >= 0.14) {
      this.liveAccum = 0;
      this.updateLiveBindings();
    }

    this.saveAccum += dt;
    if (this.saveAccum >= 10) {
      this.saveAccum = 0;
      saveGame(this.state);
    }

    requestAnimationFrame(this.loop);
  };

  private handleEvents(events: GameEvent[]): void {
    let needFullRender = false;
    for (const ev of events) {
      if (ev.type === 'conjunction') {
        const def = CONJUNCTION_DEFS[ev.id];
        audio.playConjunction(ev.id === 'syzygy');
        this.canvasCtrl.addRipple(def.color, ev.id === 'syzygy' ? 165 : 115, 0.5, 0.37);
        this.canvasCtrl.addWhisper(def.name, def.color, 0.5, 0.35);
        this.showToast(`${def.name}${ev.withAurelia ? ' · Aurelia Amplified' : ''} — ${def.summary}`);
        needFullRender = true;
      } else if (ev.type === 'bloomHarvest') {
        if (!ev.auto) audio.playHarvest();
        this.canvasCtrl.addWhisper(`+${formatNumber(ev.pollen, 1)} Pollen`, '#B8684B', 0.5, 0.65);
        if (this.state.activeTab === 'garden') needFullRender = true;
      } else if (ev.type === 'orderComplete') {
        audio.playUnlock();
        this.showToast(`Order completed: ${ev.title}`);
        this.updateHeader();
      } else if (ev.type === 'chapterUnlock') {
        audio.playUnlock();
        this.canvasCtrl.addRipple('#C7923E', 160, 0.5, 0.52);
        this.showToast(ev.title);
        needFullRender = true;
      } else if (ev.type === 'visitorArrived') {
        this.showToast(`A quiet visitor: ${ev.title}`);
        this.renderSceneBadges();
      } else if (ev.type === 'seasonTurned') {
        audio.playConjunction(true);
        this.canvasCtrl.addRipple('#C7923E', 180, 0.5, 0.5);
        this.showToast(`${ev.seasonName} · +${ev.starlightEarned} Starlight`);
        needFullRender = true;
      }
    }
    if (needFullRender) {
      this.renderAll();
    }
  }

  private renderAll(): void {
    this.updateHeader();
    this.renderSceneBadges();
    this.renderResourceBar();
    this.renderTabs();
    this.renderWorkspace();
    this.renderModal();
  }

  private updateHeader(): void {
    this.seasonChipEl.textContent = this.snap.activeSeason.name;
    this.themeBtnEl.innerHTML = this.state.settings.theme === 'sunlit' ? UI_ICONS.moon : UI_ICONS.sun;
    const unclaimed = this.state.completedOrders.filter((id) => !this.state.claimedOrders.includes(id)).length;
    this.journalDotEl.style.display = unclaimed > 0 ? 'block' : 'none';
  }

  private renderSceneBadges(): void {
    const leftParts: string[] = [];
    for (const c of this.state.conjunctions) {
      const def = CONJUNCTION_DEFS[c.id];
      leftParts.push(`
        <div class="harmony-pill">
          <span class="harmony-dot" style="background:${def.color}"></span>
          <span>${def.name}</span>
          <span data-conj-timer="${c.id}" style="color:var(--text-soft)">${Math.ceil(c.remaining)}s</span>
        </div>
      `);
    }
    if (this.state.blessing) {
      leftParts.push(`
        <div class="harmony-pill">
          <span class="harmony-dot" style="background:var(--sage)"></span>
          <span>${this.state.blessing.title}</span>
          <span data-blessing-timer style="color:var(--text-soft)">${Math.ceil(this.state.blessing.remaining)}s</span>
        </div>
      `);
    }

    const rightPart = this.state.visitor
      ? `<button class="visitor-pill" data-action="open-visitor">✦ ${this.state.visitor.title}</button>`
      : '';

    this.overlayBadgesEl.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:5px;max-width:70%">${leftParts.join('')}</div>
      <div>${rightPart}</div>
    `;
  }

  private getVisibleResources(): ResourceId[] {
    const out: ResourceId[] = ['light'];
    if (this.state.chapter >= 2 || this.state.lifetimeEarned.dew > 0) out.push('dew');
    if (hasBlueprint(this.state, 'bloom_graft') || this.state.lifetimeEarned.pollen > 0) out.push('pollen');
    if (this.state.chapter >= 3 || this.state.lifetimeEarned.aether > 0) out.push('aether');
    if (this.state.chapter >= 5 || this.state.lifetimeEarned.starlight > 0) out.push('starlight');
    return out;
  }

  private getDisplayRateLabel(id: ResourceId): string {
    if (id === 'starlight') {
      return this.snap.canTurnSeason ? `+${this.snap.nextSeasonStarlight} ready` : 'celestial';
    }
    if (id === 'pollen') {
      let bloomAvg = 0;
      for (const st of Object.values(this.snap.tileStats)) {
        if (st.pollenYield > 0 && st.bloomSpeed > 0) {
          bloomAvg += st.pollenYield * st.bloomSpeed;
        }
      }
      const total = this.snap.rates.pollen + bloomAvg;
      if (this.snap.rates.pollen <= 0.01 && bloomAvg > 0.01) {
        return `~${formatRate(bloomAvg)}`;
      }
      return formatRate(total);
    }
    return formatRate(this.snap.rates[id]);
  }

  private renderResourceBar(): void {
    const visible = this.getVisibleResources();
    this.resourceBarEl.innerHTML = visible
      .map((id) => {
        const meta = RESOURCE_META[id];
        const rateLabel = this.getDisplayRateLabel(id);
        return `
          <div class="res-pill">
            <div class="res-top">
              <span style="color:${meta.color}">${meta.symbol}</span>
              <span>${meta.short}</span>
            </div>
            <div class="res-val" data-res-val="${id}">${formatNumber(this.state.resources[id], 1)}</div>
            <div class="res-rate" data-res-rate="${id}">${rateLabel}</div>
          </div>
        `;
      })
      .join('');
  }

  private renderTabs(): void {
    // Only show tab bar cleanly once 2+ tabs exist, or show calm single Terrace bar in Ch.1
    const tabs = this.state.unlockedTabs;
    this.tabBarEl.innerHTML = tabs
      .map((tab) => {
        const active = tab === this.state.activeTab;
        const hasRipe =
          tab === 'garden' &&
          Object.values(this.state.hexes).some((t) => t.flora === 'amberbell' && t.bloomProgress >= 1);
        return `
          <button class="tab-btn ${active ? 'active' : ''}" data-tab="${tab}">
            ${tabIconSvg(tab)}
            <span>${TAB_LABELS[tab]}</span>
            ${hasRipe ? '<span class="notif-dot" style="top:5px;right:18%"></span>' : ''}
          </button>
        `;
      })
      .join('');
  }

  private renderWorkspace(): void {
    const prevScroll = this.workspaceEl.scrollTop;
    switch (this.state.activeTab) {
      case 'terrace':
        this.workspaceEl.innerHTML = this.buildTerraceHtml();
        break;
      case 'garden':
        this.workspaceEl.innerHTML = this.buildGardenHtml();
        break;
      case 'orrery':
        this.workspaceEl.innerHTML = this.buildOrreryHtml();
        break;
      case 'atelier':
        this.workspaceEl.innerHTML = this.buildAtelierHtml();
        break;
      case 'sky':
        this.workspaceEl.innerHTML = this.buildSkyHtml();
        break;
    }
    this.workspaceEl.scrollTop = prevScroll;
    this.updateLiveBindings();
  }

  // --- Tab 1: Terrace ---
  private buildTerraceHtml(): string {
    const mirrorCost = getMirrorCost(this.state);
    const basinCost = getHonedBasinCost(this.state);
    const collectorCost = getDewCollectorCost(this.state);
    const passiveCondenser = this.state.socketedLenses.includes('solar_condenser');

    const availableBlueprints = BLUEPRINT_DEFS.filter(
      (bp) =>
        !hasBlueprint(this.state, bp.id) &&
        (bp.minChapter ?? 1) <= this.state.chapter &&
        (!bp.requires || bp.requires.every((r) => hasBlueprint(this.state, r)))
    ).slice(0, 3);

    return `
      <button class="focus-btn" data-action="focus-tap" data-focus-hold="1">
        <div>
          <span class="focus-title">${passiveCondenser ? 'Solar Condenser Lit' : 'Focus Sunlight'}</span>
          <span class="focus-sub">${passiveCondenser ? 'Tap for a warm pulse · Passive beam active' : 'Hold gently for a steady beam, or tap'}</span>
        </div>
        <span class="focus-rate-pill" data-bind="focus-rate">+${formatRate(this.snap.focusRate)}</span>
      </button>

      ${
        availableBlueprints.length > 0
          ? `
        <div class="section-heading">
          <h2>Next Discovery</h2>
          <span>Unfolds the conservatory</span>
        </div>
        <div class="row-list">
          ${availableBlueprints
            .map(
              (bp) => `
            <div class="action-card highlight">
              <div class="action-info">
                <div class="action-title-row">
                  <span class="action-name">${bp.name}</span>
                </div>
                <div class="action-desc">${bp.description}</div>
                <div class="action-effect">${bp.effectText}</div>
              </div>
              <button class="btn primary" data-action="buy-blueprint" data-id="${bp.id}" data-cost='${JSON.stringify(bp.cost)}'>
                ${formatCost(bp.cost)}
              </button>
            </div>
          `
            )
            .join('')}
        </div>`
          : ''
      }

      <div class="section-heading">
        <h2>Basin Fixtures</h2>
        <span>Steady foundational flow</span>
      </div>
      <div class="row-list">
        <div class="action-card">
          <div class="action-info">
            <div class="action-title-row">
              <span class="action-name">Mirror Shard</span>
              <span class="count-badge">${this.state.mirrorShards}</span>
            </div>
            <div class="action-desc">Angled brass reflectors along the basin rim (+1.45 base Light/s each).</div>
          </div>
          <button class="btn" data-action="buy-mirror" data-cost='${JSON.stringify(mirrorCost)}'>
            ${formatCost(mirrorCost)}
          </button>
        </div>

        <div class="action-card">
          <div class="action-info">
            <div class="action-title-row">
              <span class="action-name">Honed Basin</span>
              <span class="count-badge">${this.state.honedBasins}</span>
            </div>
            <div class="action-desc">Deepens the sunbeam (+2.6 Focus/s) and boosts basin fixtures by +16%.</div>
          </div>
          <button class="btn" data-action="buy-basin" data-cost='${JSON.stringify(basinCost)}'>
            ${formatCost(basinCost)}
          </button>
        </div>

        ${
          this.state.chapter >= 2
            ? `
          <div class="action-card">
            <div class="action-info">
              <div class="action-title-row">
                <span class="action-name">Limestone Catch</span>
                <span class="count-badge">${this.state.dewCollectors}</span>
              </div>
              <div class="action-desc">Carved mist channels around the dome base (+0.75 base Dew/s each).</div>
            </div>
            <button class="btn" data-action="buy-collector" data-cost='${JSON.stringify(collectorCost)}'>
              ${formatCost(collectorCost)}
            </button>
          </div>`
            : ''
        }
      </div>
    `;
  }

  // --- Tab 2: Hex Garden ---
  private buildGardenHtml(): string {
    const outer = this.snap.outerRingUnlocked;
    const coords = ALL_HEX_COORDS.filter((c) => outer || c.ring <= 1);
    const hexSize = outer ? 26 : 38;
    const cx = 170;
    const cy = outer ? 132 : 114;
    const viewH = outer ? 264 : 228;

    const toXY = (q: number, r: number) => ({
      x: cx + hexSize * Math.sqrt(3) * (q + r / 2),
      y: cy + hexSize * 1.5 * r,
    });

    const hexPoints = (x: number, y: number, r: number) => {
      const pts: string[] = [];
      for (let i = 0; i < 6; i++) {
        const ang = ((60 * i - 30) * Math.PI) / 180;
        pts.push(`${(x + r * Math.cos(ang)).toFixed(1)},${(y + r * Math.sin(ang)).toFixed(1)}`);
      }
      return pts.join(' ');
    };

    // Unique synergy threads
    const drawnPairs = new Set<string>();
    const threadLines: string[] = [];
    for (const c of coords) {
      const k = hexKey(c.q, c.r);
      const st = this.snap.tileStats[k];
      if (!st) continue;
      const pA = toXY(c.q, c.r);
      for (const nKey of st.synergyLinks) {
        const pairId = k < nKey ? `${k}|${nKey}` : `${nKey}|${k}`;
        if (drawnPairs.has(pairId)) continue;
        drawnPairs.add(pairId);
        const nTile = this.state.hexes[nKey];
        if (!nTile) continue;
        const pB = toXY(nTile.q, nTile.r);
        threadLines.push(
          `<line class="synergy-line" x1="${pA.x.toFixed(1)}" y1="${pA.y.toFixed(1)}" x2="${pB.x.toFixed(1)}" y2="${pB.y.toFixed(1)}" />`
        );
      }
    }

    const cellsSvg = coords
      .map((c) => {
        const k = hexKey(c.q, c.r);
        const tile = this.state.hexes[k];
        const { x, y } = toXY(c.q, c.r);
        const selected = k === this.selectedHexKey;
        const isSwapTarget = this.swapSourceKey !== null && this.swapSourceKey !== k;
        const ripe = tile.flora === 'amberbell' && tile.bloomProgress >= 1;
        const def = tile.flora ? FLORA_DEFS[tile.flora] : null;
        const ringR = hexSize - 5;
        const circ = 2 * Math.PI * ringR;
        const dashOffset = circ * (1 - Math.min(1, tile.bloomProgress));

        return `
          <g class="hex-cell ${selected ? 'selected' : ''} ${isSwapTarget ? 'swap-target' : ''} ${ripe ? 'ripe' : ''}" data-action="select-hex" data-key="${k}">
            <polygon class="hex-poly" points="${hexPoints(x, y, hexSize - 2)}" />
            ${
              tile.flora === 'amberbell'
                ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${ringR.toFixed(1)}" fill="none" stroke="${ripe ? '#D8963A' : '#BF6C4E'}" stroke-opacity="${ripe ? 0.9 : 0.45}" stroke-width="2.2" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" transform="rotate(-90 ${x.toFixed(1)} ${y.toFixed(1)})" data-bloom-arc="${k}" data-circ="${circ.toFixed(1)}" />`
                : ''
            }
            ${def ? floraSvgGlyph(def.id, x, y - 2, def.accent) : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2" fill="var(--border-strong)" />`}
            ${
              tile.flora
                ? `<text class="hex-level" x="${x.toFixed(1)}" y="${(y + hexSize * 0.62).toFixed(1)}">Lv.${tile.level}</text>`
                : ''
            }
          </g>
        `;
      })
      .join('');

    const ripeCount = coords.filter((c) => {
      const t = this.state.hexes[hexKey(c.q, c.r)];
      return t.flora === 'amberbell' && t.bloomProgress >= 1;
    }).length;

    const selTile = this.state.hexes[this.selectedHexKey] ?? this.state.hexes['0,0'];
    const selStat = this.snap.tileStats[selTile.key];

    const inspectorHtml = selTile.flora
      ? this.buildPlantedInspector(selTile.key, selStat)
      : this.buildEmptyInspector(selTile.key);

    return `
      <div class="card hex-stage">
        <div class="garden-toolbar">
          <span style="font-size:12px;color:var(--text-muted)">
            ${
              this.swapSourceKey
                ? 'Tap any hex to swap places freely'
                : `${outer ? '19-Hex' : '7-Hex'} Terrace · Tap a tile to tend`
            }
          </span>
          ${
            this.swapSourceKey
              ? `<button class="btn ghost" data-action="cancel-swap">Cancel Swap</button>`
              : ripeCount > 0
              ? `<button class="btn primary" data-action="harvest-all">Harvest Blooms (${ripeCount})</button>`
              : ''
          }
        </div>
        <svg class="hex-svg" viewBox="0 0 340 ${viewH}" aria-label="Hexagonal Botanical Terrace">
          <g>${cellsSvg}</g>
          <g>${threadLines.join('')}</g>
        </svg>
      </div>

      ${inspectorHtml}
    `;
  }

  private buildPlantedInspector(key: string, stat: ComputedSnapshot['tileStats'][string]): string {
    const tile = this.state.hexes[key];
    if (!tile || !tile.flora) return '';
    const def = FLORA_DEFS[tile.flora];
    const upgCost = getTileUpgradeCost(this.state, tile);

    const rateStrings: string[] = [];
    if (stat.rates.light > 0.01) rateStrings.push(`+${formatRate(stat.rates.light)} Light`);
    if (stat.rates.dew > 0.01) rateStrings.push(`+${formatRate(stat.rates.dew)} Dew`);
    if (stat.rates.pollen > 0.01) rateStrings.push(`+${formatRate(stat.rates.pollen)} Pollen`);
    if (stat.rates.aether > 0.01) rateStrings.push(`+${formatRate(stat.rates.aether)} Aether`);
    if (tile.flora === 'amberbell') {
      const bloomSec = stat.bloomSpeed > 0 ? Math.round(1 / stat.bloomSpeed) : 18;
      rateStrings.push(`${formatNumber(stat.pollenYield, 1)} Pollen / ${bloomSec}s bloom`);
    }

    return `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div>
            <div class="action-title-row">
              <span style="width:9px;height:9px;border-radius:50%;background:${def.accent};display:inline-block"></span>
              <span class="action-name">${def.name}</span>
              <span class="count-badge">Lv.${tile.level}</span>
              <span class="tag-badge">×${stat.synergyBonus.toFixed(2)} synergy</span>
            </div>
            <div class="action-desc" style="margin-top:4px">${rateStrings.join(' · ') || def.subtitle}</div>
          </div>
          ${
            tile.flora === 'amberbell' && tile.bloomProgress >= 1
              ? `<button class="btn primary" data-action="harvest-tile" data-key="${key}">Harvest</button>`
              : ''
          }
        </div>

        ${
          stat.synergyNotes.length > 0
            ? `<div class="synergy-chips">${stat.synergyNotes.map((n) => `<span class="synergy-chip">${n}</span>`).join('')}</div>`
            : `<div class="action-desc" style="margin-top:6px;font-style:italic">${def.synergyText}</div>`
        }

        <div style="display:flex;gap:8px;margin-top:11px;flex-wrap:wrap">
          <button class="btn primary" style="flex:1" data-action="upgrade-tile" data-key="${key}" data-cost='${JSON.stringify(upgCost)}'>
            Upgrade · ${formatCost(upgCost)}
          </button>
          <button class="btn" data-action="start-swap" data-key="${key}">Swap</button>
          <button class="btn ghost" data-action="uproot-tile" data-key="${key}">Uproot</button>
        </div>
      </div>
    `;
  }

  private buildEmptyInspector(key: string): string {
    return `
      <div class="card">
        <div class="action-title-row">
          <span class="action-name">Open Soil Hex</span>
          <span class="tag-badge">Plant Flora</span>
        </div>
        <div class="action-desc">Place adjacent species to weave synergy threads. You can Swap tiles anytime for free.</div>
        <div class="inspector-grid">
          ${FLORA_ORDER.filter((id) => this.snap.unlockedFlora.includes(id))
            .map((id) => {
              const def = FLORA_DEFS[id];
              const cost = getFloraPlantCost(this.state, id);
              return `
                <div class="action-card" style="padding:9px 10px">
                  <div class="action-info">
                    <div class="action-title-row">
                      <span style="width:8px;height:8px;border-radius:50%;background:${def.accent};display:inline-block"></span>
                      <span class="action-name">${def.name}</span>
                      <span class="tag-badge">${def.subtitle}</span>
                    </div>
                    <div class="action-desc">${def.synergyText}</div>
                  </div>
                  <button class="btn primary" data-action="plant-flora" data-key="${key}" data-flora="${id}" data-cost='${JSON.stringify(cost)}'>
                    ${formatCost(cost)}
                  </button>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  // --- Tab 3: Brass Orrery ---
  private buildOrreryHtml(): string {
    const rings: RingId[] = this.snap.aureliaUnlocked ? ['sol', 'luna', 'vesper', 'aurelia'] : ['sol', 'luna', 'vesper'];
    const nudgeCost = { dew: this.snap.nudgeCostDew };

    const gearsHtml = (Object.keys(GEAR_MODES) as GearModeId[])
      .map((mId) => {
        const m = GEAR_MODES[mId];
        return `
          <button class="gear-btn ${this.state.gearMode === mId ? 'active' : ''}" data-action="set-gear" data-gear="${mId}">
            <span class="gear-name">${m.name}</span>
            <span class="gear-desc">${m.summary}</span>
          </button>
        `;
      })
      .join('');

    const conjHtml = (['eclipse', 'goldenHour', 'tide', 'syzygy'] as const)
      .map((cId) => {
        const def = CONJUNCTION_DEFS[cId];
        const active = this.state.conjunctions.find((c) => c.id === cId);
        return `
          <div class="action-card ${active ? 'highlight' : ''}">
            <div class="action-info">
              <div class="action-title-row">
                <span class="ring-swatch" style="background:${def.color}"></span>
                <span class="action-name">${def.name}</span>
                <span class="tag-badge">${def.pairLabel}</span>
              </div>
              <div class="action-desc">${def.summary}</div>
              ${
                active
                  ? `<div class="progress-track"><div class="progress-fill" data-conj-bar="${cId}" style="width:${(active.remaining / active.duration) * 100}%;background:${def.color}"></div></div>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="section-heading">
        <h2>Celestial Rings</h2>
        <span>Nudge with Dew to line up Conjunctions</span>
      </div>
      <div class="row-list">
        ${rings
          .map((rId) => {
            const def = RING_DEFS[rId];
            const ang = Math.round(this.state.rings[rId].angle);
            return `
              <div class="ring-row">
                <div style="display:flex;align-items:center;gap:10px;flex:1;min-width:0">
                  <span class="ring-swatch" style="background:${def.color}"></span>
                  <div style="flex:1;min-width:0">
                    <div class="action-title-row">
                      <span class="action-name">${def.name}</span>
                      <span class="count-badge" data-ring-deg="${rId}">${ang}°</span>
                    </div>
                    <div class="progress-track">
                      <div class="progress-fill" data-ring-bar="${rId}" style="width:${(ang / 360) * 100}%;background:${def.color}"></div>
                    </div>
                  </div>
                </div>
                <button class="btn" data-action="nudge-ring" data-ring="${rId}" data-cost='${JSON.stringify(nudgeCost)}'>
                  Nudge +26° · <span data-bind="nudge-cost">${formatNumber(this.snap.nudgeCostDew, 0)}</span> Dew
                </button>
              </div>
            `;
          })
          .join('')}
      </div>

      <div class="section-heading">
        <h2>Gear Escapement</h2>
        <span>Tune the rhythm of the sky</span>
      </div>
      <div class="gear-grid">${gearsHtml}</div>

      <div class="section-heading">
        <h2>Conjunction Almanac</h2>
        <span>${this.state.syzygyCountSeason} Triple Syzygies this season</span>
      </div>
      <div class="row-list">${conjHtml}</div>
    `;
  }

  // --- Tab 4: Lens Atelier ---
  private buildAtelierHtml(): string {
    const maxSockets = this.snap.maxLensSockets;
    const socketsHtml: string[] = [];
    for (let i = 0; i < maxSockets; i++) {
      const lensId = this.state.socketedLenses[i];
      const def = lensId ? LENS_DEFS.find((l) => l.id === lensId) : null;
      socketsHtml.push(`
        <button class="socket-slot ${def ? 'filled' : ''}" ${def ? `data-action="toggle-lens" data-id="${def.id}"` : 'disabled'}>
          <span class="socket-gem" style="${def ? `background:${def.accent};border-color:${def.accent}` : ''}"></span>
          <span class="socket-label">${def ? def.name : 'Open Bezel'}</span>
        </button>
      `);
    }

    const atelierBps = BLUEPRINT_DEFS.filter(
      (bp) =>
        bp.chapter >= 3 &&
        !hasBlueprint(this.state, bp.id) &&
        (!bp.requires || bp.requires.every((r) => hasBlueprint(this.state, r)))
    );

    return `
      <div class="card">
        <div class="section-heading" style="margin:0 0 8px">
          <h2>Dome Lens Bezels</h2>
          <span>${this.state.socketedLenses.length} / ${maxSockets} active · Tap to unslot</span>
        </div>
        <div class="socket-bar">${socketsHtml.join('')}</div>
      </div>

      ${
        atelierBps.length > 0
          ? `
        <div class="section-heading">
          <h2>Conservatory Blueprints</h2>
          <span>Permanent seasonal expansions</span>
        </div>
        <div class="row-list">
          ${atelierBps
            .map(
              (bp) => `
            <div class="action-card highlight">
              <div class="action-info">
                <div class="action-name">${bp.name}</div>
                <div class="action-desc">${bp.description}</div>
                <div class="action-effect">${bp.effectText}</div>
              </div>
              <button class="btn primary" data-action="buy-blueprint" data-id="${bp.id}" data-cost='${JSON.stringify(bp.cost)}'>
                ${formatCost(bp.cost)}
              </button>
            </div>
          `
            )
            .join('')}
        </div>`
          : ''
      }

      <div class="section-heading">
        <h2>Optical Lenses</h2>
        <span>Reshape rules & synergies</span>
      </div>
      <div class="row-list">
        ${LENS_DEFS.map((lens) => {
          const crafted = this.state.craftedLenses.includes(lens.id);
          const socketed = this.state.socketedLenses.includes(lens.id);
          const full = !socketed && this.state.socketedLenses.length >= maxSockets;
          return `
            <div class="action-card ${socketed ? 'highlight' : ''}">
              <div class="action-info">
                <div class="action-title-row">
                  <span style="width:8px;height:8px;border-radius:50%;background:${lens.accent};display:inline-block"></span>
                  <span class="action-name">${lens.name}</span>
                  <span class="tag-badge">${lens.tag}</span>
                </div>
                <div class="action-desc">${lens.description}</div>
              </div>
              ${
                crafted
                  ? `<button class="btn ${socketed ? 'sage' : ''}" data-action="toggle-lens" data-id="${lens.id}" ${full ? 'disabled' : ''}>
                      ${socketed ? 'Socketed' : full ? 'Bezels Full' : 'Socket'}
                    </button>`
                  : `<button class="btn primary" data-action="craft-lens" data-id="${lens.id}" data-cost='${JSON.stringify(lens.cost)}'>
                      ${formatCost(lens.cost)}
                    </button>`
              }
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  // --- Tab 5: Sky & Constellations ---
  private buildSkyHtml(): string {
    const curSeason = this.snap.activeSeason;
    const nextSeason = SEASON_DEFS[(this.state.seasonIndex + 1) % SEASON_DEFS.length];
    const selectedStar = CONSTELLATION_DEFS.find((c) => c.id === this.selectedStarId) ?? CONSTELLATION_DEFS[0];
    const starOwned = hasConstellation(this.state, selectedStar.id);
    const starUnlocked = !selectedStar.requires || selectedStar.requires.every((r) => hasConstellation(this.state, r));

    // Draw constellation connecting lines
    const lines: string[] = [];
    for (const c of CONSTELLATION_DEFS) {
      if (!c.requires) continue;
      for (const reqId of c.requires) {
        const parent = CONSTELLATION_DEFS.find((p) => p.id === reqId);
        if (!parent) continue;
        const lit = hasConstellation(this.state, c.id) && hasConstellation(this.state, parent.id);
        lines.push(
          `<line x1="${parent.x * 3}" y1="${parent.y * 2.2}" x2="${c.x * 3}" y2="${c.y * 2.2}" stroke="${lit ? '#E5C07B' : 'rgba(218,198,158,0.28)'}" stroke-width="${lit ? 1.8 : 1.1}" stroke-dasharray="${lit ? '' : '3 4'}" />`
        );
      }
    }

    const starsSvg = CONSTELLATION_DEFS.map((c) => {
      const owned = hasConstellation(this.state, c.id);
      const avail = !c.requires || c.requires.every((r) => hasConstellation(this.state, r));
      const isSel = c.id === selectedStar.id;
      const sx = c.x * 3;
      const sy = c.y * 2.2;
      return `
        <g class="star-node" data-action="select-star" data-id="${c.id}">
          ${isSel ? `<circle cx="${sx}" cy="${sy}" r="13" fill="none" stroke="#E5C07B" stroke-width="1.3" stroke-opacity="0.8"/>` : ''}
          <circle cx="${sx}" cy="${sy}" r="${owned ? 6.5 : 5}" fill="${owned ? '#F3D28C' : avail ? '#9DB2C7' : '#4E586B'}" stroke="${owned ? '#FFF6DE' : 'rgba(255,255,255,0.35)'}" stroke-width="1.3"/>
          <text x="${sx}" y="${sy + 18}" text-anchor="middle" font-size="8.5" fill="${owned ? '#F6E7C4' : '#A9B4C4'}">${c.name.replace(/^The /, '')}</text>
        </g>
      `;
    }).join('');

    return `
      <div class="card">
        <div class="action-title-row" style="justify-content:space-between">
          <div>
            <span class="tag-badge">Current · ${curSeason.name}</span>
            <h2 style="font-family:'Cormorant Garamond',serif;font-size:21px;margin:4px 0 2px">${curSeason.epithet}</h2>
          </div>
          <span class="count-badge">Cycle ${this.state.seasonsCompleted + 1}</span>
        </div>
        <div class="action-desc"><strong>${curSeason.traitTitle}:</strong> ${curSeason.traitDescription}</div>

        <div class="card-subtle" style="margin-top:10px">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.05em;color:var(--brass);font-weight:700">
            Next Season · ${nextSeason.name} (${nextSeason.epithet})
          </div>
          <div class="action-desc" style="margin-top:3px"><strong>${nextSeason.traitTitle}:</strong> ${nextSeason.traitDescription}</div>
          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:10px;gap:10px">
            <div style="font-size:12.5px">
              Starlight on Turn: <strong style="color:var(--brass)" data-bind="season-starlight">+${this.snap.nextSeasonStarlight} ✶</strong>
            </div>
            <button class="btn primary" data-action="open-season-confirm" ${this.snap.canTurnSeason ? '' : 'disabled'}>
              ${this.snap.canTurnSeason ? 'Turn the Season' : 'Need 2+ Starlight'}
            </button>
          </div>
        </div>
      </div>

      <div class="sky-map-card">
        <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">
          <span style="font-family:'Cormorant Garamond',serif;font-size:19px;font-weight:600">Constellation Sky</span>
          <span style="font-size:12px;color:#E5C07B;font-weight:600">${formatNumber(this.state.resources.starlight, 0)} ✶ Starlight</span>
        </div>
        <svg class="sky-svg" viewBox="0 0 300 225">
          ${lines.join('')}
          ${starsSvg}
        </svg>
        <div style="margin-top:8px;padding-top:9px;border-top:1px solid rgba(229,192,123,0.22);display:flex;justify-content:space-between;align-items:center;gap:10px">
          <div style="flex:1">
            <div style="font-weight:600;font-size:13.5px;color:#FAF2DF">${selectedStar.name}</div>
            <div style="font-size:12px;color:#C2CAD8;margin-top:2px">${selectedStar.description}</div>
          </div>
          ${
            starOwned
              ? `<span class="tag-badge" style="background:rgba(229,192,123,0.2);color:#F3D28C">Charted</span>`
              : `<button class="btn primary" data-action="buy-constellation" data-id="${selectedStar.id}" ${starUnlocked && this.state.resources.starlight >= selectedStar.cost ? '' : 'disabled'}>
                  ${starUnlocked ? `${selectedStar.cost} ✶` : 'Locked'}
                </button>`
          }
        </div>
      </div>
    `;
  }

  private renderModal(): void {
    if (!this.overlay) {
      this.modalRootEl.innerHTML = '';
      return;
    }

    let inner = '';
    if (this.overlay === 'visitor' && this.state.visitor) {
      const v = this.state.visitor;
      inner = `
        <div class="modal-header">
          <h3 class="modal-title">${v.title}</h3>
          <button class="icon-btn" data-modal-action="close">${UI_ICONS.close}</button>
        </div>
        <p style="margin:0;color:var(--text-muted);font-size:13.5px;line-height:1.55">${v.story}</p>
        <div class="row-list">
          ${v.choices
            .map(
              (ch, idx) => `
            <button class="action-card highlight" style="text-align:left;cursor:pointer;width:100%" data-modal-action="visitor-choice" data-idx="${idx}">
              <div class="action-info">
                <div class="action-name">${ch.label}</div>
                <div class="action-desc">${ch.detail}</div>
              </div>
              <span style="color:var(--brass);font-weight:700">→</span>
            </button>
          `
            )
            .join('')}
        </div>
      `;
    } else if (this.overlay === 'offline' && this.offlineSummary) {
      const off = this.offlineSummary;
      const lines = (Object.keys(off.gained) as ResourceId[])
        .filter((k) => off.gained[k] > 0.4)
        .map((k) => {
          const m = RESOURCE_META[k];
          return `<div class="setting-row"><span><strong style="color:${m.color}">${m.symbol}</strong> ${m.name}</span><strong>+${formatNumber(off.gained[k], 1)}</strong></div>`;
        })
        .join('');
      inner = `
        <div class="modal-header">
          <h3 class="modal-title">While You Were Away</h3>
          <button class="icon-btn" data-modal-action="close">${UI_ICONS.close}</button>
        </div>
        <p style="margin:0;color:var(--text-muted);font-size:13px">
          The conservatory tended itself quietly for <strong>${formatDuration(off.cappedSec)}</strong>${
            off.conjunctionsTriggered > 0 ? `, witnessing ${off.conjunctionsTriggered} orbital alignments` : ''
          }.
        </p>
        <div>${lines}</div>
        <button class="btn primary" style="width:100%;padding:11px" data-modal-action="close">Return to the Terrace</button>
      `;
    } else if (this.overlay === 'journal') {
      const visibleOrders = ORDER_DEFS.filter((o) => o.chapter <= this.state.chapter + 1);
      inner = `
        <div class="modal-header">
          <h3 class="modal-title">Orders & Chronicle</h3>
          <button class="icon-btn" data-modal-action="close">${UI_ICONS.close}</button>
        </div>
        <div class="section-heading" style="margin-top:0">
          <h2>Conservatory Orders</h2>
          <span>${this.state.claimedOrders.length}/${ORDER_DEFS.length} fulfilled</span>
        </div>
        <div class="row-list">
          ${visibleOrders
            .map((o) => {
              const done = this.state.completedOrders.includes(o.id);
              const claimed = this.state.claimedOrders.includes(o.id);
              return `
                <div class="action-card ${done && !claimed ? 'highlight' : ''}">
                  <div class="action-info">
                    <div class="action-title-row">
                      <span class="action-name">${o.title}</span>
                      ${claimed ? '<span class="tag-badge">Fulfilled</span>' : ''}
                    </div>
                    <div class="action-desc">${o.description}</div>
                    <div class="action-effect">Gift: ${o.rewardText}</div>
                  </div>
                  ${
                    done && !claimed
                      ? `<button class="btn primary" data-modal-action="claim-order" data-id="${o.id}">Claim</button>`
                      : ''
                  }
                </div>
              `;
            })
            .join('')}
        </div>
        <div class="section-heading">
          <h2>Conservatory Journal</h2>
          <span>Recent entries</span>
        </div>
        <div class="row-list">
          ${this.state.journal
            .slice(0, 12)
            .map(
              (j) => `
            <div class="journal-entry">
              <div class="journal-title">${j.title}</div>
              <div class="journal-text">${j.text}</div>
            </div>
          `
            )
            .join('')}
        </div>
      `;
    } else if (this.overlay === 'settings') {
      const s = this.state.settings;
      inner = `
        <div class="modal-header">
          <h3 class="modal-title">Conservatory Settings</h3>
          <button class="icon-btn" data-modal-action="close">${UI_ICONS.close}</button>
        </div>
        <div>
          <div class="setting-row">
            <span>Palette Theme</span>
            <button class="btn" data-modal-action="toggle-theme">${s.theme === 'sunlit' ? 'Sunlit Linen' : 'Nocturne Slate'}</button>
          </div>
          <div class="setting-row">
            <span>Gentle Chimes (Audio)</span>
            <button class="btn" data-modal-action="toggle-sound">${s.soundEnabled ? 'On' : 'Muted'}</button>
          </div>
          <div class="setting-row">
            <span>Tactile Haptics</span>
            <button class="btn" data-modal-action="toggle-haptics">${s.hapticsEnabled ? 'On' : 'Off'}</button>
          </div>
          <div class="setting-row">
            <span>Reduced Motion</span>
            <button class="btn" data-modal-action="toggle-motion">${s.reducedMotion ? 'Calmest' : 'Standard'}</button>
          </div>
        </div>
        <div class="section-heading"><h2>Backup Save</h2><span>Portable text key</span></div>
        <textarea class="textarea-save" id="save-box" placeholder="Export or paste a Solarium save code..."></textarea>
        <div style="display:flex;gap:8px">
          <button class="btn" style="flex:1" data-modal-action="export-save">Copy Save Code</button>
          <button class="btn" style="flex:1" data-modal-action="import-save">Import Code</button>
        </div>
        <div style="margin-top:6px;display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:11.5px;color:var(--text-soft)">Time tended: ${formatDuration(this.state.playSeconds)}</span>
          <button class="btn ghost" style="color:var(--terracotta)" data-modal-action="reset-save">Reset Conservatory</button>
        </div>
      `;
    } else if (this.overlay === 'seasonConfirm') {
      const nextSeason = SEASON_DEFS[(this.state.seasonIndex + 1) % SEASON_DEFS.length];
      inner = `
        <div class="modal-header">
          <h3 class="modal-title">Turn the Season?</h3>
          <button class="icon-btn" data-modal-action="close">${UI_ICONS.close}</button>
        </div>
        <p style="margin:0;color:var(--text-muted);font-size:13.5px">
          The terrace will enter <strong>${nextSeason.name} (${nextSeason.epithet})</strong> and award
          <strong style="color:var(--brass)">+${this.snap.nextSeasonStarlight} Starlight</strong>.
        </p>
        <p style="margin:0;color:var(--text-muted);font-size:12.5px">
          Your seasonal resources and garden plantings reset, while all Starlight, Constellations, and completed Orders remain forever.
        </p>
        <div style="display:flex;gap:8px">
          <button class="btn ghost" style="flex:1" data-modal-action="close">Stay</button>
          <button class="btn primary" style="flex:1" data-modal-action="confirm-turn-season">Enter ${nextSeason.name}</button>
        </div>
      `;
    }

    this.modalRootEl.innerHTML = `
      <div class="modal-backdrop" data-modal-backdrop="1">
        <div class="modal-sheet">${inner}</div>
      </div>
    `;
  }

  private updateLiveBindings(): void {
    // 1. Resource values & rates
    const visible = this.getVisibleResources();
    if (this.resourceBarEl.children.length !== visible.length) {
      this.renderResourceBar();
    } else {
      for (const id of visible) {
        const valEl = this.resourceBarEl.querySelector(`[data-res-val="${id}"]`);
        const rateEl = this.resourceBarEl.querySelector(`[data-res-rate="${id}"]`);
        if (valEl) valEl.textContent = formatNumber(this.state.resources[id], 1);
        if (rateEl) {
          rateEl.textContent = this.getDisplayRateLabel(id);
        }
      }
    }

    // 2. Scene conjunction & blessing timers
    for (const c of this.state.conjunctions) {
      const el = this.overlayBadgesEl.querySelector(`[data-conj-timer="${c.id}"]`);
      if (el) el.textContent = `${Math.ceil(c.remaining)}s`;
      const bar = this.workspaceEl.querySelector<HTMLElement>(`[data-conj-bar="${c.id}"]`);
      if (bar) bar.style.width = `${Math.max(0, (c.remaining / c.duration) * 100)}%`;
    }
    if (this.state.blessing) {
      const bEl = this.overlayBadgesEl.querySelector('[data-blessing-timer]');
      if (bEl) bEl.textContent = `${Math.ceil(this.state.blessing.remaining)}s`;
    }

    // 3. Affordability button states in active workspace
    this.workspaceEl.querySelectorAll<HTMLButtonElement>('button[data-cost]').forEach((btn) => {
      try {
        const cost = JSON.parse(btn.dataset.cost || '{}');
        // Refresh dynamic nudge cost
        if (btn.dataset.action === 'nudge-ring') {
          cost.dew = this.snap.nudgeCostDew;
          btn.dataset.cost = JSON.stringify(cost);
        }
        btn.disabled = !canAfford(this.state, cost);
      } catch {
        // ignore
      }
    });

    const focusRateEl = this.workspaceEl.querySelector('[data-bind="focus-rate"]');
    if (focusRateEl) focusRateEl.textContent = `+${formatRate(this.snap.focusRate)}`;

    this.workspaceEl.querySelectorAll('[data-bind="nudge-cost"]').forEach((el) => {
      el.textContent = formatNumber(this.snap.nudgeCostDew, 0);
    });

    // 4. Live Garden bloom arcs
    if (this.state.activeTab === 'garden') {
      this.workspaceEl.querySelectorAll<SVGCircleElement>('[data-bloom-arc]').forEach((circle) => {
        const key = circle.dataset.bloomArc!;
        const circ = parseFloat(circle.dataset.circ || '100');
        const tile = this.state.hexes[key];
        if (!tile) return;
        circle.style.strokeDashoffset = (circ * (1 - Math.min(1, tile.bloomProgress))).toFixed(1);
        const parentCell = circle.closest('.hex-cell');
        if (parentCell) {
          const isRipe = tile.bloomProgress >= 1;
          const hadRipe = parentCell.classList.contains('ripe');
          if (isRipe && !hadRipe) {
            this.renderWorkspace();
            this.renderTabs();
          }
        }
      });
    }

    // 5. Live Orrery ring degree indicators
    if (this.state.activeTab === 'orrery') {
      (['sol', 'luna', 'vesper', 'aurelia'] as RingId[]).forEach((rId) => {
        const degEl = this.workspaceEl.querySelector(`[data-ring-deg="${rId}"]`);
        const barEl = this.workspaceEl.querySelector<HTMLElement>(`[data-ring-bar="${rId}"]`);
        const ang = Math.round(this.state.rings[rId].angle);
        if (degEl) degEl.textContent = `${ang}°`;
        if (barEl) barEl.style.width = `${(ang / 360) * 100}%`;
      });
    }

    // 6. Sky Starlight preview
    const starPreview = this.workspaceEl.querySelector('[data-bind="season-starlight"]');
    if (starPreview) starPreview.textContent = `+${this.snap.nextSeasonStarlight} ✶`;
  }

  private onWorkspaceClick(e: Event): void {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!el) return;
    const action = el.dataset.action;

    if (action === 'focus-tap') {
      const { gained } = pulseSunstone(this.state);
      audio.playTap();
      this.canvasCtrl.addRipple('#C7923E', 78, 0.5, 0.68);
      this.canvasCtrl.addWhisper(`+${formatNumber(gained, 1)} Light`, '#A57A34');
      return;
    }

    if (action === 'buy-mirror') {
      if (buyMirrorShard(this.state)) {
        audio.playPlant();
        this.snap = computeSnapshot(this.state);
        this.renderWorkspace();
      }
      return;
    }

    if (action === 'buy-basin') {
      if (buyHonedBasin(this.state)) {
        audio.playPlant();
        this.snap = computeSnapshot(this.state);
        this.renderWorkspace();
      }
      return;
    }

    if (action === 'buy-collector') {
      if (buyDewCollector(this.state)) {
        audio.playPlant();
        this.snap = computeSnapshot(this.state);
        this.renderWorkspace();
      }
      return;
    }

    if (action === 'buy-blueprint') {
      const bpId = el.dataset.id!;
      const ev = purchaseBlueprint(this.state, bpId);
      audio.playUnlock();
      this.snap = computeSnapshot(this.state);
      if (ev) {
        this.handleEvents([ev]);
      } else {
        this.showToast(`Completed: ${BLUEPRINT_DEFS.find((b) => b.id === bpId)?.name ?? ''}`);
        this.renderAll();
      }
      saveGame(this.state);
      return;
    }

    if (action === 'select-hex') {
      const key = el.dataset.key!;
      if (this.swapSourceKey) {
        if (this.swapSourceKey !== key && swapTiles(this.state, this.swapSourceKey, key)) {
          audio.playPlant();
          this.selectedHexKey = key;
          this.swapSourceKey = null;
          this.snap = computeSnapshot(this.state);
          this.renderWorkspace();
        } else {
          this.swapSourceKey = null;
          this.renderWorkspace();
        }
        return;
      }

      // If tapping a ripe Amberbell, harvest it immediately and select it!
      const tile = this.state.hexes[key];
      if (tile && tile.flora === 'amberbell' && tile.bloomProgress >= 1) {
        const evs: GameEvent[] = [];
        harvestAmberbell(this.state, key, this.snap, false, evs);
        this.handleEvents(evs);
      } else {
        audio.playTap();
      }
      this.selectedHexKey = key;
      this.renderWorkspace();
      this.renderTabs();
      return;
    }

    if (action === 'plant-flora') {
      const key = el.dataset.key!;
      const flora = el.dataset.flora as FloraId;
      if (plantFlora(this.state, key, flora)) {
        audio.playPlant();
        this.canvasCtrl.addRipple(FLORA_DEFS[flora].accent, 70, 0.5, 0.72);
        this.snap = computeSnapshot(this.state);
        this.renderWorkspace();
        saveGame(this.state);
      }
      return;
    }

    if (action === 'upgrade-tile') {
      const key = el.dataset.key!;
      if (upgradeTile(this.state, key)) {
        audio.playPlant();
        this.snap = computeSnapshot(this.state);
        this.renderWorkspace();
      }
      return;
    }

    if (action === 'start-swap') {
      this.swapSourceKey = el.dataset.key!;
      audio.playTap();
      this.renderWorkspace();
      return;
    }

    if (action === 'cancel-swap') {
      this.swapSourceKey = null;
      this.renderWorkspace();
      return;
    }

    if (action === 'uproot-tile') {
      const key = el.dataset.key!;
      if (uprootTile(this.state, key)) {
        audio.playTap();
        this.snap = computeSnapshot(this.state);
        this.renderWorkspace();
      }
      return;
    }

    if (action === 'harvest-tile') {
      const key = el.dataset.key!;
      const evs: GameEvent[] = [];
      if (harvestAmberbell(this.state, key, this.snap, false, evs) > 0) {
        this.handleEvents(evs);
        this.renderWorkspace();
        this.renderTabs();
      }
      return;
    }

    if (action === 'harvest-all') {
      const evs: GameEvent[] = [];
      let total = 0;
      for (const tile of Object.values(this.state.hexes)) {
        if (tile.flora === 'amberbell' && tile.bloomProgress >= 1) {
          total += harvestAmberbell(this.state, tile.key, this.snap, false, evs);
        }
      }
      if (total > 0) {
        audio.playHarvest();
        this.canvasCtrl.addWhisper(`+${formatNumber(total, 1)} Pollen`, '#B8684B');
        this.renderWorkspace();
        this.renderTabs();
      }
      return;
    }

    if (action === 'nudge-ring') {
      const ring = el.dataset.ring as RingId;
      if (nudgeRing(this.state, ring)) {
        audio.playNudge();
        this.canvasCtrl.addRipple(RING_DEFS[ring].color, 80, 0.5, 0.37);
        this.snap = computeSnapshot(this.state);
        this.updateLiveBindings();
      }
      return;
    }

    if (action === 'set-gear') {
      const mode = el.dataset.gear as GearModeId;
      setGearMode(this.state, mode);
      audio.playTap();
      this.snap = computeSnapshot(this.state);
      this.renderWorkspace();
      return;
    }

    if (action === 'craft-lens') {
      const id = el.dataset.id!;
      if (craftLens(this.state, id)) {
        audio.playUnlock();
        this.snap = computeSnapshot(this.state);
        this.renderWorkspace();
        saveGame(this.state);
      }
      return;
    }

    if (action === 'toggle-lens') {
      const id = el.dataset.id!;
      if (toggleSocketLens(this.state, id)) {
        audio.playTap();
        this.snap = computeSnapshot(this.state);
        this.renderWorkspace();
      }
      return;
    }

    if (action === 'select-star') {
      this.selectedStarId = el.dataset.id!;
      audio.playTap();
      this.renderWorkspace();
      return;
    }

    if (action === 'buy-constellation') {
      const id = el.dataset.id!;
      if (buyConstellation(this.state, id)) {
        audio.playUnlock();
        this.snap = computeSnapshot(this.state);
        this.renderAll();
        saveGame(this.state);
      }
      return;
    }

    if (action === 'open-season-confirm') {
      if (this.snap.canTurnSeason) {
        audio.playTap();
        this.overlay = 'seasonConfirm';
        this.renderModal();
      }
    }
  }

  private onModalClick(e: Event): void {
    const target = e.target as HTMLElement;
    if (target.dataset.modalBackdrop === '1') {
      this.overlay = null;
      this.renderModal();
      return;
    }
    const btn = target.closest<HTMLElement>('[data-modal-action]');
    if (!btn) return;
    const action = btn.dataset.modalAction;

    if (action === 'close') {
      this.overlay = null;
      this.offlineSummary = null;
      this.renderModal();
      return;
    }

    if (action === 'visitor-choice') {
      const idx = parseInt(btn.dataset.idx || '0', 10);
      const msg = resolveVisitorChoice(this.state, idx);
      audio.playUnlock();
      this.overlay = null;
      this.snap = computeSnapshot(this.state);
      this.renderAll();
      if (msg) this.showToast(msg);
      return;
    }

    if (action === 'claim-order') {
      const id = btn.dataset.id!;
      if (claimOrder(this.state, id)) {
        audio.playUnlock();
        this.snap = computeSnapshot(this.state);
        this.updateHeader();
        this.renderResourceBar();
        this.renderModal();
        saveGame(this.state);
      }
      return;
    }

    if (action === 'toggle-theme') {
      this.state.settings.theme = this.state.settings.theme === 'sunlit' ? 'nocturne' : 'sunlit';
      this.applyTheme();
      this.updateHeader();
      this.renderModal();
      saveGame(this.state);
      return;
    }

    if (action === 'toggle-sound') {
      this.state.settings.soundEnabled = !this.state.settings.soundEnabled;
      audio.setOptions(this.state.settings.soundEnabled, this.state.settings.hapticsEnabled);
      this.renderModal();
      saveGame(this.state);
      return;
    }

    if (action === 'toggle-haptics') {
      this.state.settings.hapticsEnabled = !this.state.settings.hapticsEnabled;
      audio.setOptions(this.state.settings.soundEnabled, this.state.settings.hapticsEnabled);
      this.renderModal();
      saveGame(this.state);
      return;
    }

    if (action === 'toggle-motion') {
      this.state.settings.reducedMotion = !this.state.settings.reducedMotion;
      this.renderModal();
      saveGame(this.state);
      return;
    }

    if (action === 'export-save') {
      const code = exportSaveString(this.state);
      const box = this.modalRootEl.querySelector<HTMLTextAreaElement>('#save-box');
      if (box) box.value = code;
      navigator.clipboard?.writeText(code).catch(() => {});
      this.showToast('Save code copied to clipboard');
      return;
    }

    if (action === 'import-save') {
      const box = this.modalRootEl.querySelector<HTMLTextAreaElement>('#save-box');
      if (!box || !box.value.trim()) return;
      const imported = importSaveString(box.value);
      if (imported) {
        this.state = imported;
        this.snap = computeSnapshot(this.state);
        this.applyTheme();
        audio.setOptions(this.state.settings.soundEnabled, this.state.settings.hapticsEnabled);
        saveGame(this.state);
        this.overlay = null;
        this.renderAll();
        this.showToast('Conservatory restored');
      } else {
        this.showToast('Invalid save code');
      }
      return;
    }

    if (action === 'reset-save') {
      if (window.confirm('Reset Solarium back to the very beginning?')) {
        this.state = createInitialState();
        this.snap = computeSnapshot(this.state);
        saveGame(this.state);
        this.overlay = null;
        this.renderAll();
        this.showToast('Conservatory begun anew');
      }
      return;
    }

    if (action === 'confirm-turn-season') {
      const ev = turnSeason(this.state);
      this.overlay = null;
      this.snap = computeSnapshot(this.state);
      if (ev) this.handleEvents([ev]);
      saveGame(this.state);
    }
  }
}
