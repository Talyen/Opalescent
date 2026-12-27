import '@fontsource-variable/eb-garamond/wght.css';
import '@fontsource-variable/eb-garamond/wght-italic.css';
import './styles.css';
import './collections.css';
import './scenes.css';
import './choices.css';
import { closedOffers } from './achievements';
import { syncClaims } from './claims';
import { trackDiscoveries } from './discoveries';
import { createCollections } from './ui/screens/collections';
import { sound } from './audio';
import { BattleStage } from './BattleStage';
import { CombatEngine, FINAL_ACT } from './engine';
import { readLook, setLook } from './look';
import { trackFor } from './music';
import { duelistActionMs } from './motion';
import { KEYWORDS } from './keywords';
import { runRng, seededRng, seedFromQuery } from './rng';
import { createBattleHud } from './ui/battleHud';
import { prepareCloseups } from './ui/closeup';
import { bindDialogs, dialogOpen } from './ui/dialogs';
import { bindDisplay } from './ui/display';
import { bindGamepad } from './ui/gamepad';
import type { UiContext } from './ui/context';
import { el } from './ui/dom';
import { battleDelay, bindOrientation } from './ui/orientation';
import { bindKeyboard } from './ui/keyboard';
import { bindLight } from './ui/light';
import './ui/painting';
import { isPaused, onPause } from './ui/pause';
import { createModals, type Modals } from './ui/modals';
import { playPartnerRift } from './ui/opening';
import { actionFor } from './settings';
import { createLookup } from './ui/lookup';
import { createOverlays } from './ui/overlays';
import { applyHeroProgression, bankRunRewards, hasBattled, leaderReach, loadSave, watchStorage, encodeSave, openWays, persistSave, type RunSpoilsSummary } from './progression';
import { createEventScreen, isPickScreen, prepareChoiceArt } from './ui/screens/event';
import { createHubScreen } from './ui/screens/hub';
import { addPlayTime, runReport } from './runReport';
import { recruitTrialHero, bankTrial } from './trial';
import { bankRoad } from './emberRoads';
import { createRoadsScreen } from './ui/screens/roads';
import { bankSanctum } from './sanctum';
import { createSanctumScreen } from './ui/screens/sanctum';
import { renderResult, renderRoad, renderSanctum, renderTrial } from './ui/screens/result';
import { prepareRift } from './ui/summonRift';
import { createCurtain } from './ui/curtain';
import { createTransitions } from './ui/transitions';
import { createTitleScreen } from './ui/screens/title';
import { QA } from './qa/mode';

/* =====================================================================
   BATTLE HUD: Visual-First ("Show, Don't Tell")
   - Zero overlays on ability artwork.
   - Zero redundant labels or pill badges ("3/5", "SINGLE FOE", "ACTING").
   - Action & reaction teach mechanics: hovering/selecting medallions previews
     cooldowns and on-stage damage directly; hovering turn portraits
     spotlights units on stage.
   - Details stay one deliberate gesture away (hover tooltip, tapping a hero,
     holding or right-clicking an enemy, or a turn-portrait click).
   Screens and HUD pieces live in ui/; this file wires them to the engine.
   ===================================================================== */

/** The smallest a page is drawn: 16px reading text and 44px buttons. */
const MENU_FLOOR = 0.8;

