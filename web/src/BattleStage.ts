import { dailyPlan } from './daily';
import { DEEPS } from './deeps';
import { EMBER_ROADS } from './emberRoads';
import { Application, Assets, Container, Graphics, Sprite, Text, TextStyle, type Texture } from 'pixi.js';
import { reducedMotion, settings } from './settings';
import { formationFor, slotX, stageSlot } from './staging';
import { isPaused } from './ui/pause';
import { rumble } from './ui/rumble';
import { sound } from './audio';
import { CombatantActor, STRIKE_IMPACT, type VFXSpriteParticle } from './CombatantActor';
import { approach } from './easing';
import { HitStop } from './hitStop';
import { createCharacterGIFilter, createGroundedShadowFilter } from './shaders';
import { ACT_LANDSCAPES, BATTLE_BACKGROUNDS, FINAL_LANDSCAPE, LANDSCAPE_LIGHTS, makeStartingParty, small } from './content';
import { battleArt } from './heroScale';
import { prepareMask } from './alphaMask';
import { loadMotion, motionClips, type MotionSet, MotionWindow } from './motion';
import type { Rng } from './rng';
import { type CombatEngine, FINAL_ACT } from './engine';
import type { AbilityKind, BattleAnimationEvent, Combatant, FloatingTextSpec, VFXStyle } from './types';
import { buildStylisedVFXTextures, makeRadialCanvasTexture, type StylisedVFXTextures } from './vfxTextures';
import { pixi } from './palette';

// Logical design coordinates for the battle arena (scaled cleanly inside any viewport)
const DESIGN_W = 1280;
const DESIGN_H = 720;

interface FloatingLabel {
  text: Text;
  targetId: string;
  vy: number;
  life: number;
  maxLife: number;
}

interface ScheduledBeat {
  ready?: () => boolean;
  remaining: number;
  run: () => void;
}

function floatingLabel(text: string, fill: number, isLarge: boolean) {
  return new Text({
    text,
    style: new TextStyle({
      fontFamily: 'EB Garamond Variable, Georgia, serif',
      fontSize: isLarge ? 54 : text.length > 4 ? 24 : 38,
      fontWeight: '700',
      fill,
      stroke: { color: 0x0b0806, width: 4, join: 'round' },
      dropShadow: { color: 0x000000, alpha: 0.9, blur: 8, distance: 2 }
    })
  });
}

/** A camera shake settles over this long, in seconds. */
const SHAKE_FADE = 0.2;

export class BattleStage {
  private app = new Application();
  private world = new Container();
  private bgLayer = new Container();
  private arenaLayer = new Container();
  private unitLayer = new Container();
  private fxLayer = new Container();
  private atmosphereLayer = new Container();

  private vfxTextures!: StylisedVFXTextures;
  private motions = new Map<string, MotionSet>();
  private actors = new Map<string, CombatantActor>();
  private particles: VFXSpriteParticle[] = [];
  private ambientMotes: VFXSpriteParticle[] = [];
  private floatingLabels: FloatingLabel[] = [];
  private scheduledBeats: ScheduledBeat[] = [];

  private bgSprite: Sprite | null = null;
  private vignette: Sprite | null = null;
  private phaseFlash = new Graphics();

  private viewW = DESIGN_W;
  private viewH = DESIGN_H;
  private arenaScale = 1;

  private ambientTimer = 0;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private readonly hitStop = new HitStop();
  private punchTime = 0;
  private punchY = 0;
  private punchZoom = 1;

  private lastEventId = -1;
  private engine: CombatEngine;
  /** HUD hooks: tap, press-and-hold start, hold release, hover, and right-click inspect on a combatant. */
  onTapUnit: ((id: string) => void) | null = null;
  onHoldUnit: ((id: string) => void) | null = null;
  onHoldEndUnit: ((id: string) => void) | null = null;
  onHoverUnit: ((id: string, hovered: boolean) => void) | null = null;
  onRightClickUnit: ((id: string) => void) | null = null;

  private camY = 0;
  private camScale = 1;
  private backdropEnemies: Combatant[] | null = null;
  /** The deeper or daily road the backdrop was chosen for. */
  private backdropRoad: string;
  private backdropPath: string;
  private pendingBackdrop: string | null = null;
  private preparedHudPaths = new Set<string>();
  private loadingSprites = new Map<string, Promise<void>>();
  private motionLoads = new Map<string, Promise<void>>();

  constructor(engine: CombatEngine, private readonly sceneryRng: Rng) {
    this.engine = engine;
    this.backdropPath = this.pickBackdrop();
    this.backdropRoad = this.place();
  }

  onBackdropReady?: (path: string) => void;

  /** The previous scenery can still be visible while the next fight loads. */
  get settledBackdrop() {
    return this.pendingBackdrop ? null : this.backdropPath;
  }

  get currentBackdrop() {
    return this.backdropPath;
  }

  /** The battlefield as it stands, for a screen that is about to leave it. */
  snapshot(): HTMLCanvasElement {
    this.app.render();
    const { canvas } = this.app;
    const copy = document.createElement('canvas');
    copy.width = canvas.width;
    copy.height = canvas.height;
    copy.getContext('2d')!.drawImage(canvas, 0, 0);
    return copy;
  }

