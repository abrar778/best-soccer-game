// The screens over the game: the title screen, the GOAL! banner, the full-time
// result and the pause panel. This file draws them and reads their buttons;
// the match itself is stepped in main.js.

import { CANVAS_HEIGHT, CANVAS_WIDTH, PITCH } from './config.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, formatClock, matchResult, resetMatch } from './world.js';
import { button, keyPressed, KEY_START } from './input.js';
import { dimScreen, drawButton, drawScoreboard, roundRect } from './render.js';

const FONT = 'Arial, Helvetica, sans-serif';

function isHover(input, x, y, w, h) {
  return input.mouse.x >= x && input.mouse.x <= x + w && input.mouse.y >= y && input.mouse.y <= y + h;
}

/**
 * Draw the overlay for the world's current screen and return the id of a button
 * the player clicked ('start', 'again', 'resume', 'restart'), or null.
 */
export function drawScreens(ctx, world, input) {
  if (world.screen === SCREEN_TITLE) return drawTitle(ctx, world, input);
  if (world.screen === SCREEN_GOAL) return drawGoalBanner(ctx, world, input);
  if (world.screen === SCREEN_FULLTIME) return drawFullTime(ctx, world, input);
  if (world.screen === SCREEN_PAUSED) return drawPause(ctx, world, input);
  return null;
}

/** The title screen: the matchup, the controls, and the kick-off button. */
function drawTitle(ctx, world, input) {
  dimScreen(ctx, 0.62);
  const cx = CANVAS_WIDTH / 2;
  // Badge row: two shirts facing off.
  drawShirt(ctx, cx - 190, 128, world.teams[0].color, world.teams[0].short);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', cx, 168);
  drawShirt(ctx, cx + 190, 128, world.teams[1].color, world.teams[1].short);

  ctx.fillStyle = '#ffd94d';
  ctx.font = `bold 64px ${FONT}`;
  ctx.fillText('GARUDA CUP', cx, 252);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText('Garuda FC  vs  Komodo United  ·  5 v 5  ·  2:00 match', cx, 306);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `18px ${FONT}`;
  ctx.fillText('Pass, press, shoot — and mind your stamina. First to the final whistle wins.', cx, 342);

  // Controls card.
  const cardW = 620;
  const cardH = 132;
  const cardX = cx - cardW / 2;
  const cardY = 378;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, cardX, cardY, cardW, cardH, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, cardX, cardY, cardW, cardH, 12);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `17px ${FONT}`;
  ctx.textAlign = 'left';
  const lines = [
    'Move ......... WASD or arrow keys',
    'Shoot ........ SPACE  (aim with your movement, or click to shoot at the cursor)',
    'Pass / tackle ... SHIFT or X  (hold SHIFT to sprint — it drains stamina)',
    'Pause ........ P or Esc     ·     Mute ........ M',
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, cardX + 28, cardY + 30 + i * 26);
  });

  // Start button.
  const bw = 260;
  const bh = 58;
  const bx = cx - bw / 2;
  const by = 548;
  drawButton(ctx, bx, by, bw, bh, 'KICK OFF', isHover(input, bx, by, bw, bh));
  if (button(input, 'start', bx, by, bw, bh)) return 'start';
  if (keyPressed(input, KEY_START)) return 'start';
  return null;
}

function drawShirt(ctx, x, y, color, label) {
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, y);
}

/** The GOAL! banner: big letters, the scorer and the new score. */
function drawGoalBanner(ctx, world, input) {
  const team = world.teams[world.lastGoal.team];
  const progress = 1 - world.goalTimer / 2.8; // 0 at the whistle, 1 as it fades
  const pop = progress < 0.18 ? 0.6 + (progress / 0.18) * 0.4 : 1; // the letters pop in
  const cx = CANVAS_WIDTH / 2;
  const bannerY = 210;
  ctx.save();
  ctx.translate(cx, bannerY);
  ctx.scale(pop, pop);
  ctx.fillStyle = 'rgba(10,18,12,0.82)';
  roundRect(ctx, -300, -64, 600, 128, 18);
  ctx.fill();
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 4;
  roundRect(ctx, -300, -64, 600, 128, 18);
  ctx.stroke();
  ctx.fillStyle = team.color;
  ctx.font = `bold 72px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 0, -12);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText(`${world.lastGoal.scorer}  ·  ${team.name}`, 0, 38);
  ctx.restore();
  // The score under the banner, on a dark pill so it reads over the players.
  ctx.fillStyle = 'rgba(10,18,12,0.78)';
  roundRect(ctx, cx - 210, bannerY + 92, 420, 52, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`${world.teams[0].short} ${world.teams[0].score}  -  ${world.teams[1].score} ${world.teams[1].short}`, cx, bannerY + 118);
  void input;
  return null;
}

/** The full-time screen: the final score, the result, and a rematch button. */
function drawFullTime(ctx, world, input) {
  dimScreen(ctx, 0.66);
  drawScoreboard(ctx, world);
  const cx = CANVAS_WIDTH / 2;
  const result = matchResult(world);
  const resultColor = result === 'WIN' ? '#7be382' : result === 'LOSE' ? '#ff6b5e' : '#ffd94d';
  const resultText = result === 'WIN' ? 'GARUDA FC WIN!' : result === 'LOSE' ? 'KOMODO WIN' : "IT'S A DRAW";
  ctx.fillStyle = resultColor;
  ctx.font = `bold 58px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FULL TIME', cx, 168);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 34px ${FONT}`;
  ctx.fillText(resultText, cx, 228);
  ctx.font = `bold 46px ${FONT}`;
  ctx.fillText(`${world.teams[0].short}  ${world.teams[0].score}  -  ${world.teams[1].score}  ${world.teams[1].short}`, cx, 300);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `18px ${FONT}`;
  const bestScorer = bestScorerLine(world);
  ctx.fillText(`Match length ${formatClock(world.matchSeconds)}  ·  ${bestScorer}`, cx, 352);

  const bw = 280;
  const bh = 58;
  const bx = cx - bw / 2;
  const by = 420;
  drawButton(ctx, bx, by, bw, bh, 'PLAY AGAIN', isHover(input, bx, by, bw, bh));
  if (button(input, 'again', bx, by, bw, bh)) return 'again';
  if (keyPressed(input, KEY_START)) return 'again';
  return null;
}

function bestScorerLine(world) {
  const scorer = world.lastGoal ? `${world.lastGoal.scorer} scored last` : 'no goals this match';
  return scorer;
}

/** The pause panel: resume or restart the match. */
function drawPause(ctx, world, input) {
  dimScreen(ctx, 0.6);
  const cx = CANVAS_WIDTH / 2;
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 48px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED', cx, 210);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `18px ${FONT}`;
  ctx.fillText(`${world.teams[0].short} ${world.teams[0].score} - ${world.teams[1].score} ${world.teams[1].short}  ·  ${formatClock(world.clock)} left`, cx, 262);

  const bw = 240;
  const bh = 54;
  const bx1 = cx - bw - 16;
  const bx2 = cx + 16;
  const by = 320;
  drawButton(ctx, bx1, by, bw, bh, 'RESUME', isHover(input, bx1, by, bw, bh));
  drawButton(ctx, bx2, by, bw, bh, 'RESTART', isHover(input, bx2, by, bw, bh));
  if (button(input, 'resume', bx1, by, bw, bh)) return 'resume';
  if (button(input, 'restart', bx2, by, bw, bh)) return 'restart';
  return null;
}

/** Start a fresh match from the title or full-time screen. */
export function startMatch(world) {
  resetMatch(world);
  world.screen = SCREEN_PLAY;
}
