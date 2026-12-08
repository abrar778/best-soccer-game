// The brains: how every AI player decides where to run, when to pass and when to shoot.
// The same logic steers the human team's controlled player in screenshot scenes
// (autopilotControl), so the screenshots show a real game being played.

import { AI, PITCH, PLAYER, clamp, distance } from './config.js';
import { attackedGoal, defendedGoal } from './world.js';
import { pass, predictBall, shoot, tackle } from './physics.js';

/** One decision per player, every step: where to move, whether to sprint or act. */
export function decidePlayer(world, player, dt) {
  const ball = world.ball;
  const team = world.teams[player.team];
  const opponents = world.teams[player.team === 0 ? 1 : 0];
  const hasBall = player.hasBall;
  const ourBall = world.possession === player.team;

  if (player.role === 'GK') return decideGoalkeeper(world, player, dt);

  const decision = { moveX: 0, moveY: 0, sprint: false, shoot: false, pass: false, tackle: false };

  if (hasBall) {
    // With the ball: drive at the goal, shoot in range, pass when pressed.
    const goal = attackedGoal(team);
    const goalDistance = distance(player.x, player.y, goal.x, PITCH.height / 2);
    const presser = nearestOpponent(world, player);
    if (goalDistance < AI.shootDistance && world.random() < AI.shootChancePerSecond * dt) {
      decision.shoot = true;
      return decision;
    }
    // Under real pressure the carrier passes — but not instantly: a per-second
    // chance gives them a beat to dribble past the presser first.
    if (presser && presser.distance < AI.passWhenPressedDistance && world.random() < 2.2 * dt) {
      decision.pass = true;
      return decision;
    }
    const aim = aimAtGoal(world, player);
    moveToward(decision, player, aim.x, aim.y);
    // Sidestep the nearest defender instead of running straight into them.
    if (presser && presser.distance < 70) {
      const away = steerAway(player, presser.player);
      decision.moveX += away.x * 0.7;
      decision.moveY += away.y * 0.7;
    }
    // Sprint into space; ease off when a defender is right on top of you.
    decision.sprint = (goalDistance < 320 || !presser || presser.distance > 80) && player.stamina > 30;
    return decision;
  }

  if (ourBall) {
    // A teammate has it: spread out, offer a passing lane, drift up the pitch.
    const anchor = supportSpot(world, player);
    moveToward(decision, player, anchor.x, anchor.y);
    if (distance(player.x, player.y, anchor.x, anchor.y) < 24) {
      decision.moveX = 0;
      decision.moveY = 0;
    }
    return decision;
  }

  if (world.possession === -1) {
    // A loose ball: the nearest outfield player chases it, the rest hold shape.
    // Without this, a loose ball sits dead while everyone waits for a carrier.
    const chaser = nearestOutfieldToBall(world, player.team);
    if (chaser === player) {
      const predicted = predictBall(ball, 0.2);
      moveToward(decision, player, predicted.x, predicted.y);
      decision.sprint = distance(player.x, player.y, ball.x, ball.y) > 60 && player.stamina > 25;
      return decision;
    }
    const hold = holdSpot(world, player);
    moveToward(decision, player, hold.x, hold.y);
    if (distance(player.x, player.y, hold.x, hold.y) < 20) {
      decision.moveX = 0;
      decision.moveY = 0;
    }
    return decision;
  }

  // Defending: the nearest outfield player presses the carrier, the rest hold shape.
  const carrier = ballCarrier(world);
  const presser = nearestOutfieldToBall(world, player.team);
  if (presser === player && carrier) {
    const predicted = predictBall(ball, 0.25);
    moveToward(decision, player, predicted.x, predicted.y);
    // Pressing means sprinting: a presser jogging at the carrier's walk speed
    // never closes the gap, and the carrier strolls into shooting range.
    decision.sprint = player.stamina > 15;
    // Close enough to nick the ball: try a tackle, about once a second.
    if (distance(player.x, player.y, carrier.x, carrier.y) < 32 && world.random() < 1.6 * dt) {
      decision.tackle = true;
    }
    return decision;
  }
  const hold = holdSpot(world, player);
  moveToward(decision, player, hold.x, hold.y);
  if (distance(player.x, player.y, hold.x, hold.y) < 20) {
    decision.moveX = 0;
    decision.moveY = 0;
  }
  return decision;
}

