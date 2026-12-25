import { approach } from './easing';
import { battleArt, heroMeasurements } from './heroScale';
import { CENTRE_GAP, MIDLINE } from './staging';
import { Container, type Filter, Graphics, MeshPlane, Rectangle, Sprite, type Texture } from 'pixi.js';
import { type AlphaMask, alphaMaskFor } from './alphaMask';
import { getEffectiveSanityTier, SANITY_DIRE, SANITY_LUCID, SANITY_MAX } from './engine';
import { castProfile, contactPoints, FOOTING, type Footing, type LandscapeLight, type Pose, projectShadow } from './grounding';
import {
  applyLandscapeLight,
  createCharacterGIFilter,
  createGroundedShadowFilter,
  setGroundedShadowAlpha,
  setHaze,
  updateCharacterGIFilter
} from './shaders';
import { type Motion, type MotionSet, MotionWindow } from './motion';

import { reducedMotion } from './settings';
import type { AbilityKind, Combatant, SanityTier, VFXStyle } from './types';
import type { StylisedVFXTextures } from './vfxTextures';

export interface VFXSpriteParticle {
  sprite: Sprite | Graphics;
  vx: number;
  vy: number;
  vRot: number;
  scaleStart: number;
  scaleEnd: number;
  alphaStart: number;
  life: number;
  maxLife: number;
  orientToVelocity?: boolean;
}

/** Beats of a strike by a combatant without its own attack animation, in seconds. */
const WINDUP = 0.13;
/** The blow lands here. Effects, sound and recoil share this beat. */
export const STRIKE_IMPACT = 0.235;
const HOLD = 0.06;
const RECOVERY = 0.34;
/** A struck figure turns pale for this long, in seconds, fading as it goes. */
const FLASH = 0.16;
/** A fallen figure flakes away over this long. */
const FALL = 0.78;
/** The engine settles a death before the blow is seen to land. Without a blow to wait for, the figure falls after this. */
const FALL_ANYWAY = 0.9;

const easeOut = (t: number) => 1 - (1 - t) ** 2;
const easeIn = (t: number) => t * t * t;
const easeInOut = (t: number) => t * t * (3 - 2 * t);

/** Reach of a strike over time: -1 is fully drawn back and 1 is full extension. */
export function strikeReach(t: number): number {
  if (t <= 0) return 0;
  if (t < WINDUP) return -0.34 * easeOut(t / WINDUP);
  if (t < STRIKE_IMPACT) return -0.34 + 1.34 * easeIn((t - WINDUP) / (STRIKE_IMPACT - WINDUP));
  if (t < STRIKE_IMPACT + HOLD) return 1;
  const back = (t - STRIKE_IMPACT - HOLD) / RECOVERY;
  return back >= 1 ? 0 : 1 - easeInOut(back);
}

export class CombatantActor {
  readonly id: string;
  readonly isHero: boolean;
  readonly isBoss: boolean;
  readonly baseHeight: number;
  readonly root = new Container();

  // 2.5D Grounded Lighting & Shadow stack (zero glowing rim borders!)
  private readonly footing: Footing;
  private readonly turnLight: Sprite;
  private readonly cast: MeshPlane;
  private readonly contacts: Sprite[] = [];
  private castOpacity = 0;
  private light: LandscapeLight;
  private pose?: Pose;
  private playback?: MotionWindow;
  private motion: Motion = 'idle';
  private motionTime: number;
  private readonly idleOffset: number;
  private motionFrame = -1;
  private front = false;
  private leavingParry = false;
  private waitingFrame: number | null = null;
  readonly shadowFilter: Filter;
  readonly sprite: Sprite;
  /** Holds the drawing on show and, during a fast action, the next one fading in over it. */
  private readonly art = new Container();
  private readonly nextSprite: Sprite;
  /** Taps and the health bar follow the still artwork, so neither moves with the animation. */
  private readonly hit = new Container();
  readonly giFilter: Filter;
  readonly sanityHalo = new Graphics();
  private readonly feet = new Container();

