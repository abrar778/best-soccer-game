// Garuda Cup — Garuda FC vs Komodo United, a 5v5 top-down soccer game.
// Boots the world, runs the fixed-step loop, wires input to the controlled player,
// and stages the deterministic screenshot scenes behind ?shot=title|match|goal|fulltime.

import { PITCH, STEP } from './config.js';
import {
  SCREEN_FULLTIME,
  SCREEN_GOAL,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  checkGoal,
  clampPlayers,
  createWorld,
  formatClock,
  resetMatch,
  scoreGoal,
  updateClock,
  updateControlled,
} from './world.js';
import {
  dribbleBall,
  pass,
  separatePlayers,
  shoot,
  shootAt,
  stepBall,
  stepPlayer,
  tackle,
  updateParticles,
} from './physics.js';
import { actOnDecision, decidePlayer } from './ai.js';
import { createAudio } from './audio.js';
import {
  KEY_ACTION,
  KEY_MUTE,
  KEY_PAUSE,
  KEY_SHOOT,
  canvasClicked,
  createInput,
  endFrame,
  keyDown,
  keyPressed,
  moveVector,
} from './input.js';
import { drawGame } from './render.js';
import { drawScreens, startMatch } from './ui.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 7;
const clockParam = Number.parseInt(params.get('clock') ?? '', 10);

const world = createWorld(seed);
world.muted = false;
if (Number.isFinite(clockParam) && clockParam > 0 && shotName) {
  world.matchSeconds = clockParam;
  world.clock = clockParam;
}

const game = {
  world,
  shot: shotName,
  shotReady: false,
  frozen: false, // in shot mode the simulation stops after staging
  lastInputAt: 0,
  controlTimer: 0,
  lastStatus: '',
};
window.__game = game;

let lastTime = performance.now();
let accumulator = 0;

/** One fixed simulation step while the match is live. */
function stepPlay(w, dt, human, quiet) {
  const ball = w.ball;
  const controlled = w.controlled;
  const idle = human && performance.now() - game.lastInputAt > 25000;

  // Every player decides, then moves.
  for (const team of w.teams) {
    for (const player of team.players) {
      let decision;
      if (human && player === controlled && !idle) {
        decision = humanDecision(w, player);
      } else {
        decision = decidePlayer(w, player, dt);
      }
      stepPlayer(w, player, dt, decision.moveX, decision.moveY, decision.sprint);
      // The human's keys act below; everyone else (and the idle autopilot) acts here.
      if (player !== controlled || !human || idle) actOnDecision(w, player, decision);
      player.ai = decision;
    }
  }

  // The human's action keys: shoot, pass/tackle, click-to-shoot.
  if (human && controlled) {
    if (controlled.hasBall && keyPressed(input, KEY_SHOOT)) {
      shoot(w, controlled);
      if (!quiet) audio.kick(1);
    } else if (controlled.hasBall && keyPressed(input, KEY_ACTION)) {
      if (pass(w, controlled) && !quiet) audio.kick(0.5);
    } else if (!controlled.hasBall && keyPressed(input, KEY_ACTION)) {
      if (tackle(w, controlled) && !quiet) audio.kick(0.3);
    }
    if (controlled.hasBall && canvasClicked(input)) {
      const pitchX = input.mouse.x - PITCH.offsetX;
      const pitchY = input.mouse.y - PITCH.offsetY;
      shootAt(w, controlled, pitchX, pitchY);
      if (!quiet) audio.kick(1);
    }
  }

  dribbleBall(w);
  stepBall(w, dt);
  separatePlayers(w);
  clampPlayers(w);

  const scorer = checkGoal(w);
  if (scorer) {
    scoreGoal(w, scorer);
    if (!quiet) {
      audio.cheer();
      audio.whistle(false);
    }
    return;
  }
  const event = updateClock(w, dt);
  if (event === 2 && !quiet) {
    audio.whistle(true);
  }
  updateParticles(w, dt);

  // Re-pick the controlled player twice a second, with hysteresis.
  game.controlTimer += dt;
  if (game.controlTimer > 0.5) {
    game.controlTimer = 0;
    const before = w.controlled;
    updateControlled(w);
    if (before && before !== w.controlled) {
      const dBefore = Math.hypot(before.x - ball.x, before.y - ball.y);
      const dAfter = Math.hypot(w.controlled.x - ball.x, w.controlled.y - ball.y);
      if (dAfter > dBefore - 60) w.controlled = before;
    }
  }
}