  /** Resolves once the coming battlefield and everyone on it can be drawn. */
  async ready() {
    await this.ensureUnitSprites(this.engine.allUnits);
    while (this.pendingBackdrop) await new Promise(requestAnimationFrame);
  }

  actor(id: string) {
    return this.actors.get(id);
  }

  /** QA only: every battle from now on is fought here. */
  fixedBackdrop: string | null = null;

  /** Whether this is the last battle of a run on the road everyone knows. */
  private atFinale() {
    return this.engine.act === FINAL_ACT && this.engine.currentStop.kind === 'boss';
  }

  /** What decides the landscape. While it holds, the next battle can load before its road is chosen. */
  private place() {
    const { act, deep, daily, road } = this.engine;
    return road?.id ?? daily ?? deep ?? (this.atFinale() ? 'finale' : `act ${act}`);
  }

  private pickBackdrop() {
    const { act, deep, daily, road } = this.engine;
    const set = this.fixedBackdrop ?? (road ? EMBER_ROADS[road.id].art : daily ? dailyPlan(daily).art : deep ? DEEPS[deep].art : this.atFinale() ? FINAL_LANDSCAPE : null);
    if (set) return set;
    // An act keeps to its own country, and no battle stands where the last one did.
    const fresh = ACT_LANDSCAPES[act - 1].filter((path) => path !== this.backdropPath);
    return fresh[Math.floor(this.sceneryRng() * fresh.length)];
  }

  private async changeBackdrop(path = this.pickBackdrop()) {
    if (path === this.pendingBackdrop) return;
    this.pendingBackdrop = path === this.backdropPath ? null : path;
    if (!this.pendingBackdrop) return;

    try {
      const texture = await Assets.load<Texture>(path);
      // A quick restart can supersede an in-flight load.
      if (path !== this.pendingBackdrop || !this.bgSprite) {
        if (path !== this.backdropPath) await Assets.unload(path);
        return;
      }
      const previous = this.backdropPath;
      this.prepareTexture(texture);
      this.bgSprite.texture = texture;
      this.backdropPath = path;
      for (const actor of this.actors.values()) actor.setLandscapeLight(LANDSCAPE_LIGHTS[path]);
      this.pendingBackdrop = null;
      this.layoutViewport();
      this.onBackdropReady?.(path);
      await Assets.unload(previous);
    } catch (error) {
      if (this.pendingBackdrop === path) {
        this.pendingBackdrop = null;
        this.onBackdropReady?.(this.backdropPath);
      }
      console.warn('Could not switch battle background', error);
    }
  }

  private prepareTexture(tex: Texture) {
    tex.source.scaleMode = 'linear';
    tex.source.autoGenerateMipmaps = true;
    tex.source.style.maxAnisotropy = 4;
    this.app.renderer.texture.initSource(tex.source);
    tex.source.updateMipmaps();
  }

  private prepareHudArt(units: readonly Combatant[]) {
    const hudPaths = new Set(units.flatMap((unit) => [
      unit.portraitPath,
      ...(unit.ultimateArtPath ? [unit.ultimateArtPath] : []),
      ...unit.abilities.map((ability) => small(ability.cardArt)).filter(Boolean)
    ]));
    const fresh = [...hudPaths].filter((p) => !this.preparedHudPaths.has(p));
    for (const p of fresh) this.preparedHudPaths.add(p);
    return Promise.all(fresh.map(async (path) => {
      const image = new Image();
      image.src = path;
      await image.decode().catch(() => console.warn('Could not prepare', path));
    }));
  }

  private async ensureMotions(units: readonly Combatant[]) {
    await Promise.all(units.map((unit) => {
      const spritePath = battleArt(unit.spritePath);
      const clips = motionClips.get(spritePath);
      if (!clips) return Promise.resolve();
      const pending = this.motionLoads.get(spritePath);
      if (pending) return pending;
      const load = loadMotion(clips).then(set => {
        // A quick departure can leave a clip finishing after its pack has gone.
        if (this.motionLoads.get(spritePath) !== load) {
          set.opening?.destroy();
          return;
        }
        this.motions.set(spritePath, set);
        // Recruits can already be on stage when the compressed strips arrive.
        for (const unit of this.engine.allUnits) {
          if (battleArt(unit.spritePath) === spritePath) this.actors.get(unit.id)?.attachMotion(set);
        }
      }).catch(error => {
        console.warn('Using static artwork', spritePath, error);
      });
      this.motionLoads.set(spritePath, load);
      return load;
    }));
  }

  async ensureUnitSprites(units: readonly Combatant[]) {
    // Bootstrap and the first stage sync can request the same actors. Both
    // must wait for the in-flight textures before reporting the stage ready.
    const paths = [...new Set(units.map(u => battleArt(u.spritePath)))];
    const pending = paths.map(path => this.loadingSprites.get(path));
    const missing = paths.filter(path => !Assets.cache.has(path) && !this.loadingSprites.has(path));
    if (!missing.length) {
      await Promise.allSettled(pending);
      return;
    }
    const load = Assets.load(missing).then(async () => {
      // One to a frame, since each takes a part of one.
      for (const path of missing) {
        const texture = Assets.get<Texture>(path);
        this.prepareTexture(texture);
        await prepareMask(texture, path);
        await new Promise((done) => setTimeout(done, 16));
      }
    }).finally(() => {
      for (const path of missing) this.loadingSprites.delete(path);
    });
    for (const path of missing) this.loadingSprites.set(path, load);
    try {
      await Promise.all([...pending, load]);
      if (this.engine.screen === 'battle') this.sync();
    } catch (error) {
      console.warn('Could not prepare unit sprites', error);
    }
  }