  private readonly body = new Container();

  readonly baseSpriteScale: number;
  /** Opacity map of the still artwork (hit-testing and health-bar placement). */
  readonly mask: AlphaMask | null;

  targetX = 0;
  targetY = 0;
  targetScale = 1;
  currentScale = 1;
  private recoilOffset = 0;
  private strikeTime = -1;
  private strikeDistance = 0;

  recoilX = 0;
  private flash = 0;
  private flashHex = 0xffffff;
  private baseTint = 0xffffff;
  private currentSpotlight = 0;
  private targetSpotlight = 0;
  private focusTintHex = 0xf4e3b8;

  isDead = false;
  private falling = -1;
  private fallWait = 0;
  isForeground = false;
  isHovered = false;
  private isPressed = false;
  private pressBlend = 0;
  private tapPulse = 0;
  private hoverHoldTimer = 0;
  private hoverBlend = 0;
  readyKind: AbilityKind | null = null;
  readyAccent = 0xebd18b;
  sanityValue = SANITY_MAX;
  sanityTier: SanityTier = 'lucid';

  isTargeted = false;
  isPrimaryTarget = false;
  isActive = false;
  private wispTimer = 0;
  private flakeTimer = 0;
  private readyMoteTimer = 0;
  private holdTimer: number | null = null;