/** The human's move for this step: keys, or the autopilot when idle. */
function humanDecision(w, player) {
  const move = moveVector(input);
  const sprint = keyDown(input, KEY_ACTION) && !player.hasBall;
  void w;
  return { moveX: move.x, moveY: move.y, sprint, shoot: false, pass: false };
}

/** One frame: advance the simulation, then draw. */
function frame(now) {
  const dt = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;

  if (input.anyKey) {
    game.lastInputAt = now;
    audio.ensure();
  }

  if (!game.frozen) {
    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && guard < 8) {
      stepFrame(STEP);
      accumulator -= STEP;
      guard += 1;
    }
    if (guard >= 8) accumulator = 0;
  }

  // Mute toggles anywhere.
  if (keyPressed(input, KEY_MUTE)) {
    world.muted = audio.toggleMute();
  }

  drawGame(ctx, world);
  const clicked = drawScreens(ctx, world, input);
  handleScreenClick(clicked);

  // Pause toggles while playing or paused.
  if (keyPressed(input, KEY_PAUSE)) {
    if (world.screen === SCREEN_PLAY) world.screen = SCREEN_PAUSED;
    else if (world.screen === SCREEN_PAUSED) world.screen = SCREEN_PLAY;
  }

  updateStatusLine();
  endFrame(input);
  requestAnimationFrame(frame);
}

function stepFrame(dt) {
  if (world.screen === SCREEN_PLAY) {
    stepPlay(world, dt, true, false);
  } else if (world.screen === SCREEN_GOAL) {
    updateClock(world, dt);
    updateParticles(world, dt);
  }
}

function handleScreenClick(clicked) {
  if (!clicked) return;
  audio.click();
  if (clicked === 'start') {
    startMatch(world);
    audio.whistle(false);
  } else if (clicked === 'again') {
    startMatch(world);
    audio.whistle(false);
  } else if (clicked === 'resume') {
    world.screen = SCREEN_PLAY;
  } else if (clicked === 'restart') {
    resetMatch(world);
    world.screen = SCREEN_PLAY;
    audio.whistle(false);
  }
}

function updateStatusLine() {
  const text = `${world.teams[0].name} ${world.teams[0].score}, ${world.teams[1].name} ${world.teams[1].score}, ${formatClock(world.clock)} left, ${world.screen}.`;
  if (text !== game.lastStatus) {
    game.lastStatus = text;
    statusLine.textContent = text;
  }
}

// ---- Screenshot scenes -------------------------------------------------
// ?shot= stages a real played-forward scene and freezes it, so the screenshot
// is exactly what a short game looks like. Every scene is deterministic for
// its seed: the autopilot steers the human team's controlled player.

/**
 * Play a world forward with the autopilot steering every player.
 * `stopOnGoal` stops the moment a goal is scored (for the goal scene);
 * otherwise play continues through the celebration to the next kickoff.
 * `until` is checked after every step: return true to freeze the frame.
 */
function simulateWithAutopilot(target, maxSeconds, options = {}) {
  const { stopOnGoal = true, until = null } = options;
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (target.screen === SCREEN_PLAY) {
      stepPlay(target, STEP, false, true);
      if (target.screen === SCREEN_GOAL && stopOnGoal) return target.screen;
    } else if (target.screen === SCREEN_GOAL) {
      updateClock(target, STEP);
      updateParticles(target, STEP);
    } else {
      return target.screen;
    }
    if (until && until(target)) return target.screen;
  }
  return target.screen;
}

/** Mid-match action: play forward until Garuda FC is pressing the right goal.
 *  Goals along the way are fine — play continues past the celebration and the
 *  frozen frame is a normal mid-play moment, not the goal itself. */