  async mount(host: HTMLElement, startsInBattle = false) {
    await this.app.init({
      resizeTo: host,
      backgroundColor: pixi('inkPage'),
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true
    });

    // Pixi asks this of the graphics chip for every texture, and each answer waits for the chip to catch up.
    const { gl } = this.app.renderer as unknown as { gl?: WebGL2RenderingContext };
    const MOST_ANISOTROPY = 0x84ff;
    if (gl?.getExtension('EXT_texture_filter_anisotropic')) {
      const most = gl.getParameter(MOST_ANISOTROPY);
      const ask = gl.getParameter.bind(gl);
      gl.getParameter = (name: number) => name === MOST_ANISOTROPY ? most : ask(name);
    }

    const canvas = this.app.canvas as HTMLCanvasElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.innerHTML = '';
    host.appendChild(canvas);

    // Scope startup preparation to the active participants (or starter heroes on Title/Hub)
    // instead of preloading every enemy upfront.
    const initialUnits = this.engine.allUnits.length > 0 ? this.engine.allUnits : makeStartingParty();
    const assetPaths = [this.backdropPath, ...new Set(initialUnits.map((unit) => battleArt(unit.spritePath)))];
    await Promise.all([
      Assets.load(assetPaths),
      startsInBattle && this.ensureMotions(initialUnits),
      this.prepareHudArt(initialUnits)
    ]);

    // Enable trilinear mipmaps + anisotropic filtering on all sprites/backgrounds
    // to eliminate downscale aliasing and subpixel shimmering during movement.
    for (const p of assetPaths) this.prepareTexture(Assets.get<Texture>(p));
    await Promise.all(assetPaths.slice(1).map((p) => prepareMask(Assets.get<Texture>(p), p)));

    MotionWindow.upload = (source) => this.app.renderer.texture.initSource(source);
    this.vfxTextures = buildStylisedVFXTextures();
    for (const texture of Object.values(this.vfxTextures)) this.app.renderer.texture.initSource(texture.source);

    this.warmEffects();

    this.unitLayer.sortableChildren = true;
    this.arenaLayer.addChild(this.unitLayer, this.fxLayer);
    this.world.addChild(this.bgLayer, this.arenaLayer);
    this.app.stage.addChild(this.world, this.atmosphereLayer);

    this.buildBackdropAndLighting();
    this.layoutViewport();

    // The canvas is shown at 100% of its host, so its buffer must follow every host size change
    // (not just window resizes) or the whole scene is stretched out of its native aspect ratio.
    const fit = () => {
      this.app.resize();
      this.layoutViewport();
    };
    new ResizeObserver(fit).observe(host);
    window.addEventListener('resize', fit);

    this.app.ticker.add((ticker) => {
      if (this.app.screen.width !== this.viewW || this.app.screen.height !== this.viewH) {
        this.layoutViewport();
      }
      // The pause menu holds time still but keeps drawing, so the window can change size behind it.
      this.tick(isPaused() ? 0 : Math.min(0.05, ticker.deltaMS / 1000) * settings.speed);
    });
  }

  /** Draws one of every effect off screen, so the first hit does not wait for the GPU to compile them. */
  private warmEffects() {
    const scene = new Container();
    const sample = new Sprite(this.vfxTextures.slash);
    sample.filters = [createCharacterGIFilter()];
    const shadow = new Sprite(this.vfxTextures.contactShadow);
    shadow.filters = [createGroundedShadowFilter()];
    scene.addChild(sample, shadow, new Graphics().poly([0, 0, 40, 8, 20, 30]).fill({ color: 0xffffff, alpha: 0.9 }));
    for (const texture of Object.values(this.vfxTextures)) {
      const sprite = new Sprite(texture);
      sprite.blendMode = 'add';
      scene.addChild(sprite);
    }
    scene.addChild(floatingLabel('0123456789', 0xffffff, false), floatingLabel('8', 0xffffff, true));
    this.app.stage.addChild(scene);
    this.app.render();
    scene.destroy({ children: true });
  }

  private held = false;

  setPaused(paused: boolean) {
    this.held = paused;
    this.rest();
  }

  /** Draws only while a battle is on show. Behind a menu it would redraw an empty screen every frame. */
  private rest() {
    const working = this.app.stage.visible && !this.held;
    if (working === this.app.ticker.started) return;
    if (working) this.app.start();
    else {
      this.app.stop();
      this.app.render();
    }
  }