  constructor(
    unit: Combatant,
    private readonly staticArt: Texture,
    vfxTex: StylisedVFXTextures,
    light: LandscapeLight,
    motions: MotionSet | undefined,
    onTap: (id: string) => void,
    onHoldInspect: (id: string) => void,
    onHoverChange: (id: string, hovered: boolean) => void,
    onHoldEnd: (id: string) => void = () => {},
    onRightClick: (id: string) => void = () => {}
  ) {
    if (motions) this.playback = new MotionWindow(motions);
    const tex = this.staticArt;
    this.light = light;
    this.id = unit.id;
    this.isHero = unit.isHero;
    this.isBoss = unit.isBoss;
    // Opposite flanks can be copies of the same creature. Keep their
    // gestures out of step without consuming the simulation's random stream.
    this.idleOffset = !unit.isHero && unit.slotIndex === 2 ? 2.75 : 0;
    this.motionTime = this.idleOffset;
    this.baseHeight = unit.baseHeight;
    const measured = heroMeasurements.get(unit.spritePath);
    this.baseSpriteScale = measured
      ? (unit.baseHeight * measured.optical) / measured.body
      : unit.baseHeight / Math.max(1, tex.height);

    // Spill light onto the floor beneath the cast and contact shadows.
    this.turnLight = new Sprite(vfxTex.contactShadow);
    this.turnLight.anchor.set(0.5);
    this.turnLight.width = unit.baseHeight * 0.98;
    this.turnLight.height = unit.baseHeight * 0.26;
    this.turnLight.blendMode = 'add';
    this.turnLight.tint = 0xffc46a;
    this.turnLight.alpha = 0;
    this.root.addChild(this.turnLight);

    this.footing = FOOTING[battleArt(unit.spritePath)] ?? { contacts: [] };
    this.cast = new MeshPlane({ texture: tex, verticesX: this.footing.contacts.length * 2 + 2, verticesY: 2 });
    // Geometry stays in original sprite coordinates even with smaller atlas cells.
    this.cast.autoResize = false;
    this.cast.scale.set(this.baseSpriteScale);
    this.shadowFilter = createGroundedShadowFilter();
    this.cast.filters = [this.shadowFilter];
    this.root.addChild(this.cast);

    for (let i = 0; i < this.footing.contacts.length; i++) {
      const contact = new Sprite(vfxTex.contactShadow);
      contact.anchor.set(0.5);
      this.contacts.push(contact);
      this.feet.addChild(contact);
    }
    this.root.addChild(this.feet);

    // Diegetic Sanity Halo behind head (Afflicted or Virtuous)
    this.sanityHalo.y = -unit.baseHeight * 0.78;
    this.sanityHalo.visible = false;
    this.body.addChild(this.sanityHalo);

    // Main Character Sprite: 100% grounded at y = 0, Retina 2.5D GI shader (NO glowing rim borders!)
    this.sprite = new Sprite(tex);
    this.sprite.anchor.set(0.5, 1.0);
    this.sprite.position.set(0, 0);
    this.sprite.scale.set(this.baseSpriteScale);
    this.sprite.eventMode = 'none';
    this.nextSprite = new Sprite(tex);
    this.nextSprite.anchor.set(0.5, 1.0);
    // Inside the filter, adding two drawings weighted to one gives an exact blend.
    this.nextSprite.blendMode = 'add';
    this.nextSprite.visible = false;
    this.nextSprite.eventMode = 'none';
    this.art.addChild(this.sprite, this.nextSprite);
    this.giFilter = createCharacterGIFilter();
    this.setLandscapeLight(light);
    this.art.filters = [this.giFilter];
    this.hit.scale.set(this.baseSpriteScale);
    this.hit.position.copyFrom(this.sprite.position);
    this.hit.eventMode = 'static';
    this.hit.cursor = 'pointer';
    // Only the painted artwork is tappable: taps on transparent areas fall through to whoever is behind.
    this.mask = alphaMaskFor(tex);
    this.hit.hitArea = this.mask ?? new Rectangle(-tex.width / 2, -tex.height, tex.width, tex.height);

    this.hit.on('pointerover', () => {
      this.isHovered = true;
      this.hoverHoldTimer = 0.24;
      onHoverChange(this.id, true);
    });
    this.hit.on('pointerout', () => {
      this.isHovered = false;
      onHoverChange(this.id, false);
    });

    let didHold = false;
    this.hit.on('pointerdown', (ev) => {
      if (ev.button === 2) {
        onRightClick(this.id);
        return;
      }
      if (ev.button !== 0) return;
      didHold = false;
      this.isPressed = true;
      if (this.holdTimer !== null) window.clearTimeout(this.holdTimer);
      this.holdTimer = window.setTimeout(() => {
        this.holdTimer = null;
        didHold = true;
        this.isPressed = false;
        onHoldInspect(this.id);
      }, 320);
    });
    const clearHold = () => {
      this.isPressed = false;
      if (this.holdTimer !== null) {
        window.clearTimeout(this.holdTimer);
        this.holdTimer = null;
      }
      if (didHold) {
        didHold = false;
        onHoldEnd(this.id);
      }
    };
    this.hit.on('pointerup', (ev) => {
      if (ev.button !== 0) return;
      const held = didHold;
      clearHold();
      if (!held) {
        this.tapPulse = 1;
        onTap(this.id);
      }
    });
    this.hit.on('pointerupoutside', clearHold);
    this.hit.on('pointercancel', clearHold);

    this.body.addChild(this.art, this.hit);
    this.root.addChild(this.body);
  }

  setInteractiveCursor(interactive: boolean) {
    this.hit.cursor = interactive ? 'pointer' : 'default';
  }

  /** The rear row stands in more of the landscape's air. */
  setRow(front: boolean) {
    this.front = front;
    this.layer();
    setHaze(this.giFilter, front ? 0 : 0.08);
  }

  /** A thrust passes in front of the row, never into a companion's back. */
  private layer() {
    this.root.zIndex = this.motion === 'lunge' ? 3 : this.front ? 2 : 1;
  }

  setLandscapeLight(light: LandscapeLight) {
    this.light = light;
    for (const contact of this.contacts) contact.tint = light.shade;
    this.updateGrounding();
  }

