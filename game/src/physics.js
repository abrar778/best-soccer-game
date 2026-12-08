// Ball and player movement: friction, dribbling, shooting, passing, tackling,
// bouncing off the walls and the goal posts, and the ball's height when it rises.
// Everything here is pure motion on the world state; decisions live in ai.js.

import { BALL, PITCH, PLAYER, clamp, distance } from './config.js';
import { attackedGoal, updateControlled } from './world.js';

/** Move the ball one step: friction, gravity, walls, posts and the net. */
export function stepBall(world, dt) {
  const ball = world.ball;
  const friction = ball.z > 1 ? BALL.frictionAir : BALL.frictionGround;
  const damp = Math.exp(-friction * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Height: a shot rises, gravity brings it back, and it bounces on landing.
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= BALL.gravity * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -60) ball.vz = -ball.vz * BALL.bounceRestitution;
      else ball.vz = 0;
    }
  }

  const midY = PITCH.height / 2;
  const halfMouth = PITCH.goalMouth / 2;
  const inMouth = Math.abs(ball.y - midY) < halfMouth;

  // Top and bottom walls always bounce the ball back in.
  if (ball.y < BALL.radius) {
    ball.y = BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.wallRestitution;
  } else if (ball.y > PITCH.height - BALL.radius) {
    ball.y = PITCH.height - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.wallRestitution;
  }

  // The goal lines: inside the mouth the ball flies into the net (and out of play
  // once checkGoal scores it); outside the mouth the line is a wall.
  if (ball.x < BALL.radius && !inMouth) {
    ball.x = BALL.radius;
    ball.vx = Math.abs(ball.vx) * BALL.wallRestitution;
  } else if (ball.x > PITCH.width - BALL.radius && !inMouth) {
    ball.x = PITCH.width - BALL.radius;
    ball.vx = -Math.abs(ball.vx) * BALL.wallRestitution;
  }

  // The goal posts are solid circles: the ball pings off them.
  bounceOffPost(ball, 0, midY - halfMouth);
  bounceOffPost(ball, 0, midY + halfMouth);
  bounceOffPost(ball, PITCH.width, midY - halfMouth);
  bounceOffPost(ball, PITCH.width, midY + halfMouth);

  // Inside the net, the netting kills the ball's speed so it drops and stays in.
  if (ball.x < -4 || ball.x > PITCH.width + 4) {
    ball.vx *= Math.exp(-4 * dt);
    ball.vy *= Math.exp(-4 * dt);
  }
}

function bounceOffPost(ball, px, py) {
  const dx = ball.x - px;
  const dy = ball.y - py;
  const d = Math.hypot(dx, dy);
  const min = BALL.radius + PITCH.postRadius;
  if (d === 0 || d >= min || ball.z > 20) return;
  const nx = dx / d;
  const ny = dy / d;
  ball.x = px + nx * min;
  ball.y = py + ny * min;
  const dot = ball.vx * nx + ball.vy * ny;
  if (dot < 0) {
    ball.vx -= (1 + BALL.postRestitution) * dot * nx;
    ball.vy -= (1 + BALL.postRestitution) * dot * ny;
  }
}

/** Move one player toward `move` (a unit vector, or zero), with acceleration and friction. */
export function stepPlayer(world, player, dt, moveX, moveY, sprinting) {
  if (player.stumble > 0) {
    player.stumble -= dt;
    moveX = 0;
    moveY = 0;
    sprinting = false;
  }
  const speed = sprinting && player.stamina > 1 ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
  if (sprinting && player.stamina > 1 && (moveX !== 0 || moveY !== 0)) {
    player.stamina = Math.max(0, player.stamina - PLAYER.staminaSprintDrain * dt);
  } else {
    player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRecover * dt);
  }
  player.sprinting = sprinting && player.stamina > 1;
  const length = Math.hypot(moveX, moveY);
  if (length > 0.01) {
    const nx = moveX / length;
    const ny = moveY / length;
    player.vx += nx * PLAYER.accel * dt;
    player.vy += ny * PLAYER.accel * dt;
    player.facing = Math.atan2(ny, nx);
  }
  const damp = Math.exp(-PLAYER.friction * dt);
  player.vx *= damp;
  player.vy *= damp;
  // Cap the speed so a sprint never runs away.
  const current = Math.hypot(player.vx, player.vy);
  const max = speed * 1.15;
  if (current > max) {
    player.vx = (player.vx / current) * max;
    player.vy = (player.vy / current) * max;
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
}