  private buildBackdropAndLighting() {
    const bgTex = Assets.get<Texture>(this.backdropPath);
    this.bgSprite = new Sprite(bgTex);
    this.bgSprite.anchor.set(0.5);
    this.bgLayer.addChild(this.bgSprite);

    const vigTex = makeRadialCanvasTexture(640, [
      [0.5, 'rgba(0, 0, 0, 0.0)'],
      [0.82, 'rgba(6, 4, 12, 0.14)'],
      [1.0, 'rgba(3, 2, 7, 0.4)']
    ]);
    this.vignette = new Sprite(vigTex);
    this.vignette.alpha = 0.5;
    this.atmosphereLayer.addChild(this.vignette);

    this.phaseFlash.alpha = 0;
    this.atmosphereLayer.addChild(this.phaseFlash);
  }

  /**
   * Full-bleed viewport layout:
   * - Background artwork ALWAYS covers 100% of the screen (zero black bars at any landscape ratio).
   * - Arena (units + VFX) scales safely inside the viewport, anchored to the floor line.
   */
  private layoutViewport() {
    this.viewW = Math.max(1, this.app.screen.width);
    this.viewH = Math.max(1, this.app.screen.height);

    this.world.pivot.set(this.viewW / 2, this.viewH / 2);
    this.world.position.set(this.viewW / 2, this.viewH / 2);

    // 1. Full-bleed background cover (with 10% camera-pan overscan)
    if (this.bgSprite) {
      const tex = this.bgSprite.texture;
      const coverScale = Math.max((this.viewW * 1.12) / tex.width, (this.viewH * 1.12) / tex.height);
      this.bgSprite.scale.set(coverScale);
      this.bgSprite.position.set(this.viewW / 2, this.viewH / 2);
    }

    // 2. Responsive arena framing (never crops outer heroes/enemies, never leaves black bars)
    this.arenaScale = Math.min(this.viewW / DESIGN_W, this.viewH / DESIGN_H);
    this.arenaLayer.scale.set(this.arenaScale);
    // Reserve space below the near row for footsteps and their shadows.
    // Taller screens already have this margin from fitting the design width.
    const spare = (this.viewH - DESIGN_H * this.arenaScale) / 2;
    this.arenaLayer.position.set(
      (this.viewW - DESIGN_W * this.arenaScale) / 2,
      spare - Math.max(0, 20 * this.arenaScale - spare)
    );

    for (const unit of this.engine.allUnits) {
      const actor = this.actors.get(unit.id);
      if (actor) {
        actor.targetX = slotX(unit, this.viewW / this.arenaScale);
        actor.root.x = actor.targetX;
      }
    }

    // 3. Full-viewport atmospheric overlays
    this.phaseFlash.clear().rect(0, 0, this.viewW, this.viewH).fill({ color: pixi('floatDamage'), alpha: 1 });
    if (this.vignette) {
      this.vignette.width = this.viewW;
      this.vignette.height = this.viewH;
    }
  }

  private clearTransientEffects() {
    this.scheduledBeats = [];
    this.hitStop.clear();
    this.shakeTime = 0;
    this.punchTime = 0;
    for (const actor of this.actors.values()) {
      actor.resetMotion();
      actor.recoilX = 0;
      actor.flashWith(0xffffff, 0);
    }
    for (const p of this.particles) p.sprite.destroy();
    this.particles = [];
    for (const f of this.floatingLabels) f.text.destroy();
    this.floatingLabels = [];
  }