  private updateGrounding() {
    const { width, height } = this.staticArt;
    const { positions, uvs } = projectShadow(width, height, this.footing.contacts, this.light, this.pose);
    this.cast.geometry.positions = positions;
    this.cast.geometry.uvs = uvs;
    const scale = this.baseSpriteScale;
    const profile = castProfile(this.footing, this.light, height, this.pose);
    this.cast.position.set(profile.x * scale, profile.y * scale);
    this.castOpacity = this.light.opacity * profile.strength;
    applyLandscapeLight(this.giFilter, this.shadowFilter, this.light, profile.softness);
    const bounds = this.pose?.bounds;
    this.sprite.x = bounds ? (bounds.left + bounds.width / 2 - width / 2) * scale : 0;
    this.sprite.y = ((bounds?.bottom ?? 0) - profile.elevation) * scale;
    this.sprite.scale.set(scale * (bounds?.height ?? height) / this.sprite.texture.height);
    contactPoints(this.footing, this.pose).forEach((point, i) => {
      const contact = this.contacts[i];
      contact.position.set((point.x - width / 2) * scale, 0.5 - point.rise * scale);
      contact.width = point.radius * scale * 2.8;
      contact.height = 9 * point.spread;
      contact.alpha = point.opacity * (this.footing.spectral ? 1 / 1.1 : 1);
    });
  }

  attachMotion(set: MotionSet) {
    this.playback ??= new MotionWindow(set);
  }

  private startMotion(name: Motion) {
    this.motion = name;
    this.layer();
    this.leavingParry = false;
    this.motionTime = name === 'idle' ? this.idleOffset : 0;
    this.motionFrame = -1;
    this.waitingFrame = null;
  }

  /** An unspent parry goes back to the guard through its own drawings. */
  private leaveParry() {
    const clip = this.playback?.set.clips.riposte;
    if (this.motion !== 'riposte' || this.leavingParry || !clip) return;
    this.leavingParry = true;
    this.waitingFrame = null;
    this.motionTime = Math.min(this.motionTime, (clip.cells * clip.paths.length - 1) / clip.fps);
  }

  playAction(style: VFXStyle, counter: boolean, basic: boolean) {
    if (!this.playback || this.playback.failed) return null;
    let action: Motion;
    if (basic && this.playback.set.clips.basic) action = 'basic';
    else if (style === 'rapierLunge') action = 'lunge';
    else if (style === 'riposte') action = 'riposte';
    else return null;
    const clip = this.playback.set.clips[action];
    if (!clip) return null;
    this.startMotion(action);
    // The parry already holds the blade out, so the counter skips the coil.
    const from = counter ? clip.counterFrom ?? 0 : 0;
    this.motionTime = from / clip.fps;
    this.advanceMotion(0, this.playback);
    // The answer has to be ready the moment a blow lands on the parry.
    if (action === 'riposte') this.playback.prime('lunge', this.playback.set.clips.lunge?.counterFrom);
    const impact = clip.impact ?? 0;
    return {
      origin: clip.origin,
      ready: () => this.motion === action && this.motionFrame >= impact,
      deadline: (impact - from) / clip.fps + 0.08
    };
  }

  inspectMotion() {
    return {
      motion: this.motion,
      frame: this.motionFrame,
      castTexture: this.cast.texture,
      contacts: this.contacts.map(c => [c.x, c.y] as const),
      decodedStrips: this.playback?.decodedStripCount ?? 0
    };
  }

  /** Shows a blow or a blessing landing on the figure. */
  flashWith(hex: number, strength = 1) {
    this.flashHex = hex;
    this.flash = strength;
  }

  /** Starts a dead figure's fall, on the blow that killed it. Says whether it fell just now. */
  fall(): boolean {
    if (!this.isDead || this.falling >= 0) return false;
    this.falling = 0;
    return true;
  }

  /** For a combatant that was already dead when the stage first drew it. */
  hideFallen() {
    this.falling = FALL;
    this.root.visible = false;
  }