/** Gently push overlapping players apart so they never stack on one spot. */
export function separatePlayers(world) {
  const all = [...world.teams[0].players, ...world.teams[1].players];
  for (let i = 0; i < all.length; i += 1) {
    for (let j = i + 1; j < all.length; j += 1) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER.radius * 2 - 2;
      if (d === 0 || d >= min) continue;
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

/** Who, if anyone, has the ball under control right now? */
export function findController(world) {
  const ball = world.ball;
  if (ball.z > 14) return null;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > PLAYER.controlBallSpeed) return null;
  let best = null;
  let bestDistance = PLAYER.controlRadius;
  for (const team of world.teams) {
    for (const player of team.players) {
      const d = distance(player.x, player.y, ball.x, ball.y);
      if (d < bestDistance) {
        bestDistance = d;
        best = player;
      }
    }
  }
  return best;
}

/** The ball sticks to its controller and follows them, a dribble ahead of their feet. */
export function dribbleBall(world) {
  const ball = world.ball;
  for (const team of world.teams) {
    for (const player of team.players) player.hasBall = false;
  }
  const controller = findController(world);
  if (!controller) {
    world.possession = -1;
    return null;
  }
  controller.hasBall = true;
  world.possession = controller.team;
  const fx = Math.cos(controller.facing);
  const fy = Math.sin(controller.facing);
  ball.x = controller.x + fx * PLAYER.dribbleDistance;
  ball.y = controller.y + fy * PLAYER.dribbleDistance;
  ball.z = 0;
  ball.vz = 0;
  ball.vx = controller.vx;
  ball.vy = controller.vy;
  ball.lastTouch = controller.team;
  return controller;
}

/** Shoot: the ball flies at the goal the player's team attacks, rising as it goes. */
export function shoot(world, player) {
  const ball = world.ball;
  const goal = attackedGoal(world.teams[player.team]);
  const goalY = PITCH.height / 2 + (world.random() - 0.5) * PITCH.goalMouth * 0.55;
  return shootAt(world, player, goal.x, goalY);
}

/** Shoot at an exact spot (the mouse cursor): a rising shot in that direction. */
export function shootAt(world, player, x, y) {
  const ball = world.ball;
  const dx = x - ball.x;
  const dy = y - ball.y;
  const length = Math.hypot(dx, dy) || 1;
  const power = BALL.shootSpeed * (0.9 + world.random() * 0.2);
  ball.vx = (dx / length) * power;
  ball.vy = (dy / length) * power;
  ball.vz = BALL.shootRise * (0.7 + world.random() * 0.5);
  ball.lastTouch = player.team;
  player.hasBall = false;
  world.possession = -1;
  updateControlled(world);
  return true;
}

/** Pass: pick the best teammate and lead them with the ball. */
export function pass(world, player) {
  const ball = world.ball;
  const team = world.teams[player.team];
  const goal = attackedGoal(team);
  let best = null;
  let bestScore = -Infinity;
  for (const mate of team.players) {
    if (mate === player) continue;
    const forward = goal.sign * (mate.x - player.x); // how far up the pitch the pass goes
    const openness = nearestOpponentDistance(world, mate);
    const dist = distance(player.x, player.y, mate.x, mate.y);
    if (dist < 30 || dist > 520) continue;
    const score = forward * 1.4 + openness * 1.1 - dist * 0.25 + (mate.role === 'FW' ? 40 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return false;
  // Lead the receiver: aim where they will be, not where they are.
  const lead = 0.35;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const length = Math.hypot(dx, dy) || 1;
  // A short pass travels softly so the receiver can trap it; a long one is hit
  // harder and friction slows it down on the way (a hot short pass is untrappable).
  const passSpeed = clamp(length * 1.5, 220, BALL.passSpeed);
  ball.vx = (dx / length) * passSpeed;
  ball.vy = (dy / length) * passSpeed;
  ball.vz = BALL.passRise;
  ball.lastTouch = player.team;
  player.hasBall = false;
  world.possession = -1;
  updateControlled(world);
  return true;
}

function nearestOpponentDistance(world, player) {
  const opponents = world.teams[player.team === 0 ? 1 : 0].players;
  let best = Infinity;
  for (const opp of opponents) {
    best = Math.min(best, distance(player.x, player.y, opp.x, opp.y));
  }
  return best;
}

/**
 * Tackle: the nearest opponent with the ball loses it. Works about half the time;
 * a failed tackle costs stamina and leaves the tackler a step behind.
 */
export function tackle(world, player) {
  const ball = world.ball;
  const opponents = world.teams[player.team === 0 ? 1 : 0].players;
  let carrier = null;
  for (const opp of opponents) {
    if (opp.hasBall) carrier = opp;
  }
  if (!carrier) return false;
  if (distance(player.x, player.y, carrier.x, carrier.y) > 34) return false;
  player.stamina = Math.max(0, player.stamina - PLAYER.staminaTackleCost);
  if (world.random() < 0.55) {
    const angle = world.random() * Math.PI * 2;
    ball.vx = Math.cos(angle) * BALL.tacklePopSpeed;
    ball.vy = Math.sin(angle) * BALL.tacklePopSpeed;
    ball.vz = 60;
    ball.lastTouch = player.team;
    carrier.hasBall = false;
    carrier.stumble = 0.45;
    world.possession = -1;
    updateControlled(world);
    return true;
  }
  player.stumble = 0.3;
  return false;
}

/** Where the ball will be in `seconds`, for goalkeepers and chasers to aim at. */
export function predictBall(ball, seconds) {
  return {
    x: ball.x + ball.vx * seconds,
    y: ball.y + ball.vy * seconds,
  };
}

/** Let confetti fall and fade. */
export function updateParticles(world, dt) {
  for (const p of world.particles) {
    p.age += dt;
    p.vz -= 420 * dt;
    p.z += p.vz * dt;
    if (p.z < 0) {
      p.z = 0;
      p.vz = 0;
      p.vx *= Math.exp(-3 * dt);
      p.vy *= Math.exp(-3 * dt);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.angle += p.spin * dt;
  }
  world.particles = world.particles.filter((p) => p.age < p.life);
}