  sync() {
    const isBattle = this.engine.screen === 'battle';
    this.app.stage.visible = isBattle;
    this.rest();

    // Load behind the Pick 3 or result screen. A menu restart skips those
    // screens, but a new battle still replaces the enemy roster.
    const roster = isBattle ? this.engine.enemies : null;
    const road = this.place();
    if (this.backdropEnemies && this.backdropEnemies !== roster) {
      // Release each departing pack's decoders and shared compressed strips.
      for (const { id, spritePath } of this.backdropEnemies) {
        if (!roster?.some(unit => unit.id === id)) {
          this.actors.get(id)?.destroy();
          this.actors.delete(id);
        }
        if (roster?.some(unit => unit.spritePath === spritePath)) continue;
        this.motionLoads.delete(spritePath);
        this.motions.get(spritePath)?.opening?.destroy();
        this.motions.delete(spritePath);
      }
      if (!isBattle) this.clearTransientEffects();
      void this.changeBackdrop();
    } else if (this.backdropRoad !== road) {
      // The next battlefield loads before the road is chosen, so one with its own landscape replaces it.
      void this.changeBackdrop();
    }
    this.backdropRoad = road;
    if (this.backdropEnemies !== roster) this.phaseLight(roster?.find(u => u.isBoss && u.bossPhaseTwo));
    this.backdropEnemies = roster;
    if (!isBattle) return;
    // A battle taken up again stands where it was left.
    const { ground } = this.engine;
    const here = this.pendingBackdrop ?? this.backdropPath;
    if (!ground) this.engine.setGround(here);
    else if (ground !== here && !this.fixedBackdrop && BATTLE_BACKGROUNDS.includes(ground)) void this.changeBackdrop(ground);

    const all = this.engine.allUnits;
    const missing = all.some((u) => !Assets.cache.has(battleArt(u.spritePath)));
    void this.prepareHudArt(all);
    if (missing) {
      void this.ensureUnitSprites(all);
      return;
    }
    void this.ensureMotions(all);
    const aspectOf = (unit: Combatant) => {
      const tex = Assets.get<Texture>(battleArt(unit.spritePath));
      return tex.width / tex.height;
    };
    const formation = formationFor(all, aspectOf);
    const ids = new Set(all.map((u) => u.id));

    for (const [id, actor] of this.actors) {
      const unit = all.find((u) => u.id === id);
      if (!ids.has(id) || (unit && actor.isDead && unit.currentHP > 0)) {
        actor.destroy();
        this.actors.delete(id);
      }
    }

    const selectedAbility = this.engine.selectedAbility;
    const highlighted = this.engine.highlightedTargetIds;
    const primaryEnemyId = this.engine.primaryTargetEnemyId;
    for (const unit of all) {
      let actor = this.actors.get(unit.id);
      if (!actor) {
        const tex = Assets.get<Texture>(battleArt(unit.spritePath));
        actor = new CombatantActor(
          unit,
          tex,
          this.vfxTextures,
          LANDSCAPE_LIGHTS[this.backdropPath],
          this.motions.get(battleArt(unit.spritePath)),
          (id) => (this.onTapUnit ? this.onTapUnit(id) : this.engine.tapUnit(id)),
          (id) => (this.onHoldUnit ? this.onHoldUnit(id) : this.engine.inspectUnit(id)),
          (id, hovered) => this.onHoverUnit?.(id, hovered),
          (id) => this.onHoldEndUnit?.(id),
          (id) => this.onRightClickUnit?.(id)
        );
        this.unitLayer.addChild(actor.root);
        if (unit.currentHP <= 0) actor.hideFallen();
        this.actors.set(unit.id, actor);
      }

      const pos = stageSlot(unit, aspectOf(unit), formation, this.viewW / this.arenaScale);
      if (actor.targetX !== pos.x || actor.targetY !== pos.y || actor.targetScale !== pos.scale) {
        actor.setRow(pos.front);
        actor.root.position.set(pos.x, pos.y);
        actor.root.scale.set(pos.scale);
        actor.currentScale = pos.scale;
        actor.targetX = pos.x;
        actor.targetY = pos.y;
        actor.targetScale = pos.scale;
      }
      const isActive = unit.id === this.engine.activeUnitId;
      const isTargeted = this.engine.isPlayerTurn && highlighted.has(unit.id);
      const isPrimaryEnemy = unit.id === primaryEnemyId && this.engine.isPlayerTurn;
      const readyKind: AbilityKind | null =
        unit.id === this.engine.caster?.id && this.engine.isPlayerTurn ? (selectedAbility?.kind ?? null) : null;
      if (readyKind) actor.prepareAttack();
      const readyAccent = selectedAbility?.accentHex ?? 0xffe485;

      actor.setInteractiveCursor(!this.engine.inEnemySequence && (this.engine.isPlayerTurn || unit.isHero));
      actor.syncData(
        unit,
        isActive,
        isTargeted,
        isPrimaryEnemy,
        pos.front,
        readyKind,
        readyAccent
      );
    }

    const ev = this.engine.latestAnimationEvent;
    if (!ev) {
      if (this.lastEventId !== -1) {
        this.lastEventId = -1;
        this.clearTransientEffects();
      }
    } else if (ev.id !== this.lastEventId) {
      this.lastEventId = ev.id;
      this.playAnimationEvent(ev);
    }
  }

  /** Highlight a combatant from external HUD hover (e.g. hovering its turn-ribbon medallion). */
  setHoveredUnit(id: string | null) {
    for (const [uid, actor] of this.actors) {
      actor.isHovered = uid === id;
    }
  }

  /**
   * Where a combatant is on screen, in CSS pixels, for the DOM HUD:
   * feet position, head height and scale of its resting slot.
   */
  unitAnchor(id: string, spanPx = 0): { x: number; y: number; headY: number; artTop: number; scale: number; fg: boolean } | null {
    const actor = this.actors.get(id);
    if (!actor || actor.root.destroyed) return null;
    // Read the resting pose and layout, never the live figure or camera, so the HUD holds still.
    const { x: left, y: top } = this.arenaLayer.position;
    const y = top + actor.targetY * this.arenaScale;
    return {
      x: left + actor.targetX * this.arenaScale,
      y,
      headY: y + actor.restHead * this.arenaScale,
      artTop: y + actor.restTop(Math.max(2, spanPx) / this.arenaScale) * this.arenaScale,
      scale: actor.targetScale, fg: actor.isForeground
    };
  }

  private scheduleBeat(delaySec: number, run: () => void, ready?: () => boolean) {
    this.scheduledBeats.push({ remaining: delaySec, run, ready });
  }