  private updateFall(dt: number, vfxTex: StylisedVFXTextures, particles: VFXSpriteParticle[], fxParent: Container) {
    if (this.falling >= FALL) return;
    this.falling = Math.min(FALL, this.falling + dt);
    const burn = this.falling / FALL;
    if (burn >= 1) {
      this.root.visible = false;
      this.resetMotion();
      return;
    }
    this.recoilOffset += (this.recoilX - this.recoilOffset) * approach(12, dt);
    this.recoilX *= 0.001 ** dt;
    this.root.x = this.targetX + this.recoilOffset;
    this.flash = Math.max(0, this.flash - dt / FLASH);
    this.feet.alpha = 1 - burn;
    this.sanityHalo.visible = false;
    setGroundedShadowAlpha(this.shadowFilter, this.castOpacity * (1 - burn));
    updateCharacterGIFilter(this.giFilter, { spotlight: 0, focusTintHex: this.focusTintHex, flash: this.flash * 0.8, flashHex: this.flashHex, burn });
    if (reducedMotion()) return;
    this.flakeTimer += dt;
    while (this.flakeTimer > 0.018) {
      this.flakeTimer -= 0.018;
      this.spawnFlake(burn, vfxTex, particles, fxParent);
    }
  }

  /** A flake of ink lifts from the edge the fall has reached. */
  private spawnFlake(burn: number, vfxTex: StylisedVFXTextures, particles: VFXSpriteParticle[], fxParent: Container) {
    const height = this.baseHeight * this.currentScale;
    const width = Math.min(this.staticArt.width * this.baseSpriteScale, this.baseHeight * 0.7) * this.currentScale;
    const lit = Math.random() < 0.4;
    const flake = new Sprite(vfxTex.shard);
    flake.anchor.set(0.5);
    flake.tint = lit ? [0xf6d9ef, 0xc9f0ea, 0xfbe8c4][Math.floor(Math.random() * 3)] : 0x15101c;
    flake.blendMode = lit ? 'add' : 'normal';
    flake.rotation = Math.random() * Math.PI * 2;
    flake.position.set(
      this.root.x + (Math.random() - 0.5) * width * 0.62,
      this.root.y - height * (1 - burn) + (Math.random() - 0.4) * height * 0.24
    );
    fxParent.addChild(flake);
    particles.push({
      sprite: flake,
      vx: (this.isHero ? -1 : 1) * (18 + Math.random() * 60),
      vy: -(30 + Math.random() * 90),
      vRot: (Math.random() - 0.5) * 7,
      scaleStart: 0.12 + Math.random() * 0.2,
      scaleEnd: 0.02,
      alphaStart: lit ? 0.9 : 0.8,
      life: 0,
      maxLife: 0.5 + Math.random() * 0.5
    });
  }

  resetMotion() {
    this.strikeTime = -1;
    this.showBlend(null, 0);
    if (!this.playback) return;
    this.startMotion('idle');
    this.showFrame(this.staticArt);
    this.playback.clear();
  }

  /** Decodes the opening of an attack before it is chosen, so it starts on the press. */
  prepareAttack() {
    const clips = this.playback?.set.clips;
    if (clips?.basic) this.playback!.prime('basic');
    else if (clips?.lunge) this.playback!.prime('lunge');
  }

  /** A blow from a combatant without its own attack animation: draw back, strike, hold, return. */
  strike(distance: number) {
    this.strikeTime = 0;
    this.strikeDistance = distance;
  }

  /** Where the resting artwork begins above the feet, in stage units, across a span centred on the unit. */
  restTop(span: number) {
    const half = span / 2 / (this.baseSpriteScale * this.targetScale);
    const top = this.mask?.topBetween(-half, half);
    const local = top === undefined ? this.restHead / this.targetScale : this.hit.y + top * this.baseSpriteScale;
    return local * this.targetScale;
  }

  get restHead() {
    return ((this.isHero ? 0 : this.hit.y) - this.baseHeight * 0.92) * this.targetScale;
  }

