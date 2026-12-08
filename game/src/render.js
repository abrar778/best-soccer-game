// Everything the eye sees: the striped pitch, the marked lines, the goals with
// nets, the crowd around the stands, the players with their numbers, the ball
// with its shadow, the confetti, and the scoreboard with the clock.

import { BALL, CANVAS_HEIGHT, CANVAS_WIDTH, PITCH, PLAYER } from './config.js';
import { formatClock } from './world.js';

const FONT = 'Arial, Helvetica, sans-serif';

/** Draw the whole match: stands, pitch, goals, players, ball, particles, scoreboard. */
export function drawGame(ctx, world) {
  drawStands(ctx, world);
  ctx.save();
  ctx.translate(PITCH.offsetX, PITCH.offsetY);
  drawPitch(ctx);
  drawGoals(ctx, world);
  drawPlayers(ctx, world);
  drawBall(ctx, world);
  drawParticles(ctx, world);
  ctx.restore();
  drawScoreboard(ctx, world);
  drawHints(ctx, world);
  if (world.shotFlash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(world.shotFlash * 0.5).toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }
}

/** The dark stands and the crowd dots that jump when a goal goes in. */
function drawStands(ctx, world) {
  ctx.fillStyle = '#14301f';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  // Stand bands around the pitch.
  ctx.fillStyle = '#1d4a2c';
  const m = 14;
  ctx.fillRect(PITCH.offsetX - 44, PITCH.offsetY - 44, PITCH.width + 88, PITCH.height + 88);
  ctx.fillStyle = '#14301f';
  ctx.fillRect(PITCH.offsetX - m, PITCH.offsetY - m, PITCH.width + m * 2, PITCH.height + m * 2);
  const now = world.time + (world.screen === 'goal' ? (2.8 - world.goalTimer) * 2 : 0);
  for (const dot of world.crowd) {
    const jump = world.crowdExcite > 0 ? Math.abs(Math.sin(now * 9 + dot.phase)) * world.crowdExcite * 7 : 0;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - jump, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The striped pitch and its white markings. */
function drawPitch(ctx) {
  // Mowing stripes, alternating light and dark green.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3da33d' : '#359636';
    ctx.fillRect((PITCH.width / stripes) * i, 0, PITCH.width / stripes + 1, PITCH.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  // Boundary.
  ctx.strokeRect(1.5, 1.5, PITCH.width - 3, PITCH.height - 3);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.width / 2, 0);
  ctx.lineTo(PITCH.width / 2, PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.width / 2, PITCH.height / 2, 62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.width / 2, PITCH.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and six-yard boxes, both ends.
  for (const side of [0, 1]) {
    const x = side === 0 ? 0 : PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(x + (dir === 1 ? 0 : -150), PITCH.height / 2 - 110, 150, 220);
    ctx.strokeRect(x + (dir === 1 ? 0 : -62), PITCH.height / 2 - 62, 62, 124);
    // Penalty spot and arc.
    ctx.beginPath();
    ctx.arc(x + dir * 104, PITCH.height / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + dir * 104, PITCH.height / 2, 52, dir === 1 ? -Math.PI / 3.2 : Math.PI - Math.PI / 3.2, dir === 1 ? Math.PI / 3.2 : Math.PI + Math.PI / 3.2);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, start] of [
    [0, 0, 0],
    [PITCH.width, 0, Math.PI / 2],
    [0, PITCH.height, -Math.PI / 2],
    [PITCH.width, PITCH.height, Math.PI],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, start, start + Math.PI / 2);
    ctx.stroke();
  }
}

/** The two goals: posts, crossbar line and a net that sticks out past the line. */
function drawGoals(ctx, world) {
  const midY = PITCH.height / 2;
  const halfMouth = PITCH.goalMouth / 2;
  for (const side of [0, 1]) {
    const lineX = side === 0 ? 0 : PITCH.width;
    const out = side === 0 ? -1 : 1; // the net hangs outside the pitch
    const depth = PITCH.goalDepth;
    // Net box.
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(
      Math.min(lineX, lineX + out * depth),
      midY - halfMouth,
      depth,
      PITCH.goalMouth,
    );
    // Net mesh.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i += 1) {
      const y = midY - halfMouth + (PITCH.goalMouth / 4) * i;
      ctx.beginPath();
      ctx.moveTo(lineX, y);
      ctx.lineTo(lineX + out * depth, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 2; i += 1) {
      const x = lineX + (out * depth * i) / 2;
      ctx.beginPath();
      ctx.moveTo(x, midY - halfMouth);
      ctx.lineTo(x, midY + halfMouth);
      ctx.stroke();
    }
    // Posts and the goal line between them.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lineX, midY - halfMouth, PITCH.postRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lineX, midY + halfMouth, PITCH.postRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(lineX, midY - halfMouth);
    ctx.lineTo(lineX, midY + halfMouth);
    ctx.stroke();
  }
  void world;
}

/** The ten players: shadows, shirts, numbers, and the ring on the one you control. */
function drawPlayers(ctx, world) {
  for (const team of world.teams) {
    for (const player of team.players) {
      drawPlayerShadow(ctx, player.x, player.y);
      // Shirt.
      ctx.fillStyle = team.color;
      ctx.strokeStyle = team.dark;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // A pale ring shows the direction the player faces.
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, PLAYER.radius - 4.5, player.facing - 0.5, player.facing + 0.5);
      ctx.stroke();
      // Number.
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(player.number), player.x, player.y + 0.5);
      // The controlled player gets a bright ring, a YOU tag and a stamina bar.
      if (world.controlled === player && world.screen !== 'title') {
        ctx.strokeStyle = '#ffd94d';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x, player.y, PLAYER.radius + 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffd94d';
        ctx.font = `bold 11px ${FONT}`;
        ctx.fillText('YOU', player.x, player.y - PLAYER.radius - 16);
        drawStaminaBar(ctx, player);
      }
      // A tackled player sees stars for a moment.
      if (player.stumble > 0.25) {
        ctx.fillStyle = '#ffe14d';
        ctx.font = `bold 12px ${FONT}`;
        ctx.fillText('✦', player.x + 14, player.y - 14);
      }
    }
  }
}