async function bootstrap() {
  const curtain = createCurtain();
  const params = new URLSearchParams(window.location.search);
  // ?seed=<int> replays the same variance and enemy targeting.
  const seed = seedFromQuery(window.location.search);
  let arriving: Promise<void> | null = null;
  const engine = new CombatEngine({
    // Always seeded, so a resumed run cannot reroll what it already met.
    ...runRng(seed ?? crypto.getRandomValues(new Uint32Array(1))[0]),
    // Nobody acts behind the screen being left.
    delay: (ms) => (arriving ? arriving.then(() => battleDelay(ms)) : battleDelay(ms)),
    actionMs: duelistActionMs
  });
  const save = loadSave();
  const warning = document.createElement('aside');
  warning.className = 'save-warning';
  warning.setAttribute('role', 'alert');
  watchStorage(save, (issue) => {
    if (!issue) { warning.remove(); return; }
    if (warning.isConnected && warning.dataset.issue === issue) return;
    warning.dataset.issue = issue;
    const messages = {
      unavailable: 'Cannot read device storage. Export before reloading.',
      incompatible: 'Incompatible checkpoint. Original save protected. Export before reloading.',
      unreadable: 'Unreadable save protected. Export before reloading.',
      unsaved: 'Progress is only in memory. Retry or export before closing.'
    };
    warning.innerHTML = `<span>${messages[issue]}</span><button type="button">${issue === 'unsaved' ? 'Retry' : 'Reload'}</button><button type="button">Export</button>`;
    const [retry, backup] = warning.querySelectorAll('button');
    retry.onclick = () => {
      sound.playToggle();
      if (issue === 'unsaved') persistSave(save);
      else if (window.confirm('Reload and discard any progress made in memory?')) location.reload();
    };
    backup.onclick = () => {
      sound.playToggle();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([encodeSave(save)], { type: 'application/json' }));
      link.download = 'opalescent-recovery.json';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
    document.body.append(warning);
  });
  engine.priorLesson = () => save.journal.apprentice ?? 'unknown';
  engine.hasSeenStory = (id) => save.journal.found.includes(id);
  setLook(QA && params.has('look') ? readLook(params.get('look')) : save.look);
  const track = trackDiscoveries(save, () => persistSave(save));
  const syncSaveToEngine = () => {
    engine.ownedRoster = [...save.ownedHeroes];
    engine.heroModifier = (hero) => applyHeroProgression(save, hero);
    engine.leaderReach = (id) => leaderReach(save, id);
    engine.bonds = () => save.bonds;
    engine.closedOffers = () => closedOffers(save);
    engine.openWays = () => openWays(save);
    syncClaims(save);
    track(engine, stage.settledBackdrop, true);
  };
  // Independent scenery rolls keep combat replays unchanged.
  const sceneryRng = seed === null ? Math.random : seededRng(seed ^ 0x5343454e);
  const stage = new BattleStage(engine, sceneryRng);
  syncSaveToEngine();
  const stageHost = document.getElementById('stage-host')!;
  const ui = document.getElementById('ui-layer')!;
  const root = document.documentElement;
  // Keyword colors are content-owned (keywords.ts); expose them to CSS as --kw-<id>.
  for (const k of Object.values(KEYWORDS)) root.style.setProperty(`--kw-${k.id}`, k.color);
  // Pixi draws floating numbers in the serif face, so make sure it is ready first.
  const preparing = [
    document.fonts.load('700 28px "EB Garamond Variable"').catch(() => undefined),
    sound.prepareBattle(),
    // Prepare motion before the opening battle banner starts its clock.
    stage.mount(stageHost, params.get('battle') === '1' || params.get('boss') === '1')
  ];
  curtain.follow(preparing);
  await Promise.all(preparing);

  bindOrientation(stage);
  bindDisplay(root);
  stageHost.addEventListener('contextmenu', (ev) => ev.preventDefault());

  const fit = () => {
    const s = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    const ui = Math.max(0.62, Math.min(1.5, s));
    root.style.setProperty('--ui', ui.toFixed(3));
    // Pages are read, not watched, so their words never shrink below what a hand-held screen can carry.
    root.style.setProperty('--menu', Math.max(MENU_FLOOR, ui).toFixed(3));
    // In portrait the HUD and dialogs can use the space above and below the formation.
    const narrow = window.innerWidth < 660;
    const portrait = narrow && window.innerHeight >= window.innerWidth;
    const hand = Math.min(1, window.innerWidth / 450, window.innerHeight / 720);
    root.style.setProperty('--hand-scale', hand.toFixed(3));
    // The choice row can compress horizontally, but its action must fit short landscapes.
    const pick = Math.min(narrow ? 1 : 1.5, window.innerHeight / (portrait ? 940 : 720),
      window.innerWidth / (narrow ? 610 : 1060));
    root.style.setProperty('--pick-scale', pick.toFixed(3));
  };
  fit();
  window.addEventListener('resize', fit);

  // ---------- layers ----------
  const worldL = el('div', 'layer');
  const lbT = el('div', 'lb t');
  const lbB = el('div', 'lb b');
  const hud = el('div', 'layer');
  const modalL = el('div', 'layer');
  const screens = el('div', 'layer');
  const overlay = el('div', 'layer pass');
  ui.append(worldL, lbT, lbB, hud, screens, overlay, modalL);
  const passages = createTransitions(screens, stageHost, [hud, worldL]);

  const ctx: UiContext = { engine, stage, root, gate: { suppressUntil: 0 } };
  let modals: Modals | null = null;
  // Debug entry points below play a throwaway party. They must not replace a real run.
  const debugEntry = ['battle', 'boss', 'spoils', 'route', 'event', 'camp', 'shrine'].some((key) => params.get(key) === '1');
  let castOnce = debugEntry || hasBattled(save);
  const firstCast = () => !castOnce && engine.roundNumber === 1 && engine.stats.totalDamageDealt === 0;
  const battleHud = createBattleHud(ctx, { hud, world: worldL }, () => modals!, firstCast, () => castOnce);
  const onLayoutChange = () => { if (engine.screen === 'battle') battleHud.render(); };
  bindDialogs(modalL, [screens], onLayoutChange);
  modals = createModals(ctx, modalL, save, { onLayoutChange, leaveOuting: () => (engine.road ? engine.openRoads() : engine.sanctum ? engine.openSanctum() : hubScreen.openFeatured()) });
  const renderOverlays = createOverlays(engine, stage, overlay);
  const hubScreen = createHubScreen(engine, screens, save, syncSaveToEngine, passages.turn, (item) => roadsScreen.openFor(item));
  const roadsScreen = createRoadsScreen(engine, screens, save, () => persistSave(save));
  const sanctumScreen = createSanctumScreen(engine, screens, save, () => persistSave(save));
  const titleScreen = createTitleScreen(engine, screens, save, hubScreen, () => persistSave(save));
  const collections = createCollections(engine, screens, save, hubScreen.showHero);
  // The stage loads the next battlefield as soon as a battle ends. Screens after it keep the one just won.
  let wonBackdrop = stage.currentBackdrop;
  stage.onBackdropReady = path => {
    if (engine.screen !== 'battle') return;
    wonBackdrop = path;
    if (!engine.trial) track(engine, path);
  };
  let lastSpoils: RunSpoilsSummary | null = null;
  const eventScreen = createEventScreen(engine, screens, () => engine.lastGround ?? wonBackdrop, () => modals!.openMenu(), save, roadsScreen.open, sanctumScreen.open);

  // Default to Play or Continue unless another button has focus. Captured first and
  // stopped there, so the battle that starts cannot read the same key as a cast.
  window.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || dialogOpen()) return;
    if (engine.screen !== 'title' && engine.screen !== 'victory' && engine.screen !== 'defeat' && engine.screen !== 'retreat') return;
    const go = screens.querySelector<HTMLButtonElement>('#t-go, #r-go');
    if (!go || (e.target instanceof HTMLButtonElement && e.target !== go)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) go.click();
  }, { capture: true });

  // ---------- Frame sync ----------
  let current: string | null = null;
  let lastScreen: string | null = null;
  const isRunScreen = (screen: string) => !['title', 'hub', 'collections', 'modes', 'roads', 'sanctum'].includes(screen);
  /** Keeps the saved run current. The title, Hub and Collections leave it waiting. */
  function saveRun() {
    if (debugEntry || engine.outing || !isRunScreen(engine.screen)) return;
    const slot = engine.daily ? 'dailyRun' : 'run';
    if (save[slot] === engine.checkpoint) return;
    save[slot] = engine.checkpoint;
    persistSave(save);
  }
  let lastTick = performance.now();
  onPause(() => { lastTick = performance.now(); });
  function renderUI() {
    if (lastScreen === null || lastScreen === engine.screen) { draw(); return; }
    const from = lastScreen;
    curtain.drop();
    // Copied before anything moves on: the stage starts loading the next battlefield as soon as it hears of it.
    const held = passages.hold(from === 'battle' ? stage.snapshot() : undefined);
    const ground = from === 'battle' ? new URL(stage.currentBackdrop, document.baseURI).href : held?.from;
    draw();
    const { screen } = engine;
    if (screen === 'victory' || screen === 'defeat') sound.playOutcome(screen === 'victory');
    const same = !!ground && ground === passages.painting();
    const passed = passages.pass(held, ['victory', 'defeat', 'retreat'].includes(screen) ? 'end' : screen === 'title' ? 'back' : same ? 'same' : 'forward',
      screen === 'battle' ? stage.ready() : undefined);
    if (screen !== 'battle') return;
    // A page nobody is looking at draws no frames, so this never waits on one for long.
    const seen = Promise.race([passed, new Promise<void>((done) => window.setTimeout(done, 1600))]).then(() => {
      if (arriving === seen) arriving = null;
    });
    arriving = seen;
  }

  function draw() {
    const now = performance.now();
    if (lastScreen !== null && isRunScreen(lastScreen) && isRunScreen(engine.screen) && !isPaused()) {
      addPlayTime(engine, now - lastTick);
    }
    lastTick = now;
    sound.setMusic(trackFor(engine), engine.activeResolveEvent || engine.screen === 'defeat' ? 0.35 : engine.screen === 'camp' || engine.screen === 'retreat' ? 0.7 : 1);
    stage.sync();
    if (!engine.trial) track(engine, stage.settledBackdrop);
    if (lastScreen === 'collections' && engine.screen !== 'collections') collections.stop();
    renderOverlays();
    const battle = engine.screen === 'battle';
    hud.style.display = battle ? '' : 'none';
    worldL.style.display = battle ? '' : 'none';
    root.classList.toggle('watching', engine.inEnemySequence);
    lastScreen = engine.screen;
    if (battle) {
      wonBackdrop = stage.currentBackdrop;
      if (!castOnce && (engine.isBusy || engine.roundNumber > 1 || engine.stats.totalDamageDealt > 0)) castOnce = true;
      if (current !== 'battle') {
        titleScreen.stop();
        screens.innerHTML = '';
        modals!.closeAll();
        battleHud.reset();
        void prepareChoiceArt();
      }
      battleHud.render();
      saveRun();
      current = 'battle';
      return;
    }
    battleHud.clear();
    const atEvent = isPickScreen(engine.screen);
    const sig = atEvent ? eventScreen.signature() : engine.screen;
    if (sig !== current) {
      modals!.closeAll();
      titleScreen.stop();
      if (engine.screen === 'title') {
        lastSpoils = null;
        titleScreen.render();
      } else if (engine.screen === 'collections') {
        collections.open();
      } else if (engine.screen === 'hub') {
        hubScreen.render();
      } else if (engine.screen === 'roads') {
        roadsScreen.enter();
      } else if (engine.screen === 'sanctum') {
        sanctumScreen.enter();
      } else if (atEvent) {
        // Any choice belongs to a run in progress, so the last result is over.
        lastSpoils = null;
        if (engine.screen === 'recruit' && engine.firstRun && engine.heroOffers.length === 1 && engine.choiceResult === null) {
          const partner = engine.heroOffers[0];
          playPartnerRift(partner, () => {
            engine.chooseHero(partner);
            engine.continueFromHero();
          });
        } else {
          eventScreen.enter();
        }
      } else if (engine.sanctum) {
        const paid = bankSanctum(save, engine);
        if (paid) { syncSaveToEngine(); persistSave(save); }
        renderSanctum(engine, screens, wonBackdrop, save, paid, hubScreen);
      } else if (engine.road) {
        const paid = bankRoad(save, engine);
        if (paid) syncSaveToEngine();
        if (paid) persistSave(save);
        renderRoad(engine, screens, wonBackdrop, save, paid, hubScreen, roadsScreen.fromHero);
      } else if (engine.trial) {
        const paid = bankTrial(save, engine);
        if (paid) persistSave(save);
        const invite = QA && params.get('recruit') === 'trial' && !save.trialRecruit && !save.ownedHeroes.includes(engine.trial.hero)
          ? () => {
              if (!recruitTrialHero(save, engine)) return;
              syncSaveToEngine();
              persistSave(save);
              hubScreen.showHero(engine.trial!.hero);
            }
          : undefined;
        renderTrial(engine, screens, wonBackdrop, paid, hubScreen, invite);
      } else {
        if (lastSpoils === null) {
          lastSpoils = bankRunRewards(save, engine);
          if (!engine.daily && lastSpoils.newActs.length) sound.playShard();
          save.lastReport = runReport(engine, __BUILD__);
          syncSaveToEngine();
        }
        renderResult(engine, screens, wonBackdrop, save, lastSpoils, hubScreen.showHero, hubScreen.open);
      }
    }
    // After banking, so a finished run and its rewards are stored together.
    saveRun();
    current = sig;
  }

  // Stripped from production builds.
  if (import.meta.env.DEV) {
    const { bindQa } = await import('./qa/panel');
    bindQa({
      engine, stage, save, hub: hubScreen,
      sync: syncSaveToEngine,
      /** Forgets what is on screen, so the next update draws it from scratch. */
      clear: () => { current = null; lastSpoils = null; modals!.closeAll(); },
      draw: () => { current = null; renderUI(); }
    });
  }

  // Sanity also tells when a long battle starts to wear on the party.
  const lookup = createLookup(ui, (id) => id === 'sanity' && engine.screen === 'battle'
    ? `${KEYWORDS.sanity.description}\nLose 1 each round from round ${engine.fatigueRound}` : KEYWORDS[id].description);
  let looking = engine.screen;
  engine.subscribe(() => { if (engine.screen !== looking) { looking = engine.screen; lookup.hide(); } });
  bindKeyboard(engine, battleHud, modals, screens);
  // Away from battle, Inspect says what every keyword in the choice in hand means.
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || engine.screen === 'battle' || dialogOpen() || actionFor(e.key) !== 'profile') return;
    const part = screens.querySelector<HTMLElement>('.offer.sel .offer-text') ?? screens.querySelector<HTMLElement>('#offer-detail, .hub-panel, .roads-plan');
    if (part) lookup.showAll(part);
  });
  bindGamepad(engine, battleHud, modals, screens, root);
  bindLight(ui);
  engine.subscribe(renderUI);

  // Debug entry points with the full party: /?battle=1, /?spoils=1, /?route=1, /?event=1,
  // /?camp=1 (injured party; /?shrine=1 still works) and /?boss=1 for the final boss.
  if (params.get('battle') === '1') {
    engine.startWithParty('battle');
  } else if (params.get('hub') === '1') {
    engine.openHub();
  } else if (params.get('boss') === '1') {
    engine.startWithParty('boss', FINAL_ACT);
  } else if (params.get('spoils') === '1') {
    engine.startWithParty('spoils');
  } else if (params.get('route') === '1') {
    engine.startWithParty('route');
  } else if (params.get('event') === '1') {
    engine.startWithParty('event');
  } else if (params.get('camp') === '1' || params.get('shrine') === '1') {
    engine.startWithParty('camp', 1, (heroes) => {
      heroes[0].currentHP = 8;
      heroes[1].sanity = 4;
    });
  } else if (!(import.meta.env.DEV && (await import('./qa/panel')).openAddress())) {
    renderUI();
  }

  if (engine.allUnits.length > 0) {
    await stage.ensureUnitSprites(engine.allUnits);
    stage.sync();
  }

  // Behind the opening screen, where waiting for the graphics chip cannot be felt.
  prepareCloseups();
  prepareRift();
  // The font has no arrow or star. The system's are looked up at the first use of each weight, which takes two frames.
  const glyphs = el('span', '', [400, 500, 600, 700].map((weight) => `<span style="font-weight:${weight}">→ ✦ <i>→ ✦</i></span>`).join(''));
  glyphs.style.cssText = 'position:absolute;visibility:hidden';
  ui.append(glyphs);
  glyphs.getBoundingClientRect();
  glyphs.remove();
  // Debug and e2e hooks.
  Object.assign(window, { __OPALESCENT_ENGINE__: engine, __OPALESCENT_STAGE__: stage });
  void curtain.lift(engine.screen === 'title' ? screens.querySelector<HTMLElement>('.screen.title') : null);
}

bootstrap();