  /** Fades the next drawing in, for clips drawn at fewer frames than the display shows. */
  private showBlend(next: Texture | null, amount: number) {
    this.nextSprite.visible = !!next;
    this.sprite.alpha = next ? 1 - amount : 1;
    if (!next) return;
    this.nextSprite.texture = next;
    this.nextSprite.alpha = amount;
    this.nextSprite.position.copyFrom(this.sprite.position);
    this.nextSprite.scale.copyFrom(this.sprite.scale);
    this.nextSprite.tint = this.sprite.tint;
  }

  private showFrame(texture: Texture, pose?: Pose) {
    this.sprite.texture = texture;
    this.cast.texture = texture;
    if (this.pose !== pose) {
      this.pose = pose;
      this.updateGrounding();
    } else {
      this.sprite.scale.set(this.baseSpriteScale * (pose?.bounds?.height ?? this.staticArt.height) / texture.height);
    }
  }

  private advanceMotion(dt: number, window: MotionWindow) {
    let clip = window.set.clips[this.motion];
    if (!clip) return;
    const duration = clip.cells * clip.paths.length / clip.fps;
    // Let the first requested strip arrive before advancing the action.
    // A slow device still follows the clock once playback is underway.
    if (this.motionFrame >= 0 || this.motion === 'idle') this.motionTime += this.leavingParry ? -dt * 1.5 : dt;
    if (this.motion === 'idle') this.motionTime %= duration;
    if ((this.leavingParry && this.motionTime <= 0) ||
      ((this.motion === 'lunge' || this.motion === 'basic') && this.motionTime >= duration)) {
      this.startMotion('idle');
      clip = window.set.clips.idle;
    }
    // Hold the final Riposte silhouette until the engine consumes the stance.
    // If decoding takes longer than a strip, chasing the clock would discard
    // every bitmap before display. Finish one request, then catch up to time.
    const last = clip.cells * clip.paths.length - 1;
    const blended = this.motion === 'basic';
    const at = this.motionTime * clip.fps;
    const next = Math.min(last, blended ? Math.floor(at) : Math.round(at));
    // Preserve the contact drawing even when a slow render skips past it.
    const hit = this.motion === 'basic' ? clip.impact : undefined;
    const index = this.waitingFrame ?? (hit !== undefined && this.motionFrame < hit && next > hit ? hit : next);
    if (index === this.motionFrame) {
      const following = blended && index === next && index < last ? window.peek(this.motion, index + 1) : null;
      this.showBlend(following, at - index);
      return;
    }
    this.showBlend(null, 0);
    const texture = window.frame(this.motion, index, this.leavingParry);
    if (!texture) {
      this.waitingFrame = index;
      return;
    }
    this.waitingFrame = null;
    this.motionFrame = index;
    const pose = clip.poses[index];
    this.showFrame(texture, clip.bounds ? { ...pose, bounds: clip.bounds } : pose);
  }

  destroy() {
    if (this.holdTimer !== null) {
      window.clearTimeout(this.holdTimer);
      this.holdTimer = null;
    }
    const geometry = this.cast.geometry;
    this.root.destroy({ children: true });
    this.playback?.clear();
    geometry.destroy();
  }