  private playAnimationEvent(ev: BattleAnimationEvent) {
    if (ev.tick) {
      this.playTick(ev);
      return;
    }
    const actor = this.actors.get(ev.actorId);
    if (!actor) return;

    const isHero = ev.actorId.startsWith('hero_');
    const dir = isHero ? 1 : -1;
    const isSupport = ev.impact === 'heal' || ev.impact === 'support' || ev.impact === 'parry' || ev.impact === 'forge' || ev.vfx === 'riposte' || ev.vfx === 'swornWard' || ev.vfx === 'prismaticMantle';
    const firstTarget = ev.targetIds.length ? this.actors.get(ev.targetIds[0]) : undefined;

    const impact = actor.playAction(ev.vfx, ev.actorId !== this.engine.activeUnitId, ev.basicAccent !== undefined);
    const animated = impact !== null;
    const reach = isSupport ? 12 : ev.impact === 'claw' ? 64 : ev.impact === 'blunt' ? 46 : ev.impact === 'hit' || ev.impact === 'bleed' ? 54 : 23;
    if (!animated && ev.vfx !== 'riposte' && !reducedMotion()) actor.strike(reach * dir);

    // Trigger on the displayed pose, with a deadline in case decoding stalls.
    this.scheduleBeat(impact ? impact.deadline : STRIKE_IMPACT, () => {
      sound.playImpact(ev.impact, ev.isUltimate, ev.accent);
      if (impact?.origin && firstTarget && ev.basicAccent !== undefined) {
        const scale = actor.baseSpriteScale * actor.currentScale;
        this.strikeTrace(actor.root.x + impact.origin.x * scale, actor.root.y + impact.origin.y * scale,
          firstTarget, ev.basicAccent);
      }
      this.spawnStylisedVFX(ev.vfx, ev.targetIds, ev.isUltimate, ev.basicAccent);
      this.shakeIntensity = settings.shake && !reducedMotion() ? ev.screenShake : 0;
      this.shakeTime = ev.isUltimate ? 0.34 : 0.22;

      if (firstTarget && !isSupport && !reducedMotion()) {
        this.punchTime = ev.isUltimate ? 0.36 : 0.22;
        this.punchZoom = ev.isUltimate ? 1.12 : 1.07;
        this.punchY = -14;
      }

      for (const tid of ev.targetIds) {
        const tActor = this.actors.get(tid);
        if (!tActor) continue;
        if (isSupport) {
          tActor.flashWith(0xfff0b3, 0.6);
        } else {
          const force = ev.isUltimate ? 44 : ev.impact === 'blunt' ? 36 : ev.impact === 'sting' ? 10 : 25;
          tActor.recoilX = reducedMotion() ? 0 : force * dir * (this.engine.unitById(tid)?.isBoss ? 0.45 : 1);
          tActor.flashWith(0xfff4e2);
        }
        if (tActor.fall()) sound.playFall();
      }

      for (const spec of ev.floatingTexts) {
        this.spawnFloatingNumber(spec);
      }

      if (ev.bossPhaseShift) this.turnLight();
      if (!isSupport && firstTarget) {
        const heavy = ev.isUltimate || ev.bossPhaseShift || ev.targetIds.some((id) => this.actors.get(id)?.isDead);
        this.hitStop.hit(heavy ? 0.1 : 0.055);
        rumble(heavy ? 1 : 0.5, heavy ? 220 : 110);
      }
    }, impact?.ready);
  }

  /** Carry the change of light past the impact until the party leaves this ground. */
  private phaseLight(boss?: Combatant) {
    if (!this.bgSprite) return;
    const status = boss?.bossPhase?.status;
    const light = status === 'Gilded' ? 'flamePale' : status === 'Unblinking' ? 'allySoft'
      : status === 'Submerged' ? 'blockHi' : status === 'Resonant' ? 'bossPale' : 'opalGlow';
    this.bgSprite.tint = boss ? pixi(light) : pixi('floatDamage');
    this.phaseFlash.tint = pixi(light);
  }

  private turnLight() {
    this.phaseLight(this.engine.enemies.find(u => u.isBoss && u.bossPhaseTwo));
    this.phaseFlash.alpha = reducedMotion() ? 0 : 0.55;
  }

  /** Damage over time, Thorns and skipped turns: numbers and a flinch, with nobody performing. */
  private playTick(ev: BattleAnimationEvent) {
    this.scheduleBeat(0.12, () => {
      sound.playImpact(ev.impact, false, ev.accent);
      for (const tid of ev.targetIds) {
        const tActor = this.actors.get(tid);
        if (!tActor) continue;
        tActor.flashWith(0xfff4e2, 0.6);
        if (tActor.fall()) sound.playFall();
      }
      this.shakeIntensity = settings.shake && !reducedMotion() ? ev.screenShake : 0;
      this.shakeTime = 0.16;
      for (const spec of ev.floatingTexts) {
        this.spawnFloatingNumber(spec);
      }
      if (ev.bossPhaseShift) this.turnLight();
    });
  }

