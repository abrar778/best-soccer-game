// The world: the pitch, the goals, the two teams, the ball, the score and the clock.
// This file owns the match state machine (title, playing, goal, fulltime, paused)
// and nothing else: movement lives in physics.js, decisions in ai.js.

import { BALL, FORMATION, MATCH, PITCH, PLAYER, TEAMS, clamp, mulberry32 } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_GOAL = 'goal';
export const SCREEN_FULLTIME = 'fulltime';
export const SCREEN_PAUSED = 'paused';

export const EVENT_NONE = 0;
export const EVENT_GOAL = 1;
export const EVENT_FULLTIME = 2;

/** Build a fresh world. `seed` drives the crowd, the kickoff and every random choice. */
export function createWorld(seed) {
  const world = {
    seed,
    random: mulberry32(seed),
    screen: SCREEN_TITLE,
    time: 0, // seconds since the match started (play time only)
    clock: MATCH.seconds, // seconds left on the match clock
    matchSeconds: MATCH.seconds,
    goalTimer: 0, // counts down the goal celebration
    lastGoal: null, // { team, scorer, minute }
    crowdExcite: 0, // 0..1, the crowd jumps while this is high
    teams: [],
    ball: null,
    particles: [],
    controlled: null, // the player the human controls (Garuda FC)
    possession: -1, // team id holding the ball, -1 when loose
    kickoffTeam: 0,
    crowd: [], // pre-placed crowd dots around the pitch
    shotFlash: 0, // white flash timer after a goal
  };
  buildCrowd(world);
  resetMatch(world);
  return world;
}

/** Place the crowd dots in the stands around the pitch, once, from the world seed. */
function buildCrowd(world) {
  const random = mulberry32(world.seed * 7919 + 13);
  const dots = [];
  const band = 26; // stands depth, in pixels
  const gap = 15;
  const palette = ['#f5d76e', '#e74c3c', '#3498db', '#ecf0f1', '#f39c12', '#9b59b6', '#1abc9c'];
  // Top and bottom stands.
  for (let x = PITCH.offsetX - band; x <= PITCH.offsetX + PITCH.width + band; x += gap) {
    dots.push({ x, y: PITCH.offsetY - band + random() * band, color: palette[(random() * palette.length) | 0], phase: random() * Math.PI * 2 });
    dots.push({ x, y: PITCH.offsetY + PITCH.height + random() * band, color: palette[(random() * palette.length) | 0], phase: random() * Math.PI * 2 });
  }
  // Left and right stands.
  for (let y = PITCH.offsetY; y <= PITCH.offsetY + PITCH.height; y += gap) {
    dots.push({ x: PITCH.offsetX - band + random() * band, y, color: palette[(random() * palette.length) | 0], phase: random() * Math.PI * 2 });
    dots.push({ x: PITCH.offsetX + PITCH.width + random() * band, y, color: palette[(random() * palette.length) | 0], phase: random() * Math.PI * 2 });
  }
  world.crowd = dots;
}

/** Make one team of five players at their formation spots. */
function makeTeam(teamDef, attacksRight) {
  const players = teamDef.players.map((def, index) => {
    const spot = FORMATION[index];
    const fx = attacksRight ? spot[0] : 1 - spot[0];
    return {
      team: teamDef.id,
      number: def.number,
      name: def.name,
      role: def.role,
      homeX: fx * PITCH.width,
      homeY: spot[1] * PITCH.height,
      x: fx * PITCH.width,
      y: spot[1] * PITCH.height,
      vx: 0,
      vy: 0,
      facing: attacksRight ? 0 : Math.PI, // radians, 0 faces right
      stamina: PLAYER.staminaMax,
      sprinting: false,
      stumble: 0, // seconds of lost control after a tackle
      hasBall: false,
      ai: { moveX: 0, moveY: 0, sprint: false, wantShoot: false, wantPass: false },
    };
  });
  return { ...teamDef, attacksRight, players, score: 0 };
}

/** Reset the whole match: scores, clock, teams and the ball at the centre spot. */
export function resetMatch(world) {
  world.teams = TEAMS.map((def) => makeTeam(def, def.attacksRight));
  world.ball = {
    x: PITCH.width / 2,
    y: PITCH.height / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    lastTouch: -1,
  };
  world.particles = [];
  world.time = 0;
  world.clock = world.matchSeconds;
  world.goalTimer = 0;
  world.lastGoal = null;
  world.crowdExcite = 0;
  world.shotFlash = 0;
  world.possession = -1;
  world.kickoffTeam = 0;
  placeKickoff(world, 0);
  updateControlled(world);
}

/** Line both teams up for a kickoff; `teamId` kicks off. */
export function placeKickoff(world, teamId) {
  world.kickoffTeam = teamId;
  for (const team of world.teams) {
    for (const player of team.players) {
      player.x = player.homeX;
      player.y = player.homeY;
      player.vx = 0;
      player.vy = 0;
      player.stumble = 0;
      player.hasBall = false;
      player.facing = team.attacksRight ? 0 : Math.PI;
    }
  }
  // The kicking team's forward stands beside the ball; the other forward waits outside the circle.
  const kicker = world.teams[teamId].players[4];
  kicker.x = PITCH.width / 2 + (teamId === 0 ? -PLAYER.dribbleDistance - 4 : PLAYER.dribbleDistance + 4);
  kicker.y = PITCH.height / 2;
  world.ball.x = PITCH.width / 2;
  world.ball.y = PITCH.height / 2;
  world.ball.z = 0;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.vz = 0;
  world.ball.lastTouch = teamId;
  world.possession = teamId;
  kicker.hasBall = true;
  updateControlled(world);
}