  syncData(
    unit: Combatant,
    isActive: boolean,
    isTargeted: boolean,
    isPrimaryTarget: boolean,
    isForeground: boolean,
    readyKind: AbilityKind | null,
    readyAccent: number
  ) {
    if (!unit.riposte) this.leaveParry();
    this.isActive = isActive;
    this.isTargeted = isTargeted;
    this.isPrimaryTarget = isPrimaryTarget;
    this.isForeground = isForeground;
    this.readyKind = readyKind;
    this.readyAccent = readyAccent;
    this.sanityValue = unit.sanity;
    this.sanityTier = getEffectiveSanityTier(unit);

    if (unit.currentHP <= 0) {
      this.isDead = true;
      this.isHovered = false;
      this.hit.eventMode = 'none';
      if (this.holdTimer !== null) {
        window.clearTimeout(this.holdTimer);
        this.holdTimer = null;
      }
      return;
    }

    // Keep turn focus even when the actor is also the selected target.
    if (isActive) {
      this.targetSpotlight = 0.46;
      this.focusTintHex = 0xffca75;
    } else if (isTargeted) {
      this.targetSpotlight = isPrimaryTarget ? 0.34 : 0.24;
      this.focusTintHex = unit.isHero ? 0x9de6cc : 0xf2a0ac;
    } else {
      this.targetSpotlight = 0.0;
      this.focusTintHex = 0xf4e3b8;
    }

    if (unit.isHero) {
      if (this.sanityTier === 'afflicted') {
        this.baseTint = 0xd684aa;
        this.sanityHalo.visible = true;
        this.sanityHalo.clear().circle(0, 0, 38).stroke({ color: 0xd93855, width: 1.5, alpha: 0.55 });
      } else if (this.sanityTier === 'virtuous') {
        this.baseTint = 0xfff4d9;
        this.sanityHalo.visible = true;
        this.sanityHalo.clear().circle(0, 0, 42).stroke({ color: 0xebd18b, width: 1.5, alpha: 0.58 });
      } else if (unit.sanity <= SANITY_DIRE) {
        this.baseTint = 0xa892cc;
        this.sanityHalo.visible = false;
      } else if (unit.sanity < SANITY_LUCID) {
        this.baseTint = 0xd2c8e8;
        this.sanityHalo.visible = false;
      } else {
        this.baseTint = 0xffffff;
        this.sanityHalo.visible = false;
      }
    } else {
      this.sanityHalo.visible = false;
      this.baseTint = unit.isBoss && unit.bossPhaseTwo ? 0xf5b8c7 : 0xffffff;
    }

    this.sprite.tint = this.baseTint;
  }