/** The goalkeeper: hold the line, track the ball, and rush a fast ball at the goal. */
function decideGoalkeeper(world, player, dt) {
  const ball = world.ball;
  const team = world.teams[player.team];
  const goal = defendedGoal(team);
  const decision = { moveX: 0, moveY: 0, sprint: false, shoot: false, pass: false, tackle: false };
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const comingAtGoal =
    (team.attacksRight && ball.vx < -160) || (!team.attacksRight && ball.vx > 160);
  const ballDistance = distance(player.x, player.y, ball.x, ball.y);
  // A loose ball near the goal is the keeper's: come and smother it.
  if (world.possession === -1 && ballDistance < 170 && Math.abs(ball.y - PITCH.height / 2) < 130) {
    const predicted = predictBall(ball, 0.15);
    moveToward(decision, player, predicted.x, predicted.y);
    decision.sprint = ballDistance > 60;
    return decision;
  }
  // A carrier walking the ball at the goal must be challenged, or they stroll in.
  const carrier = ballCarrier(world);
  if (carrier && carrier.team !== player.team) {
    const carrierGoalDistance = distance(carrier.x, carrier.y, goal.x, PITCH.height / 2);
    if (carrierGoalDistance < 150) {
      moveToward(decision, player, carrier.x, carrier.y);
      decision.sprint = true;
      if (ballDistance < 34 && world.random() < 2.0 * dt) decision.tackle = true;
      return decision;
    }
  }
  if (comingAtGoal && ballDistance < AI.keeperRushDistance && ballSpeed > 200) {
    // Rush the interception point.
    const predicted = predictBall(ball, 0.3);
    moveToward(decision, player, predicted.x, clamp(predicted.y, PITCH.height / 2 - 90, PITCH.height / 2 + 90));
    decision.sprint = true;
    return decision;
  }
  // Hold the goal line, shuffling with the ball's height on the pitch.
  // The keeper stands a step inside the pitch, not on the line itself.
  const guardX = goal.x + (team.attacksRight ? PLAYER.radius * 2 : -PLAYER.radius * 2);
  const guardY = PITCH.height / 2 + (ball.y - PITCH.height / 2) * 0.32;
  moveToward(decision, player, guardX, guardY);
  if (Math.abs(player.y - guardY) < 8) decision.moveY = 0;
  // A goalkeeper who smothers the ball clears it up the pitch to a teammate.
  if (player.hasBall) decision.pass = true;
  return decision;
}

/** Where a supporting teammate stands: their home spot, shifted up with the ball. */
function supportSpot(world, player) {
  const team = world.teams[player.team];
  const shift = AI.supportShift * PITCH.width;
  const dir = team.attacksRight ? 1 : -1;
  const ballPull = (world.ball.x - PITCH.width / 2) / (PITCH.width / 2);
  const x = clamp(player.homeX + dir * shift + ballPull * 60, 60, PITCH.width - 60);
  const y = clamp(player.homeY + (world.ball.y - PITCH.height / 2) * 0.25, 60, PITCH.height - 60);
  return { x, y };
}

/** Where a defender holds while the other team has the ball: between ball and own goal. */
function holdSpot(world, player) {
  const t = 0.35;
  const x = player.homeX + (world.ball.x - player.homeX) * t * 0.5;
  const y = clamp(
    player.homeY + (world.ball.y - player.homeY) * 0.45,
    50,
    PITCH.height - 50,
  );
  return { x, y };
}

/** Aim at the far corner of the goal from where the shooter stands. */
function aimAtGoal(world, player) {
  const team = world.teams[player.team];
  const goal = attackedGoal(team);
  const farCorner = player.y < PITCH.height / 2
    ? PITCH.height / 2 + PITCH.goalMouth * 0.32
    : PITCH.height / 2 - PITCH.goalMouth * 0.32;
  return { x: goal.x, y: farCorner };
}

function moveToward(decision, player, x, y) {
  const dx = x - player.x;
  const dy = y - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return;
  decision.moveX = dx / d;
  decision.moveY = dy / d;
}

function steerAway(player, other) {
  const dx = player.x - other.x;
  const dy = player.y - other.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d };
}

function nearestOpponent(world, player) {
  const opponents = world.teams[player.team === 0 ? 1 : 0].players;
  let best = null;
  let bestDistance = Infinity;
  for (const opp of opponents) {
    const d = distance(player.x, player.y, opp.x, opp.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = opp;
    }
  }
  return best ? { player: best, distance: bestDistance } : null;
}

function ballCarrier(world) {
  for (const team of world.teams) {
    for (const player of team.players) {
      if (player.hasBall) return player;
    }
  }
  return null;
}

function nearestOutfieldToBall(world, teamId) {
  const ball = world.ball;
  let best = null;
  let bestDistance = Infinity;
  for (const player of world.teams[teamId].players) {
    if (player.role === 'GK') continue;
    const d = distance(player.x, player.y, ball.x, ball.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = player;
    }
  }
  return best;
}

/**
 * The autopilot: the human team's controlled player, driven by the same brain,
 * used only to stage the screenshots (and as a demo if the player idles).
 * Returns the same decision shape decidePlayer returns.
 */
export function autopilotControl(world, player, dt) {
  return decidePlayer(world, player, dt);
}

/** Run one AI player's chosen action (shoot, pass or tackle) after it has moved. */
export function actOnDecision(world, player, decision) {
  if (decision.tackle && !player.hasBall) {
    tackle(world, player);
    return;
  }
  if (!player.hasBall) return;
  if (decision.shoot) {
    shoot(world, player);
  } else if (decision.pass) {
    pass(world, player);
  }
}