  // A short ink wedge bridges the gap between formations. Anchor at the
  // target so the tail collapses toward the hit as the attacker recovers.
  private strikeTrace(x: number, y: number, target: CombatantActor, color: number) {
    const tx = target.targetX;
    const ty = Math.min(540, target.targetY - target.baseHeight * target.targetScale * 0.56);
    const d = Math.hypot(tx - x, ty - y);
    if (d < 48) return;
    const trace = new Graphics()
      .poly([-d, 0, -d * 0.22, -7, 14, 0, -d * 0.38, 5]).fill({ color, alpha: 0.9 })
      .poly([-d * 0.93, 0, -d * 0.18, -3, 12, 0, -d * 0.4, 2]).fill(0xfff7db)
      .poly([-d * 0.76, 9, -d * 0.56, 11, -d * 0.14, 5]).fill(color)
      .poly([-d * 0.65, -11, -d * 0.25, -13, -d * 0.05, -6]).fill(color);
    trace.position.set(tx, ty);
    trace.rotation = Math.atan2(ty - y, tx - x);
    this.fxLayer.addChild(trace);
    this.particles.push({
      sprite: trace, vx: 0, vy: 0, vRot: 0, scaleStart: 1.1, scaleEnd: 0.25,
      alphaStart: 1, life: 0, maxLife: 0.14
    });
  }

  private spawnStylisedVFX(style: VFXStyle, targetIds: string[], isUlt: boolean, accent?: number) {
    const colorMap: Record<VFXStyle, number> = {
      rapierLunge: 0xeee4cf,
      riposte: 0xe6d2a6,
      coupDeGrace: 0xfff1d6,
      bloodLance: 0xff3b5c,
      sanguineTithe: 0xe0213f,
      crimsonCommunion: 0xff1e45,
      pommelRebuke: 0xf2e6c8,
      swornWard: 0x6ed6d0,
      prismaticMantle: 0xa7e8ff,
      dreadMist: 0xa64dff,
      shadowClaw: 0xd94b75,
      seraphJudgement: 0xc266ff
    };
    const col = accent ?? colorMap[style];

    for (const tid of targetIds) {
      const actor = this.actors.get(tid);
      if (!actor) continue;
      const cx = actor.targetX;
      // Scale VFX impact height with actor scale so foreground close-ups get chest-level impacts (never clipped off bottom!)
      const cy = Math.min(540, actor.targetY - actor.baseHeight * actor.targetScale * 0.56);

      if (style === 'seraphJudgement') {
        const p = new Sprite(this.vfxTextures.pillar);
        p.anchor.set(0.5, 0.85);
        p.tint = col;
        p.blendMode = 'add';
        p.position.set(cx, cy + 120);
        this.fxLayer.addChild(p);
        this.particles.push({
          sprite: p,
          vx: 0,
          vy: 0,
          vRot: 0,
          scaleStart: isUlt ? 1.38 : 1.0,
          scaleEnd: 0.12,
          alphaStart: 0.94,
          life: 0,
          maxLife: 0.42
        });
      } else if (
        style === 'riposte' ||
        style === 'swornWard' ||
        style === 'prismaticMantle' ||
        style === 'dreadMist' ||
        style === 'crimsonCommunion'
      ) {
        const r = new Sprite(this.vfxTextures.ring);
        r.anchor.set(0.5);
        r.tint = col;
        r.blendMode = 'add';
        r.position.set(cx, cy);
        this.fxLayer.addChild(r);
        this.particles.push({
          sprite: r,
          vx: 0,
          vy: 0,
          vRot: 0.9,
          scaleStart: 0.3,
          scaleEnd: isUlt ? 1.6 : 1.05,
          alphaStart: 0.96,
          life: 0,
          maxLife: 0.34
        });
      } else {
        const s = new Sprite(this.vfxTextures.slash);
        s.anchor.set(0.5);
        s.tint = col;
        s.blendMode = 'add';
        s.position.set(cx, cy);
        s.rotation = (Math.random() - 0.5) * 0.45;
        this.fxLayer.addChild(s);
        this.particles.push({
          sprite: s,
          vx: 0,
          vy: 0,
          vRot: 0.25,
          scaleStart: 0.65,
          scaleEnd: isUlt ? 1.75 : 1.2,
          alphaStart: 1.0,
          life: 0,
          maxLife: 0.24
        });
      }

      const count = isUlt ? 24 : 14;
      const isDread = style === 'dreadMist' || style === 'seraphJudgement';
      const burstTex = isDread ? this.vfxTextures.mist : this.vfxTextures.shard;
      for (let i = 0; i < count; i++) {
        const sp = new Sprite(burstTex);
        sp.anchor.set(0.5);
        sp.tint = i % 4 === 0 ? 0xffffff : col;
        sp.blendMode = 'add';
        sp.position.set(cx, cy);
        this.fxLayer.addChild(sp);
        const ang = Math.random() * Math.PI * 2;
        const spd = 120 + Math.random() * 260;
        this.particles.push({
          sprite: sp,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          vRot: isDread ? (Math.random() - 0.5) * 2.4 : 0,
          scaleStart: 0.26 + Math.random() * 0.34,
          scaleEnd: 0.04,
          alphaStart: 0.95,
          life: 0,
          maxLife: 0.28 + Math.random() * 0.26,
          orientToVelocity: !isDread
        });
      }
    }
  }