/** Pick the human-controlled player: the Garuda FC player nearest the ball. */
export function updateControlled(world) {
  const team = world.teams[0];
  let best = team.players[0];
  let bestDistance = Infinity;
  for (const player of team.players) {
    if (player.role === 'GK') continue;
    const dx = player.x - world.ball.x;
    const dy = player.y - world.ball.y;
    const d = dx * dx + dy * dy;
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  // Keep the goalkeeper out of it unless the ball is right on top of him.
  const keeper = team.players[0];
  const keeperDistance = Math.hypot(keeper.x - world.ball.x, keeper.y - world.ball.y);
  world.controlled = keeperDistance < 60 ? keeper : best;
}

/** The goal a team attacks: its centre x and the direction into it. */
export function attackedGoal(team) {
  return team.attacksRight
    ? { x: PITCH.width, sign: 1 }
    : { x: 0, sign: -1 };
}

/** The goal a team defends: its centre x. */
export function defendedGoal(team) {
  return team.attacksRight ? { x: 0, sign: -1 } : { x: PITCH.width, sign: 1 };
}

/** Has the ball crossed a goal line inside the mouth? Returns the scoring team or null. */
export function checkGoal(world) {
  const ball = world.ball;
  if (ball.z > 26) return null; // a ball flying high over the bar is not a goal
  const midY = PITCH.height / 2;
  const halfMouth = PITCH.goalMouth / 2;
  if (Math.abs(ball.y - midY) > halfMouth - BALL.radius) return null;
  // The ball crossed the left line: the team attacking left (Komodo United) scores.
  if (ball.x < -BALL.radius) return world.teams[1];
  // The ball crossed the right line: the team attacking right (Garuda FC) scores.
  if (ball.x > PITCH.width + BALL.radius) return world.teams[0];
  return null;
}

/** Score a goal: update the score, start the celebration and throw confetti. */
export function scoreGoal(world, team) {
  team.score += 1;
  const scorer = nearestPlayer(world, team, world.ball.x, world.ball.y);
  world.lastGoal = { team: team.id, scorer: scorer ? scorer.name : '—', minute: Math.max(1, Math.ceil(world.time / 60)) };
  world.screen = SCREEN_GOAL;
  world.goalTimer = MATCH.goalCelebrationSeconds;
  world.crowdExcite = 1;
  world.shotFlash = 0.35;
  spawnConfetti(world, team);
  return EVENT_GOAL;
}

function nearestPlayer(world, team, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const player of team.players) {
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/** Burst of confetti from the goal the ball just entered. */
function spawnConfetti(world, team) {
  const goalX = team.attacksRight ? PITCH.width : 0;
  const colors = ['#f5d76e', '#e74c3c', '#3498db', '#ecf0f1', '#f39c12', '#1abc9c', team.color];
  for (let i = 0; i < 130; i += 1) {
    const angle = world.random() * Math.PI * 2;
    const speed = 60 + world.random() * 260;
    world.particles.push({
      x: goalX + (team.attacksRight ? -20 : 20),
      y: PITCH.height / 2 + (world.random() - 0.5) * PITCH.goalMouth,
      z: 10 + world.random() * 60,
      vx: Math.cos(angle) * speed * (team.attacksRight ? -1 : 1) * 0.6,
      vy: Math.sin(angle) * speed,
      vz: 120 + world.random() * 260,
      life: 1.6 + world.random() * 1.2,
      age: 0,
      color: colors[(world.random() * colors.length) | 0],
      size: 3 + world.random() * 4,
      spin: (world.random() - 0.5) * 12,
      angle: world.random() * Math.PI * 2,
    });
  }
}

/** Advance the match clock and the celebration timer. Returns an event flag. */
export function updateClock(world, dt) {
  if (world.screen === SCREEN_GOAL) {
    world.goalTimer -= dt;
    if (world.goalTimer <= 0) {
      // The conceding team kicks off.
      const conceding = world.lastGoal.team === 0 ? 1 : 0;
      placeKickoff(world, conceding);
      world.screen = SCREEN_PLAY;
    }
    return EVENT_NONE;
  }
  if (world.screen !== SCREEN_PLAY) return EVENT_NONE;
  world.time += dt;
  world.clock -= dt;
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.25);
  world.shotFlash = Math.max(0, world.shotFlash - dt * 1.4);
  if (world.clock <= 0) {
    world.clock = 0;
    world.screen = SCREEN_FULLTIME;
    return EVENT_FULLTIME;
  }
  return EVENT_NONE;
}

/** The match result for Garuda FC: 'WIN', 'DRAW' or 'LOSE'. */
export function matchResult(world) {
  const a = world.teams[0].score;
  const b = world.teams[1].score;
  if (a > b) return 'WIN';
  if (a < b) return 'LOSE';
  return 'DRAW';
}

/** 'MM:SS' for the scoreboard clock. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}

/** Keep every player inside the pitch (goalkeepers stay near their goal). */
export function clampPlayers(world) {
  for (const team of world.teams) {
    for (const player of team.players) {
      player.x = clamp(player.x, PLAYER.radius, PITCH.width - PLAYER.radius);
      player.y = clamp(player.y, PLAYER.radius, PITCH.height - PLAYER.radius);
    }
  }
}