function stageMatch() {
  const until = (w) => {
    if (w.screen !== SCREEN_PLAY || w.time < 15) return false;
    const ball = w.ball;
    const speed = Math.hypot(ball.vx, ball.vy);
    return ball.x > PITCH.width * 0.7 && ball.z < 10 && speed > 60;
  };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const tryWorld = createWorld(seed + attempt * 13);
    tryWorld.matchSeconds = world.matchSeconds;
    tryWorld.clock = world.matchSeconds;
    tryWorld.screen = SCREEN_PLAY;
    simulateWithAutopilot(tryWorld, 90, { stopOnGoal: false, until });
    if (until(tryWorld)) {
      copyWorld(world, tryWorld);
      return;
    }
  }
  // Fallback: a plain run on the main world, frozen mid-play.
  world.screen = SCREEN_PLAY;
  simulateWithAutopilot(world, 60, { stopOnGoal: false, until });
}

/** A goal celebration: play forward (trying seeds) until someone scores. */
function stageGoal() {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const tryWorld = createWorld(seed + attempt * 31);
    tryWorld.matchSeconds = world.matchSeconds;
    tryWorld.clock = world.matchSeconds;
    tryWorld.muted = true;
    tryWorld.screen = SCREEN_PLAY;
    const screen = simulateWithAutopilot(tryWorld, 150);
    if (screen === SCREEN_GOAL) {
      // Step 0.9s into the celebration: the banner is up and the confetti flies.
      for (let i = 0; i < Math.floor(0.9 / STEP); i += 1) {
        updateClock(tryWorld, STEP);
        updateParticles(tryWorld, STEP);
      }
      copyWorld(world, tryWorld);
      return;
    }
  }
  // Fallback: no goal in ten tries — stage a goal by hand from a played position.
  world.screen = SCREEN_PLAY;
  simulateWithAutopilot(world, 30);
  world.ball.x = PITCH.width - 30;
  world.ball.y = PITCH.height / 2;
  world.ball.vx = 0;
  world.ball.vy = 0;
  scoreGoal(world, world.teams[0]);
  for (let i = 0; i < Math.floor(0.9 / STEP); i += 1) {
    updateClock(world, STEP);
    updateParticles(world, STEP);
  }
}

/** Full time: a short match, played out, preferring one with a goal in it. */
function stageFulltime() {
  const seconds = world.matchSeconds;
  // Goal celebrations pause the clock, so the simulation needs room past the
  // match length or it ends still playing.
  const cap = seconds + 40;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const tryWorld = createWorld(seed + attempt * 17);
    tryWorld.matchSeconds = seconds;
    tryWorld.clock = seconds;
    tryWorld.muted = true;
    tryWorld.screen = SCREEN_PLAY;
    const screen = simulateWithAutopilot(tryWorld, cap, { stopOnGoal: false });
    if (screen === SCREEN_FULLTIME && (tryWorld.teams[0].score + tryWorld.teams[1].score > 0 || attempt === 9)) {
      copyWorld(world, tryWorld);
      return;
    }
  }
  world.screen = SCREEN_PLAY;
  simulateWithAutopilot(world, cap, { stopOnGoal: false });
}

function copyWorld(target, source) {
  target.teams = source.teams;
  target.ball = source.ball;
  target.particles = source.particles;
  target.time = source.time;
  target.clock = source.clock;
  target.goalTimer = source.goalTimer;
  target.lastGoal = source.lastGoal;
  target.crowdExcite = source.crowdExcite;
  target.shotFlash = source.shotFlash;
  target.possession = source.possession;
  target.kickoffTeam = source.kickoffTeam;
  target.controlled = source.controlled;
  target.screen = source.screen;
  target.seed = source.seed;
}

function stageShot() {
  if (shotName === 'match') {
    stageMatch();
  } else if (shotName === 'goal') {
    stageGoal();
  } else if (shotName === 'fulltime') {
    stageFulltime();
  }
  // 'title' (or anything else) keeps the title screen over the kickoff formation.
  game.frozen = true;
  drawGame(ctx, world);
  drawScreens(ctx, world, input);
  game.shotReady = true;
  document.title = `Garuda Cup — shot ${shotName ?? 'title'} ready`;
}

// ---- Boot ----------------------------------------------------------------

if (shotName) {
  stageShot();
  // Keep repainting the frozen frame so the canvas never goes blank.
  const repaint = () => {
    drawGame(ctx, world);
    drawScreens(ctx, world, input);
    requestAnimationFrame(repaint);
  };
  requestAnimationFrame(repaint);
} else {
  game.lastInputAt = performance.now();
  requestAnimationFrame(frame);
}