function drawPlayerShadow(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, PLAYER.radius + 2, (PLAYER.radius + 2) * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawStaminaBar(ctx, player) {
  const w = 34;
  const h = 5;
  const x = player.x - w / 2;
  const y = player.y + PLAYER.radius + 7;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  const frac = player.stamina / 100;
  ctx.fillStyle = frac > 0.5 ? '#7be382' : frac > 0.25 ? '#ffd94d' : '#ff6b5e';
  ctx.fillRect(x, y, w * frac, h);
}

/** The ball: a shadow on the grass and the ball itself, lifted by its height. */
function drawBall(ctx, world) {
  const ball = world.ball;
  const lift = ball.z;
  const shadowScale = Math.max(0.45, 1 - lift / 220);
  ctx.fillStyle = `rgba(0,0,0,${(0.32 * shadowScale).toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(ball.x + 2, ball.y + 3, BALL.radius * shadowScale + 2, (BALL.radius * shadowScale + 2) * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  const by = ball.y - lift;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#222222';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, by, BALL.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Pentagon spots, so the ball reads at speed.
  ctx.fillStyle = '#222222';
  ctx.beginPath();
  ctx.arc(ball.x, by, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 4.5, by - 3.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 4.5, by - 3.5, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x - 4, by + 4, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ball.x + 4, by + 4, 1.6, 0, Math.PI * 2);
  ctx.fill();
}

/** Confetti squares from a goal, spinning as they fall. */
function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y - p.z * 0.6);
    ctx.rotate(p.angle);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
    ctx.restore();
  }
}

/** The scoreboard, top centre: team names, the score and the match clock. */
export function drawScoreboard(ctx, world) {
  const a = world.teams[0];
  const b = world.teams[1];
  const w = 560;
  const h = 56;
  const x = (CANVAS_WIDTH - w) / 2;
  const y = 14;
  ctx.fillStyle = 'rgba(10,18,12,0.88)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Team names.
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillStyle = a.color;
  ctx.fillText(a.short, x + 118, y + h / 2);
  ctx.fillStyle = b.color;
  ctx.fillText(b.short, x + w - 118, y + h / 2);
  // Score.
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(`${a.score}  -  ${b.score}`, x + w / 2, y + h / 2 - 1);
  // Clock, in a pill of its own.
  ctx.fillStyle = '#ffd94d';
  roundRect(ctx, x + w / 2 - 52, y + h - 4, 104, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillText(formatClock(world.clock), x + w / 2, y + h + 8);
}

/** Small control hints along the bottom of the screen. */
function drawHints(ctx, world) {
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = `13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const muted = world.muted ? 'M: unmute' : 'M: mute';
  ctx.fillText(`WASD / arrows move · SPACE shoot · SHIFT / X pass & tackle · ${muted} · P pause`, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 12);
}

/** A rounded rectangle path, filled by the caller. */
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A big centred button; returns nothing, hit-testing lives in ui.js. */
export function drawButton(ctx, x, y, w, h, label, hover) {
  ctx.fillStyle = hover ? '#ffd94d' : '#f5c518';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  ctx.fillStyle = '#111111';
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

/** Dim the pitch behind an overlay panel. */
export function dimScreen(ctx, alpha) {
  ctx.fillStyle = `rgba(6,12,8,${alpha})`;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
}