  update(dt: number, vfxTex: StylisedVFXTextures, particles: VFXSpriteParticle[], fxParent: Container) {
    const spill = this.isActive && !this.isDead ? 0.5 : 0;
    this.turnLight.alpha += (spill - this.turnLight.alpha) * approach(9, dt);
    if (this.isDead) {
      if (this.falling < 0) {
        this.fallWait += dt;
        if (this.fallWait > FALL_ANYWAY) this.fall();
      }
      if (this.falling >= 0) {
        this.updateFall(dt, vfxTex, particles, fxParent);
        return;
      }
    }

    this.recoilOffset += (this.recoilX - this.recoilOffset) * approach(12, dt);
    let reach = 0;
    if (this.strikeTime >= 0) {
      this.strikeTime += dt;
      reach = strikeReach(this.strikeTime);
      if (this.strikeTime > STRIKE_IMPACT + HOLD + RECOVERY) this.strikeTime = -1;
    }
    // Lean from the feet, so the blow carries weight without lifting the figure off its shadow.
    this.body.rotation = reach * Math.sign(this.strikeDistance) * 0.07;
    const halfWidth = this.staticArt.width * this.baseSpriteScale * this.currentScale / 2;
    const x = this.targetX + this.recoilOffset + reach * this.strikeDistance;
    // A wide flank can already occupy the gap. Limit its lunge without moving its resting slot.
    const clearance = Math.min(halfWidth + CENTRE_GAP, Math.abs(this.targetX - MIDLINE));
    this.root.x = this.isHero ? Math.min(x, MIDLINE - clearance) : Math.max(x, MIDLINE + clearance);

    if (this.isHovered) {
      this.hoverHoldTimer = Math.max(this.hoverHoldTimer, 0.24);
    } else if (this.hoverHoldTimer > 0) {
      this.hoverHoldTimer = Math.max(0, this.hoverHoldTimer - dt);
    }
    const effectiveHover = this.isHovered || this.hoverHoldTimer > 0;
    const hoverTarget = effectiveHover ? 1 : 0;
    const hoverRate = effectiveHover ? 10 : 6;
    this.hoverBlend += (hoverTarget - this.hoverBlend) * approach(hoverRate, dt);

    this.pressBlend += ((this.isPressed ? 1 : 0) - this.pressBlend) * approach(16, dt);
    if (this.tapPulse > 0) this.tapPulse = Math.max(0, this.tapPulse - dt * 7.5);
    const bodyScale = 1 - this.pressBlend * 0.018 + Math.sin(this.tapPulse * Math.PI) * 0.022 + Math.max(0, reach) * 0.05;
    this.body.scale.set(bodyScale);

    const goalSpot = Math.max(
      this.targetSpotlight,
      this.targetSpotlight + 0.22 * this.hoverBlend,
      0.44 * this.hoverBlend,
      this.targetSpotlight + 0.28 * this.tapPulse
    );
    this.currentSpotlight += (goalSpot - this.currentSpotlight) * approach(10, dt);

    if (this.playback?.failed && this.sprite.texture !== this.staticArt) this.resetMotion();
    if (this.playback && !this.playback.failed) this.advanceMotion(dt, this.playback);

    setGroundedShadowAlpha(this.shadowFilter, this.castOpacity);

    this.recoilX *= 0.001 ** dt;
    this.flash = Math.max(0, this.flash - dt / FLASH);

    // Pure 2.5D GI Lighting & Hover Spotlight (ZERO glowing outline borders!)
    updateCharacterGIFilter(this.giFilter, {
      spotlight: this.currentSpotlight,
      focusTintHex: this.hoverBlend > 0.25 ? 0xf7e8c6 : this.focusTintHex,
      flash: this.flash * (reducedMotion() ? 0.35 : 0.8),
      flashHex: this.flashHex,
      burn: 0
    });

    if (this.readyKind === 'skill' || this.readyKind === 'ultimate') {
      this.readyMoteTimer += dt;
      const interval = this.readyKind === 'ultimate' ? 0.12 : 0.22;
      if (this.readyMoteTimer > interval) {
        this.readyMoteTimer = 0;
        this.spawnSoftMote(vfxTex.ember, this.readyAccent, particles, fxParent);
      }
    }

    if (this.isHero && (this.sanityValue < SANITY_LUCID || this.sanityTier === 'afflicted' || this.sanityTier === 'virtuous')) {
      this.wispTimer += dt;
      const interval = this.sanityTier === 'afflicted' || this.sanityValue <= SANITY_DIRE ? 0.26 : 0.55;
      if (this.wispTimer > interval) {
        this.wispTimer = 0;
        const isVirtue = this.sanityTier === 'virtuous';
        this.spawnSoftMote(
          isVirtue ? vfxTex.ember : vfxTex.mist,
          isVirtue ? 0xebd18b : 0x8b4fd9,
          particles,
          fxParent
        );
      }
    }
  }

  private spawnSoftMote(
    tex: Texture,
    color: number,
    particles: VFXSpriteParticle[],
    fxParent: Container,
    alpha = 0.62
  ) {
    const sp = new Sprite(tex);
    sp.anchor.set(0.5);
    sp.tint = color;
    sp.blendMode = 'add';
    sp.x = this.root.x + (Math.random() - 0.5) * 90 * this.currentScale;
    sp.y = this.root.y - (40 + Math.random() * 145) * this.currentScale;
    fxParent.addChild(sp);
    particles.push({
      sprite: sp,
      vx: (Math.random() - 0.5) * 24,
      vy: -(42 + Math.random() * 54),
      vRot: (Math.random() - 0.5) * 1.4,
      scaleStart: 0.18 + Math.random() * 0.18,
      scaleEnd: 0.04,
      alphaStart: alpha,
      life: 0,
      maxLife: 0.85 + Math.random() * 0.45
    });
  }
}
