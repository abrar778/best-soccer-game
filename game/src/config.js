// Shared constants for Garuda FC vs Komodo United — a top-down 2D soccer game.
// Every number the game uses lives here, so tuning never touches the other files.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;

// The pitch, in pitch-local coordinates (0,0 is the pitch's top-left corner).
export const PITCH = {
  width: 1160,
  height: 560,
  // Pitch offset inside the canvas: room for the scoreboard above and the crowd around.
  offsetX: 60,
  offsetY: 108,
  goalMouth: 150, // height of the goal mouth, centred on the pitch's middle line
  goalDepth: 26, // how deep the net sticks out past the goal line
  postRadius: 6,
};

// Match rules.
export const MATCH = {
  seconds: 120, // a 2:00 match
  goalCelebrationSeconds: 2.8,
  teamSize: 5,
};

// Player movement and the ball.
export const PLAYER = {
  radius: 13,
  walkSpeed: 175, // px per second
  sprintSpeed: 258, // px per second while sprinting (drains stamina)
  accel: 1400, // px per second squared
  friction: 6.5, // velocity damping when no input
  staminaMax: 100,
  staminaSprintDrain: 26, // per second while sprinting
  staminaRecover: 14, // per second while walking or idle
  staminaTackleCost: 12,
  dribbleDistance: 20, // ball sits this far ahead of a dribbling player
  controlRadius: 26, // ball is under control inside this distance and slow enough
  controlBallSpeed: 300, // ball must be slower than this to be controlled
};

export const BALL = {
  radius: 8,
  frictionGround: 1.15, // exponential damping per second on the ground
  frictionAir: 0.25, // damping per second while airborne
  wallRestitution: 0.55,
  postRestitution: 0.62,
  gravity: 980, // px per second squared, pulls the ball's height back down
  bounceRestitution: 0.42,
  shootSpeed: 560, // a full shot, px per second
  shootRise: 300, // upward velocity of a shot, so it visibly rises
  passSpeed: 430,
  passRise: 130, // a pass hops a little off the ground
  tacklePopSpeed: 190, // how fast the ball pops loose from a tackle
};

// The two teams. Original names, never a commercial club.
export const TEAMS = [
  {
    id: 0,
    name: 'Garuda FC',
    short: 'GARUDA',
    color: '#d21f2b', // red shirts
    dark: '#8f121c',
    trim: '#ffffff',
    attacksRight: true, // defends the left goal, attacks the right goal
    players: [
      { number: 1, name: 'Bima', role: 'GK' },
      { number: 2, name: 'Arka', role: 'DF' },
      { number: 3, name: 'Saka', role: 'DF' },
      { number: 4, name: 'Raka', role: 'MF' },
      { number: 5, name: 'Dewa', role: 'FW' },
    ],
  },
  {
    id: 1,
    name: 'Komodo United',
    short: 'KOMODO',
    color: '#1f5fd2', // blue shirts
    dark: '#123f8f',
    trim: '#ffffff',
    attacksRight: false,
    players: [
      { number: 1, name: 'Kala', role: 'GK' },
      { number: 2, name: 'Nusa', role: 'DF' },
      { number: 3, name: 'Tara', role: 'DF' },
      { number: 4, name: 'Bara', role: 'MF' },
      { number: 5, name: 'Wira', role: 'FW' },
    ],
  },
];

// Kickoff formation spots (fractions of the pitch), for the team attacking right;
// the other team mirrors them. [x, y] with the goalkeeper first.
export const FORMATION = [
  [0.045, 0.5], // GK
  [0.24, 0.26], // DF
  [0.24, 0.74], // DF
  [0.42, 0.5], // MF
  [0.5, 0.5], // FW, beside the ball at kickoff
];

// AI tuning.
export const AI = {
  shootDistance: 300, // shoot when closer than this to the goal
  shootChancePerSecond: 1.1, // when in range and the lane is open
  passWhenPressedDistance: 34, // pass when an opponent is this close
  pressDistance: 240, // chase the ball carrier inside this distance
  keeperRushDistance: 200, // goalkeeper rushes a fast ball inside this distance
  supportShift: 0.18, // how far teammates shift up the pitch with the ball
};

// Deterministic random numbers, so a seed always stages the same screenshot.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const STEP = 1 / 60; // fixed simulation step, seconds

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function distance(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}