  private spawnFloatingNumber({ targetId, text: label, colorHex, isLarge, sanity }: FloatingTextSpec) {
    const actor = this.actors.get(targetId);
    const anchor = this.unitAnchor(targetId, 118);
    if (!actor || !anchor) return;
    const txt = floatingLabel(label, colorHex, !!isLarge);
    txt.anchor.set(0.5);
    // Numbers rise from just over the struck unit's head, clear of the hit effect on its body,
    // and stack when several land on one unit at once.
    const stacked = this.floatingLabels.filter((f) => f.targetId === targetId && f.life < 0.3).length;
    const y = sanity ? Math.max(152 * this.arenaScale, anchor.artTop - 70 * this.arenaScale) : Math.max(150, anchor.artTop + 40);
    const at = this.fxLayer.toLocal({ x: anchor.x, y });
    txt.position.set(at.x + (stacked % 2 ? 26 : -6), at.y + stacked * 34);
    this.fxLayer.addChild(txt);
    this.floatingLabels.push({ text: txt, targetId, vy: -34, life: 0, maxLife: 1.3 });
  }

  private tick(dt: number) {
    if (!this.app.stage.visible) return;
    if (dt > 0) {
      for (let i = this.scheduledBeats.length - 1; i >= 0; i--) {
        const b = this.scheduledBeats[i];
        b.remaining -= dt;
        if (b.remaining <= 0 || b.ready?.()) {
          this.scheduledBeats.splice(i, 1);
          b.run();
        }
      }
    }

    // The camera and the numbers keep moving through a hit. Only the figures and their effects hold.
    const acting = this.hitStop.advance(dt);
    for (const actor of this.actors.values()) {
      actor.update(acting, this.vfxTextures, this.particles, this.fxLayer);
    }

    if (this.phaseFlash.alpha > 0) {
      this.phaseFlash.alpha = Math.max(0, this.phaseFlash.alpha - dt * 0.9);
    }

    const camLerp = approach(7, dt);
    // Keep the camera still during selection and turn changes. Punch only on impact.
    const goalY = this.punchTime > 0 ? this.punchY : 0;
    const goalScale = this.punchTime > 0 ? this.punchZoom : 1;
    if (this.punchTime > 0) this.punchTime -= dt;

    this.camY += (goalY - this.camY) * camLerp;
    this.camScale += (goalScale - this.camScale) * camLerp;

    let sx = 0;
    let sy = 0;
    if (this.shakeTime > 0) {
      this.shakeTime -= dt;
      // A decaying wave reads the same at 60 and 240 fps. Random offsets each frame would only jitter faster.
      const fade = Math.max(0, this.shakeTime) / SHAKE_FADE;
      const swing = Math.min(1, fade);
      sx = Math.sin(this.shakeTime * 96) * swing * Math.min(this.shakeIntensity, 8 * this.arenaScale);
      sy = Math.sin(this.shakeTime * 127 + 1) * swing * 0.6 * this.shakeIntensity;
    }
    this.world.position.set(this.viewW / 2 + sx, this.viewH / 2 + this.camY + sy);
    this.world.scale.set(this.camScale);

    // Ambient embers across full viewport
    this.ambientTimer += dt;
    if (this.ambientTimer > 0.3 && this.ambientMotes.length < 26) {
      this.ambientTimer = 0;
      const isEmber = Math.random() < 0.8;
      const sp = new Sprite(this.vfxTextures.ember);
      sp.anchor.set(0.5);
      sp.tint = isEmber ? 0xffcb66 : 0x8fa0bf;
      sp.blendMode = 'add';
      sp.position.set(
        isEmber ? Math.random() * this.viewW * 0.55 : Math.random() * this.viewW,
        this.viewH * (0.58 + Math.random() * 0.4)
      );
      this.bgLayer.addChild(sp);
      this.ambientMotes.push({
        sprite: sp,
        vx: (Math.random() - 0.5) * 18,
        vy: -(24 + Math.random() * 34),
        vRot: 0,
        scaleStart: isEmber ? 0.14 : 0.1,
        scaleEnd: 0.03,
        alphaStart: isEmber ? 0.65 : 0.3,
        life: 0,
        maxLife: 3.5 + Math.random() * 2.5
      });
    }

    this.stepParticles(this.particles, acting);
    this.stepParticles(this.ambientMotes, dt);

    for (let i = this.floatingLabels.length - 1; i >= 0; i--) {
      const f = this.floatingLabels[i];
      f.life += dt;
      f.text.y += f.vy * dt;
      // A quick pop in, a steady hold, then a fade over the last 40%.
      f.text.scale.set(f.life < 0.12 ? 1.25 - (f.life / 0.12) * 0.25 : 1);
      f.text.alpha = Math.min(1, Math.max(0, (f.maxLife - f.life) / (f.maxLife * 0.4)));
      if (f.life >= f.maxLife) {
        f.text.destroy();
        this.floatingLabels.splice(i, 1);
      }
    }
  }

  private stepParticles(list: VFXSpriteParticle[], dt: number) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      const ratio = Math.min(1, p.life / p.maxLife);
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      if (p.orientToVelocity) {
        p.sprite.rotation = Math.atan2(p.vy, p.vx) + Math.PI / 2;
      } else {
        p.sprite.rotation += p.vRot * dt;
      }
      p.sprite.alpha = p.alphaStart * (1 - ratio);
      const s = p.scaleStart + (p.scaleEnd - p.scaleStart) * ratio;
      p.sprite.scale.set(s);
      if (p.life >= p.maxLife) {
        p.sprite.destroy();
        list.splice(i, 1);
      }
    }
  }
}
