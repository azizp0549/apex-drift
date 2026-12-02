// APEX DRIFT — boot and the one loop: input is read every frame, the race advances
// in fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between menu, countdown, race, paused and results screens.
//
// ?seed=N fixes the race. ?shot=cover|action|drift|over (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRace, playerCar, resetRace, stepRace } from './physics.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer } from './render.js';
import { menuCardRects, menuStartRect } from './hud.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;
const trackParam = Number.parseInt(params.get('track') ?? '', 10);
const startTrack = Number.isInteger(trackParam) && trackParam >= 0 && trackParam <= 2 ? trackParam : 0;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const audio = createAudio();
let race = createRace(seed, startTrack);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownShown = 4;

  function announce(message) {
    status.textContent = message;
  }

  function startCountdown() {
    race.screen = 'countdown';
    race.countdown = 3.0;
    race.countdownShown = 4;
    lastCountdownShown = 4;
    race.time = 0;
    race.lapStart = 0;
    audio.ensure();
    announce('Get ready. 3, 2, 1, go.');
  }

  function startRace() {
    resetRace(race);
    startCountdown();
  }

  function pickTrack(index) {
    if (index === race.trackIndex) return;
    const keepBest = best;
    race = createRace(seed, index);
    best = keepBest;
    announce(`${race.track.def.name} selected.`);
  }

  function handleMenuClick(click) {
    if (!click) return;
    for (const rect of menuCardRects()) {
      if (click.x >= rect.x && click.x <= rect.x + rect.w && click.y >= rect.y && click.y <= rect.y + rect.h) {
        pickTrack(rect.index);
        return;
      }
    }
    const start = menuStartRect();
    if (click.x >= start.x && click.x <= start.x + start.w && click.y >= start.y && click.y <= start.y + start.h) {
      startRace();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      audio.setMuted(!audio.isMuted());
      announce(audio.isMuted() ? 'Muted.' : 'Sound on.');
    }
    if (race.screen === 'menu') {
      const pick = input.takeTrackPick();
      if (pick >= 0 && pick <= 2) pickTrack(pick);
      handleMenuClick(input.takeClick());
      if (actions & ACTION_CONFIRM) startRace();
      return;
    }
    if (race.screen === 'countdown') return;
    if (actions & ACTION_RESTART) {
      startRace();
      return;
    }
    if (race.screen === 'race' && (actions & ACTION_PAUSE)) {
      race.screen = 'paused';
      announce('Paused.');
    } else if (race.screen === 'paused' && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) {
      race.screen = 'race';
      announce('Racing.');
    } else if (race.screen === 'over' && (actions & ACTION_CONFIRM)) {
      startRace();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();

    if (race.screen === 'countdown') {
      race.countdown -= accumulator;
      accumulator = 0;
      const shown = Math.ceil(race.countdown);
      if (shown !== lastCountdownShown) {
        lastCountdownShown = shown;
        audio.ensure();
        audio.countBeep(shown <= 0);
      }
      if (race.countdown <= -0.7) {
        race.screen = 'race';
        race.time = 0;
        race.lapStart = 0;
        announce('Go! Race.');
      }
    } else if (race.screen === 'race') {
      while (accumulator >= STEP) {
        stepRace(race, input.driving(), STEP);
        accumulator -= STEP;
        if (race.screen === 'over') {
          if (race.bestLap && (best === 0 || race.bestLap < best)) {
            best = race.bestLap;
            saveBest(best);
          }
          audio.fanfare();
          announce(`Finished. You placed ${race.results.find((r) => r.isPlayer).pos}.`);
          break;
        }
      }
      if (accumulator >= STEP) accumulator = 0;
    } else {
      accumulator = 0;
    }

    const player = playerCar(race);
    audio.update(player.speed, player.drifting, player.nitroOn, race.screen === 'race');
    renderer.draw(race, race.screen, best || race.bestLap);
  }

  announce('APEX DRIFT. Choose a track, then press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
