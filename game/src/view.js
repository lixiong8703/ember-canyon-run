// EMBER CANYON RUN — view.js
// One job: everything the pilot sees. Chase camera over a sunset river
// canyon, the aircraft built from layered shapes, target rings and hazards
// projected ahead, lit instruments (altitude, speed, heading, fuel, hull,
// throttle), mission banner, warnings, and the title / landing / crash /
// help / pause screens. It reads engine state; it never changes the flight.

import {
  PALETTE,
  VIEW,
  WARNINGS,
  formatFeet,
  formatHeading,
  formatScore,
} from "./data.js";
import { clamp, lerp } from "./engine.js";

const W = VIEW.width;
const H = VIEW.height;
const HORIZON = VIEW.horizonY;
const CX = VIEW.centerX;

export function project(engine, laneX, altNorm, dist) {
  const depth = Math.max(dist, 0.5);
  const scale = 92 / (depth + 10);
  const bend = Math.sin(engine.distanceFlown * 0.004 + depth * 0.006) * 46 * scale;
  const x = CX + (laneX - engine.planeX * 0.58) * 318 * scale + bend * 0.35;
  const y =
    HORIZON +
    (0.54 - altNorm + (engine.altNorm - 0.52) * 0.4) * 252 * scale;
  return { x, y, scale };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 14);
  ctx.fillStyle = PALETTE.hudPanel;
  ctx.fill();
  ctx.strokeStyle = PALETTE.hudPanelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function text(ctx, value, x, y, size, color, align, weight) {
  ctx.font = (weight || 700) + " " + size + "px 'Avenir Next','Segoe UI',system-ui,sans-serif";
  ctx.textAlign = align || "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

export class FlightView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.particles = [];
    this.cameraX = 0;
    this.cameraY = 0;
    this.frame = 0;
  }

  render(engine, ui) {
    const ctx = this.ctx;
    this.frame += 1;
    this.cameraX = lerp(this.cameraX, engine.planeX * 26, 0.06);
    this.cameraY = lerp(this.cameraY, (engine.altNorm - 0.52) * 30, 0.06);
    const shakeX = engine.shake > 0 ? (Math.random() - 0.5) * 16 * engine.shake : 0;
    const shakeY = engine.shake > 0 ? (Math.random() - 0.5) * 12 * engine.shake : 0;
    ctx.save();
    ctx.translate(shakeX - this.cameraX, shakeY + this.cameraY * 0.4);
    this.drawSky(engine);
    this.drawMesas(engine);
    this.drawCanyon(engine);
    if (engine.mission.goalKind === "landing" || engine.screen === "win") {
      this.drawRunway(engine);
    }
    this.drawEntities(engine);
    this.drawParticles(engine, ui.frozen);
    this.drawPlaneShadow(engine);
    this.drawPlane(engine);
    ctx.restore();
    this.drawVignette(engine);
    if (engine.screen === "play") {
      this.drawHud(engine, ui);
    }
    if (engine.screen === "title") this.drawTitle(engine, ui);
    if (engine.screen === "win") this.drawWin(engine);
    if (engine.screen === "lose") this.drawLose(engine);
    if (ui.help) this.drawHelp();
    if (ui.paused && engine.screen === "play") this.drawPaused();
    if (ui.muted) {
      text(ctx, "SOUND OFF (M)", W - 26, H - 26, 15, PALETTE.hudDim, "right", 700);
    }
  }

  drawSky(engine) {
    const ctx = this.ctx;
    const gradient = ctx.createLinearGradient(0, -40, 0, HORIZON + 90);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.42, PALETTE.skyMid);
    gradient.addColorStop(0.78, PALETTE.skyLow);
    gradient.addColorStop(1, PALETTE.skyGlow);
    ctx.fillStyle = gradient;
    ctx.fillRect(-60, -60, W + 120, HORIZON + 170);
    // Low sun dead ahead, slightly left: the flight is into the sunset.
    const sunX = CX - 285 - engine.planeX * 30;
    const sunY = HORIZON - 118;
    const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 250);
    halo.addColorStop(0, "rgba(255, 214, 140, 0.85)");
    halo.addColorStop(0.35, PALETTE.sunHalo);
    halo.addColorStop(1, "rgba(255, 150, 70, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sunX - 260, sunY - 260, 520, 520);
    ctx.beginPath();
    ctx.arc(sunX, sunY, 54, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.fill();
    // High thin clouds catching the light.
    ctx.fillStyle = "rgba(255, 190, 150, 0.28)";
    for (let i = 0; i < 7; i += 1) {
      const drift = (engine.timeSec * (2 + i) + i * 230) % (W + 420);
      const cloudX = drift - 210;
      const cloudY = 42 + i * 30;
      this.drawCloudPuff(cloudX, cloudY, 90 + i * 14, 13 + (i % 3) * 4);
    }
    // First stars up top.
    ctx.fillStyle = "rgba(255, 244, 214, 0.75)";
    for (let i = 0; i < 46; i += 1) {
      const starX = ((i * 173) % W) + 8;
      const starY = ((i * 61) % 130) + 10;
      const twinkle = 0.5 + 0.5 * Math.sin(engine.timeSec * 2 + i);
      ctx.globalAlpha = 0.25 + twinkle * 0.5;
      ctx.fillRect(starX, starY, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  drawCloudPuff(x, y, w, h) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w * 0.45, y + h * 0.35, w * 0.55, h * 0.75, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.5, y + h * 0.3, w * 0.6, h * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  mesaSilhouette(baseY, height, color, seed, parallax, engine) {
    const ctx = this.ctx;
    const offset = (engine.distanceFlown * parallax + seed * 300) % 360;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-80, baseY);
    for (let x = -80; x <= W + 120; x += 90) {
      const i = Math.round((x + offset) / 90);
      const peak = height * (0.55 + 0.45 * Math.abs(Math.sin(i * 1.7 + seed)));
      const flat = height * (0.5 + 0.4 * Math.abs(Math.cos(i * 2.3 + seed * 2)));
      ctx.lineTo(x + 26, baseY - peak);
      ctx.lineTo(x + 62, baseY - flat);
      ctx.lineTo(x + 90, baseY - flat * 0.92);
    }
    ctx.lineTo(W + 80, baseY);
    ctx.closePath();
    ctx.fill();
  }

  drawMesas(engine) {
    this.mesaSilhouette(HORIZON + 26, 148, PALETTE.mesaFar, 3, 0.05, engine);
    this.mesaSilhouette(HORIZON + 40, 108, PALETTE.mesaMid, 7, 0.11, engine);
    this.mesaSilhouette(HORIZON + 58, 72, PALETTE.mesaNear, 11, 0.2, engine);
  }

  // Canyon floor with perspective bands, a winding river catching the sun,
  // and strata-striped walls rushing past on both sides.
  drawCanyon(engine) {
    const ctx = this.ctx;
    const floorTop = HORIZON + 34;
    const floorGradient = ctx.createLinearGradient(0, floorTop, 0, H);
    floorGradient.addColorStop(0, PALETTE.floorLight);
    floorGradient.addColorStop(1, PALETTE.wallShadow);
    ctx.fillStyle = floorGradient;
    ctx.fillRect(-60, floorTop, W + 120, H - floorTop + 60);

    const bands = 15;
    for (let i = bands - 1; i >= 0; i -= 1) {
      const t0 = i / bands;
      const t1 = (i + 1) / bands;
      const scroll = (engine.distanceFlown * 0.055) % (1 / bands);
      const y0 = floorTop + Math.pow(t0 + scroll, 2.1) * (H - floorTop + 90);
      const y1 = floorTop + Math.pow(t1 + scroll, 2.1) * (H - floorTop + 90);
      if (i % 2 === 0) {
        ctx.fillStyle = "rgba(93, 45, 32, 0.34)";
        ctx.fillRect(-60, y0, W + 120, Math.max(1, y1 - y0));
      }
      // Scrub dots on the floor bands.
      ctx.fillStyle = PALETTE.scrub;
      for (let s = 0; s < 5; s += 1) {
        const scrubX = ((i * 211 + s * 337) % (W + 160)) - 80;
        const scrubSize = 1.5 + t0 * 7;
        ctx.globalAlpha = 0.25 + t0 * 0.55;
        ctx.beginPath();
        ctx.ellipse(scrubX, y0 + 3, scrubSize * 1.7, scrubSize * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    this.drawRiver(engine, floorTop);
    this.drawCanyonWall(engine, -1);
    this.drawCanyonWall(engine, 1);
  }

  drawRiver(engine, floorTop) {
    const ctx = this.ctx;
    const steps = 26;
    for (let pass = 0; pass < 2; pass += 1) {
      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;
        const y = floorTop + Math.pow(t, 2.05) * (H - floorTop + 70);
        const bend = Math.sin(engine.distanceFlown * 0.004 + t * 5.2) * 130 * t;
        const center = CX + bend - engine.planeX * 90 * t;
        const halfWidth = 5 + Math.pow(t, 1.8) * 92;
        if (i === 0) ctx.moveTo(center - halfWidth, y);
        else ctx.lineTo(center - halfWidth, y);
      }
      for (let i = steps; i >= 0; i -= 1) {
        const t = i / steps;
        const y = floorTop + Math.pow(t, 2.05) * (H - floorTop + 70);
        const bend = Math.sin(engine.distanceFlown * 0.004 + t * 5.2) * 130 * t;
        const center = CX + bend - engine.planeX * 90 * t;
        const halfWidth = 5 + Math.pow(t, 1.8) * 92;
        ctx.lineTo(center + halfWidth, y);
      }
      ctx.closePath();
      ctx.fillStyle = pass === 0 ? PALETTE.riverDeep : PALETTE.riverMid;
      if (pass === 1) {
        ctx.save();
        ctx.translate(0, 0);
        ctx.globalAlpha = 0.85;
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fill();
      }
    }
    // Sun glints on the water.
    ctx.fillStyle = PALETTE.riverLight;
    for (let i = 0; i < 22; i += 1) {
      const t = ((i * 0.618 + engine.distanceFlown * 0.02) % 1 + 1) % 1;
      const y = floorTop + Math.pow(t, 2.05) * (H - floorTop + 40);
      const bend = Math.sin(engine.distanceFlown * 0.004 + t * 5.2) * 130 * t;
      const center = CX + bend - engine.planeX * 90 * t;
      const jitter = Math.sin(i * 12.9) * (6 + t * 90);
      ctx.globalAlpha = 0.25 + t * 0.65;
      ctx.fillRect(center + jitter - 14 * t, y, 28 * t + 3, 2 + t * 3);
    }
    ctx.globalAlpha = 1;
  }

  drawCanyonWall(engine, side) {
    const ctx = this.ctx;
    const steps = 18;
    const rimPoints = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const y = HORIZON + 30 + Math.pow(t, 1.9) * (H - HORIZON + 60);
      const jag = Math.sin(i * 2.1 + side * 3 + engine.distanceFlown * 0.01) * 26 * t;
      const x =
        CX +
        side * (150 + Math.pow(t, 1.55) * 760) -
        engine.planeX * 120 * t +
        jag;
      rimPoints.push({ x, y, t });
    }
    // Wall face: from the rim line out to the screen edge.
    ctx.beginPath();
    ctx.moveTo(rimPoints[0].x, rimPoints[0].y);
    for (const point of rimPoints) ctx.lineTo(point.x, point.y);
    ctx.lineTo(side < 0 ? -80 : W + 80, H + 60);
    ctx.lineTo(side < 0 ? -80 : W + 80, HORIZON - 30);
    ctx.closePath();
    const wallGradient = ctx.createLinearGradient(
      side < 0 ? 0 : W,
      0,
      CX,
      0,
    );
    wallGradient.addColorStop(0, PALETTE.wallShadow);
    wallGradient.addColorStop(0.55, PALETTE.wallMid);
    wallGradient.addColorStop(1, PALETTE.wallLight);
    ctx.fillStyle = wallGradient;
    ctx.fill();
    // Strata stripes following the rim.
    const strataColors = ["rgba(255, 205, 150, 0.20)", "rgba(70, 32, 22, 0.28)"];
    for (let stripe = 0; stripe < 6; stripe += 1) {
      ctx.beginPath();
      for (let i = 0; i <= steps; i += 1) {
        const point = rimPoints[i];
        const inset = side * (14 + stripe * 34) * (0.25 + point.t);
        const y = point.y - stripe * 13 * point.t - 4;
        if (i === 0) ctx.moveTo(point.x + inset, y);
        else ctx.lineTo(point.x + inset, y);
      }
      ctx.strokeStyle = strataColors[stripe % 2];
      ctx.lineWidth = 3 + stripe * 2.2;
      ctx.stroke();
    }
    // Rim highlight.
    ctx.beginPath();
    rimPoints.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.strokeStyle = "rgba(255, 214, 150, 0.65)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  drawRunway(engine) {
    const ctx = this.ctx;
    const approach = engine.screen === "win" ? 26 : clamp(engine.approachLeft, 24, 620);
    const near = project(engine, 0, 0.02, Math.max(2, approach - 130));
    const far = project(engine, 0, 0.02, approach + 60);
    const nearHalf = 150 * near.scale * 0.42;
    const farHalf = 150 * far.scale * 0.42;
    ctx.beginPath();
    ctx.moveTo(far.x - farHalf, far.y);
    ctx.lineTo(far.x + farHalf, far.y);
    ctx.lineTo(near.x + nearHalf, near.y + 60);
    ctx.lineTo(near.x - nearHalf, near.y + 60);
    ctx.closePath();
    ctx.fillStyle = "#33302e";
    ctx.fill();
    ctx.strokeStyle = "#f4ead2";
    ctx.lineWidth = Math.max(1.5, 3 * far.scale);
    ctx.stroke();
    // Centreline dashes and threshold bars.
    ctx.fillStyle = "#ffe9b0";
    for (let i = 0; i < 7; i += 1) {
      const t = i / 7;
      const x = lerp(far.x, near.x, t);
      const y = lerp(far.y, near.y + 40, t);
      const w = lerp(3, 16, t);
      const h = lerp(2, 26, t);
      ctx.fillRect(x - w / 2, y, w, h);
    }
    for (let bar = -2; bar <= 2; bar += 1) {
      const x = far.x + bar * farHalf * 0.34;
      ctx.fillRect(x - farHalf * 0.09, far.y + 3, farHalf * 0.18, Math.max(2, 10 * far.scale));
    }
    // Edge lights.
    for (let i = 0; i <= 6; i += 1) {
      const t = i / 6;
      const y = lerp(far.y, near.y + 50, t);
      const half = lerp(farHalf, nearHalf, t);
      const cx = lerp(far.x, near.x, t);
      ctx.fillStyle = i % 2 ? "#ffd34d" : "#fff3b0";
      ctx.beginPath();
      ctx.arc(cx - half - 4, y, 2 + t * 4, 0, Math.PI * 2);
      ctx.arc(cx + half + 4, y, 2 + t * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (engine.screen === "play") {
      text(ctx, "RUNWAY 09", far.x, far.y - 26 * far.scale - 12, 17, PALETTE.hudText, "center", 800);
    }
  }

  drawEntities(engine) {
    const sorted = [...engine.entities].sort((a, b) => b.dist - a.dist);
    for (const entity of sorted) {
      if (entity.dist > 210 || entity.dist < -8) continue;
      const point = project(engine, entity.laneX, entity.altNorm, entity.dist);
      if (entity.kind === "ring") this.drawRing(entity, point, engine);
      else if (entity.kind === "spire") this.drawSpire(entity, point);
      else if (entity.kind === "storm") this.drawStorm(entity, point, engine);
      else if (entity.kind === "bird") this.drawBirds(entity, point, engine);
      else if (entity.kind === "star") this.drawStar(entity, point, engine);
      else if (entity.kind === "fuel") this.drawFuelCan(entity, point, engine);
    }
  }

  drawRing(entity, point, engine) {
    const ctx = this.ctx;
    const radius = 30 * point.scale;
    const pulse = 1 + Math.sin(engine.timeSec * 4 + entity.phase) * 0.045;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.scale(pulse, pulse * 0.94);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.22, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.ringGlow;
    ctx.lineWidth = radius * 0.34;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.ringGold;
    ctx.lineWidth = Math.max(2, radius * 0.17);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.86, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.ringHot;
    ctx.lineWidth = Math.max(1.2, radius * 0.055);
    ctx.stroke();
    // Corner chevrons point the way through.
    ctx.fillStyle = PALETTE.ringHot;
    for (const angle of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
      const cx = Math.cos(angle) * radius;
      const cy = Math.sin(angle) * radius;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, radius * 0.1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (entity.dist < 70 && entity.dist > 18) {
      text(
        ctx,
        Math.round(entity.dist * 9) + " m",
        point.x,
        point.y - radius - 16,
        15,
        PALETTE.ringHot,
        "center",
        800,
      );
    }
  }

  drawSpire(entity, point) {
    const ctx = this.ctx;
    const base = projectBaseY(point);
    const width = 34 * point.scale;
    const topY = point.y - 66 * point.scale;
    ctx.beginPath();
    ctx.moveTo(point.x - width, base);
    ctx.lineTo(point.x - width * 0.42, topY + 30 * point.scale);
    ctx.lineTo(point.x - width * 0.1, topY);
    ctx.lineTo(point.x + width * 0.3, topY + 22 * point.scale);
    ctx.lineTo(point.x + width * 0.62, topY + 58 * point.scale);
    ctx.lineTo(point.x + width, base);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(point.x - width, 0, point.x + width, 0);
    gradient.addColorStop(0, PALETTE.wallShadow);
    gradient.addColorStop(0.55, PALETTE.wallMid);
    gradient.addColorStop(1, PALETTE.wallLight);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 205, 150, 0.35)";
    ctx.lineWidth = Math.max(1, point.scale * 1.4);
    for (let i = 1; i <= 3; i += 1) {
      const y = topY + i * 34 * point.scale;
      ctx.beginPath();
      ctx.moveTo(point.x - width * (0.25 + i * 0.18), y);
      ctx.lineTo(point.x + width * (0.3 + i * 0.16), y - 6 * point.scale);
      ctx.stroke();
    }
  }

  drawStorm(entity, point, engine) {
    const ctx = this.ctx;
    const w = 86 * point.scale;
    const h = 40 * point.scale;
    ctx.fillStyle = PALETTE.stormDark;
    this.drawCloudPuff(point.x, point.y, w, h);
    ctx.fillStyle = PALETTE.stormMid;
    this.drawCloudPuff(point.x - w * 0.18, point.y - h * 0.42, w * 0.72, h * 0.8);
    ctx.fillStyle = "rgba(255, 190, 150, 0.30)";
    this.drawCloudPuff(point.x + w * 0.1, point.y - h * 0.72, w * 0.5, h * 0.42);
    // Rain shaft.
    ctx.strokeStyle = "rgba(160, 190, 230, 0.35)";
    ctx.lineWidth = Math.max(1, point.scale * 1.6);
    for (let i = -3; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(point.x + i * w * 0.2, point.y + h * 0.6);
      ctx.lineTo(point.x + i * w * 0.2 - 12 * point.scale, point.y + h * 2.5);
      ctx.stroke();
    }
    // Lightning flicker.
    if (Math.sin(engine.timeSec * 7 + entity.phase * 5) > 0.72) {
      ctx.strokeStyle = PALETTE.lightning;
      ctx.lineWidth = Math.max(1.6, point.scale * 2.6);
      ctx.beginPath();
      let lx = point.x + w * 0.12;
      let ly = point.y + h * 0.4;
      ctx.moveTo(lx, ly);
      for (let seg = 0; seg < 4; seg += 1) {
        lx += (seg % 2 ? -1 : 1) * 9 * point.scale;
        ly += 17 * point.scale;
        ctx.lineTo(lx, ly);
      }
      ctx.stroke();
    }
  }

  drawBirds(entity, point, engine) {
    const ctx = this.ctx;
    ctx.strokeStyle = PALETTE.bird;
    ctx.lineCap = "round";
    for (let i = 0; i < 5; i += 1) {
      const offsetX = (i - 2) * 26 * point.scale;
      const offsetY = Math.abs(i - 2) * 11 * point.scale;
      const flap = Math.sin(engine.timeSec * 9 + entity.phase + i * 0.9) * 8 * point.scale;
      const size = 13 * point.scale;
      ctx.lineWidth = Math.max(1.6, point.scale * 2.4);
      ctx.beginPath();
      ctx.moveTo(point.x + offsetX - size, point.y + offsetY - flap);
      ctx.quadraticCurveTo(
        point.x + offsetX - size * 0.3,
        point.y + offsetY + size * 0.32,
        point.x + offsetX,
        point.y + offsetY,
      );
      ctx.quadraticCurveTo(
        point.x + offsetX + size * 0.3,
        point.y + offsetY + size * 0.32,
        point.x + offsetX + size,
        point.y + offsetY - flap,
      );
      ctx.stroke();
    }
  }

  drawStar(entity, point, engine) {
    const ctx = this.ctx;
    const radius = 17 * point.scale * (1 + Math.sin(engine.timeSec * 5 + entity.phase) * 0.1);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(Math.sin(engine.timeSec * 2 + entity.phase) * 0.22);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.55, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 220, 90, 0.24)";
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 === 0 ? radius : radius * 0.46;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = PALETTE.star;
    ctx.fill();
    ctx.strokeStyle = "#c98a1d";
    ctx.lineWidth = Math.max(1.2, point.scale * 1.6);
    ctx.stroke();
    ctx.restore();
  }

  drawFuelCan(entity, point, engine) {
    const ctx = this.ctx;
    const w = 26 * point.scale;
    const h = 34 * point.scale;
    const bob = Math.sin(engine.timeSec * 3 + entity.phase) * 4 * point.scale;
    ctx.save();
    ctx.translate(point.x, point.y + bob);
    ctx.beginPath();
    ctx.arc(0, 0, w * 1.15, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 90, 60, 0.22)";
    ctx.fill();
    roundRect(ctx, -w / 2, -h / 2, w, h, 4 * point.scale);
    ctx.fillStyle = PALETTE.fuelCan;
    ctx.fill();
    ctx.strokeStyle = "#7c2413";
    ctx.lineWidth = Math.max(1.2, point.scale * 1.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w * 0.32, -h * 0.32);
    ctx.lineTo(w * 0.32, h * 0.32);
    ctx.moveTo(w * 0.32, -h * 0.32);
    ctx.lineTo(-w * 0.32, h * 0.32);
    ctx.strokeStyle = "rgba(255, 240, 220, 0.85)";
    ctx.stroke();
    roundRect(ctx, -w * 0.3, -h * 0.72, w * 0.6, h * 0.22, 3 * point.scale);
    ctx.fillStyle = "#8a2c18";
    ctx.fill();
    ctx.restore();
    if (point.scale > 0.7) {
      text(ctx, "FUEL", point.x, point.y + h * 0.85 + bob, 14, "#ffb59d", "center", 800);
    }
  }

  planeScreenPosition(engine) {
    return {
      x: CX + engine.planeX * 205,
      y: 512 - (engine.altNorm - 0.52) * 185,
    };
  }

  drawPlaneShadow(engine) {
    const ctx = this.ctx;
    const pos = this.planeScreenPosition(engine);
    const groundY = 668;
    const heightShare = clamp(engine.altNorm, 0, 1);
    const shadowW = lerp(210, 84, heightShare);
    ctx.beginPath();
    ctx.ellipse(
      pos.x + 26,
      groundY,
      shadowW,
      shadowW * 0.13,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = "rgba(40, 16, 10, " + (0.4 - heightShare * 0.2) + ")";
    ctx.fill();
  }

  // The aircraft, chase view: big layered wings, fuselage, tail, canopy,
  // spinning prop blur, navigation lights, exhaust. Bank and pitch from
  // the engine tilt the whole airframe.
  drawPlane(engine) {
    const ctx = this.ctx;
    const pos = this.planeScreenPosition(engine);
    const crashed = engine.screen === "lose";
    const bob = engine.screen === "play" ? Math.sin(engine.timeSec * 2.6) * 3 : 0;
    ctx.save();
    ctx.translate(pos.x, pos.y + bob);
    ctx.rotate(engine.bank * 0.52 + (crashed ? 0.34 : 0));
    ctx.scale(1, 1 - Math.abs(engine.pitch) * 0.07);
    if (engine.invulnerableSec > 0 && Math.floor(engine.timeSec * 14) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    // Tailplane behind the fuselage.
    ctx.fillStyle = PALETTE.planeShade;
    ctx.beginPath();
    ctx.moveTo(-16, 34);
    ctx.lineTo(-92, 58);
    ctx.lineTo(-104, 74);
    ctx.lineTo(-24, 62);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(16, 34);
    ctx.lineTo(92, 58);
    ctx.lineTo(104, 74);
    ctx.lineTo(24, 62);
    ctx.closePath();
    ctx.fill();
    // Vertical fin with ember stripe.
    ctx.beginPath();
    ctx.moveTo(-7, 18);
    ctx.quadraticCurveTo(0, -34, 15, -38);
    ctx.quadraticCurveTo(24, -6, 17, 34);
    ctx.lineTo(-9, 36);
    ctx.closePath();
    ctx.fillStyle = PALETTE.planeAccent;
    ctx.fill();
    ctx.fillStyle = PALETTE.planeBody;
    ctx.fillRect(-2, -30, 9, 44);

    // Main wings, swept slightly, ember tips.
    const wingGradient = ctx.createLinearGradient(-215, 0, 215, 0);
    wingGradient.addColorStop(0, PALETTE.planeShade);
    wingGradient.addColorStop(0.5, PALETTE.planeBody);
    wingGradient.addColorStop(1, PALETTE.planeShade);
    ctx.fillStyle = wingGradient;
    ctx.beginPath();
    ctx.moveTo(-34, -6);
    ctx.lineTo(-208, 26);
    ctx.quadraticCurveTo(-222, 30, -218, 44);
    ctx.lineTo(-206, 56);
    ctx.lineTo(-38, 34);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(34, -6);
    ctx.lineTo(208, 26);
    ctx.quadraticCurveTo(222, 30, 218, 44);
    ctx.lineTo(206, 56);
    ctx.lineTo(38, 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeAccent;
    ctx.beginPath();
    ctx.moveTo(-208, 26);
    ctx.lineTo(-168, 18);
    ctx.lineTo(-164, 48);
    ctx.lineTo(-206, 56);
    ctx.lineTo(-218, 44);
    ctx.quadraticCurveTo(-222, 30, -208, 26);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(208, 26);
    ctx.lineTo(168, 18);
    ctx.lineTo(164, 48);
    ctx.lineTo(206, 56);
    ctx.lineTo(218, 44);
    ctx.quadraticCurveTo(222, 30, 208, 26);
    ctx.closePath();
    ctx.fill();
    // Aileron hinge lines.
    ctx.strokeStyle = "rgba(34, 48, 60, 0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-196, 40);
    ctx.lineTo(-70, 22);
    ctx.moveTo(196, 40);
    ctx.lineTo(70, 22);
    ctx.stroke();

    // Fuselage.
    const bodyGradient = ctx.createLinearGradient(-46, 0, 46, 0);
    bodyGradient.addColorStop(0, PALETTE.planeShade);
    bodyGradient.addColorStop(0.42, PALETTE.planeBody);
    bodyGradient.addColorStop(0.72, "#ffffff");
    bodyGradient.addColorStop(1, PALETTE.planeShade);
    ctx.fillStyle = bodyGradient;
    ctx.beginPath();
    ctx.moveTo(0, -96);
    ctx.quadraticCurveTo(38, -88, 44, -34);
    ctx.quadraticCurveTo(46, 26, 30, 62);
    ctx.quadraticCurveTo(14, 78, 0, 78);
    ctx.quadraticCurveTo(-14, 78, -30, 62);
    ctx.quadraticCurveTo(-46, 26, -44, -34);
    ctx.quadraticCurveTo(-38, -88, 0, -96);
    ctx.closePath();
    ctx.fill();
    // Ember cheatline.
    ctx.fillStyle = PALETTE.planeAccent;
    ctx.beginPath();
    ctx.moveTo(-43, 6);
    ctx.quadraticCurveTo(0, 20, 43, 6);
    ctx.lineTo(41, 22);
    ctx.quadraticCurveTo(0, 36, -41, 22);
    ctx.closePath();
    ctx.fill();
    // Canopy glass with sunset reflection.
    const glassGradient = ctx.createLinearGradient(-24, -80, 24, -18);
    glassGradient.addColorStop(0, "#d8f4ff");
    glassGradient.addColorStop(0.45, PALETTE.planeGlass);
    glassGradient.addColorStop(1, "#3d7d99");
    ctx.fillStyle = glassGradient;
    ctx.beginPath();
    ctx.moveTo(0, -84);
    ctx.quadraticCurveTo(25, -76, 27, -44);
    ctx.quadraticCurveTo(24, -16, 0, -12);
    ctx.quadraticCurveTo(-24, -16, -27, -44);
    ctx.quadraticCurveTo(-25, -76, 0, -84);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.planeDark;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = "rgba(255, 190, 110, 0.55)";
    ctx.beginPath();
    ctx.ellipse(-9, -58, 8, 20, 0.35, 0, Math.PI * 2);
    ctx.fill();
    // Engine cowling and spinner.
    ctx.fillStyle = PALETTE.planeAccentDark;
    ctx.beginPath();
    ctx.ellipse(0, -94, 27, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeDark;
    ctx.beginPath();
    ctx.ellipse(0, -100, 11, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Propeller blur disc and blades.
    const propSpin = engine.timeSec * 46;
    ctx.beginPath();
    ctx.ellipse(0, -102, 86, 30, 0, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.propBlur;
    ctx.fill();
    ctx.strokeStyle = "rgba(240, 244, 248, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.save();
    ctx.translate(0, -102);
    ctx.scale(1, 0.35);
    ctx.rotate(propSpin);
    ctx.fillStyle = "rgba(34, 48, 60, 0.55)";
    for (const angle of [0, Math.PI]) {
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(46, 0, 44, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // Navigation lights: red left, green right, white tail strobe.
    const strobe = Math.sin(engine.timeSec * 6) > 0.86;
    this.navLight(-214, 42, "#ff4d4d");
    this.navLight(214, 42, "#4dff7a");
    if (strobe) this.navLight(0, 76, "#ffffff");
    ctx.restore();
  }

  navLight(x, y, color) {
    const ctx = this.ctx;
    const glow = ctx.createRadialGradient(x, y, 1, x, y, 20);
    glow.addColorStop(0, color);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  spawnParticle(x, y, vx, vy, life, size, color) {
    this.particles.push({ x, y, vx, vy, life, maxLife: life, size, color });
    if (this.particles.length > 260) this.particles.splice(0, 40);
  }

  burstAt(entity, engine, color, count) {
    const point = project(engine, entity.laneX, entity.altNorm, Math.max(entity.dist, 4));
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const speed = 60 + (i % 5) * 34;
      this.spawnParticle(
        point.x,
        point.y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed - 30,
        0.75,
        4.5,
        color,
      );
    }
  }

  drawParticles(engine, frozen) {
    const ctx = this.ctx;
    if (!frozen && engine.screen === "play") {
      const pos = this.planeScreenPosition(engine);
      this.spawnParticle(
        pos.x + (Math.random() - 0.5) * 14,
        pos.y + 72,
        (Math.random() - 0.5) * 26 - engine.bank * 60,
        120 + Math.random() * 60,
        0.65,
        5 + Math.random() * 6,
        "rgba(255, 230, 200, 0.5)",
      );
      if (engine.hull < 42 && Math.random() < 0.6) {
        this.spawnParticle(
          pos.x + 18,
          pos.y - 20,
          30,
          -46,
          0.9,
          9,
          "rgba(60, 44, 52, 0.55)",
        );
      }
    }
    const dt = frozen ? 0 : 1 / 60;
    this.particles = this.particles.filter((particle) => {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 130 * dt;
      return particle.life > 0;
    });
    for (const particle of this.particles) {
      ctx.globalAlpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawVignette(engine) {
    const ctx = this.ctx;
    const gradient = ctx.createRadialGradient(CX, H / 2, H * 0.42, CX, H / 2, H * 0.95);
    gradient.addColorStop(0, "rgba(10, 4, 14, 0)");
    gradient.addColorStop(1, "rgba(10, 4, 14, 0.42)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);
    if (engine.screen === "play" && engine.hull < 34) {
      const pulse = 0.16 + 0.1 * Math.sin(engine.timeSec * 5);
      const danger = ctx.createRadialGradient(CX, H / 2, H * 0.34, CX, H / 2, H * 0.9);
      danger.addColorStop(0, "rgba(255, 60, 30, 0)");
      danger.addColorStop(1, "rgba(255, 60, 30, " + pulse + ")");
      ctx.fillStyle = danger;
      ctx.fillRect(0, 0, W, H);
    }
  }

  gauge(ctx, cx, cy, radius, share, label, valueText, dangerShare) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.gaugeFace;
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudPanelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (let i = 0; i <= 10; i += 1) {
      const angle = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
      const inner = radius * 0.78;
      const outer = radius * 0.92;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
      ctx.strokeStyle =
        dangerShare !== null && i / 10 <= dangerShare ? PALETTE.hudBad : PALETTE.gaugeTick;
      ctx.lineWidth = i % 5 === 0 ? 3 : 1.6;
      ctx.stroke();
    }
    const needleAngle = Math.PI * 0.75 + clamp(share, 0, 1) * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(needleAngle) * radius * 0.74,
      cy + Math.sin(needleAngle) * radius * 0.74,
    );
    ctx.strokeStyle = PALETTE.gaugeNeedle;
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.hudText;
    ctx.fill();
    text(ctx, label, cx, cy + radius * 0.52, 12, PALETTE.hudDim, "center", 800);
    text(ctx, valueText, cx, cy + radius + 13, 14, PALETTE.hudText, "center", 800);
  }

  drawHud(engine, ui) {
    const ctx = this.ctx;
    // Top instrument strip: altitude, speed, heading huge and lit.
    panel(ctx, 22, 18, 560, 92);
    const instruments = [
      { label: "ALTITUDE", value: formatFeet(engine.altFt), unit: "FT" },
      { label: "AIRSPEED", value: String(Math.round(engine.speedKt)), unit: "KT" },
      { label: "HEADING", value: formatHeading(engine.headingDeg) + "°", unit: "HDG" },
    ];
    instruments.forEach((instrument, index) => {
      const x = 48 + index * 188;
      text(ctx, instrument.label, x, 42, 14, PALETTE.hudDim, "left", 800);
      text(ctx, instrument.value, x, 80, 44, PALETTE.hudText, "left", 900);
      text(
        ctx,
        instrument.unit,
        x + ctx.measureText(instrument.value).width + 8,
        88,
        16,
        PALETTE.hudDim,
        "left",
        800,
      );
      if (index > 0) {
        ctx.fillStyle = "rgba(255, 190, 110, 0.3)";
        ctx.fillRect(x - 18, 34, 1.6, 60);
      }
    });
    // Artificial-horizon mini gauge at the right end of the strip.
    this.drawAttitude(engine, 640, 64, 36);

    // Score panel, top right.
    panel(ctx, W - 318, 18, 296, 92);
    text(ctx, "SCORE", W - 292, 42, 14, PALETTE.hudDim, "left", 800);
    text(ctx, formatScore(engine.score), W - 292, 80, 42, PALETTE.hudText, "left", 900);
    text(
      ctx,
      "COMBO x" + engine.combo,
      W - 48,
      48,
      19,
      engine.combo > 1 ? PALETTE.ringGold : PALETTE.hudDim,
      "right",
      900,
    );
    text(ctx, "BEST x" + engine.bestCombo, W - 48, 80, 14, PALETTE.hudDim, "right", 700);

    // Bottom-left lit gauges: fuel, hull, throttle.
    panel(ctx, 22, H - 168, 330, 146);
    this.gauge(ctx, 82, H - 104, 44, engine.fuel / 100, "FUEL", Math.round(engine.fuel) + "%", 0.22);
    this.gauge(ctx, 188, H - 104, 44, engine.hull / 100, "HULL", Math.round(engine.hull) + "%", 0.3);
    this.gauge(ctx, 292, H - 104, 36, engine.throttle, "THR", Math.round(engine.throttle * 100) + "%", null);

    // Bottom-right mission panel.
    panel(ctx, W - 372, H - 168, 350, 146);
    const mission = engine.mission;
    text(ctx, mission.name, W - 346, H - 140, 19, PALETTE.ringGold, "left", 900);
    if (mission.goalKind === "rings") {
      text(
        ctx,
        "RINGS  " + engine.legRings + " / " + mission.goalCount,
        W - 346,
        H - 104,
        34,
        PALETTE.hudText,
        "left",
        900,
      );
      for (let i = 0; i < mission.goalCount; i += 1) {
        ctx.beginPath();
        ctx.arc(W - 330 + i * 30, H - 62, 10, 0, Math.PI * 2);
        ctx.strokeStyle = i < engine.legRings ? PALETTE.ringGold : "rgba(255, 233, 201, 0.35)";
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    } else {
      const metres = Math.max(0, Math.round(engine.approachLeft * 9));
      text(ctx, "RUNWAY  " + metres + " m", W - 346, H - 104, 34, PALETTE.hudText, "left", 900);
      const checks = [
        { label: "CENTRED", ok: Math.abs(engine.planeX) <= mission.landingMaxOffset },
        { label: "LOW", ok: engine.altNorm <= mission.landingMaxAltNorm },
        {
          label: "75-132 KT",
          ok: engine.speedKt >= mission.landingMinKt && engine.speedKt <= mission.landingMaxKt,
        },
      ];
      checks.forEach((check, index) => {
        const x = W - 346 + index * 112;
        roundRect(ctx, x, H - 80, 102, 34, 9);
        ctx.fillStyle = check.ok ? "rgba(90, 190, 90, 0.34)" : "rgba(255, 106, 77, 0.26)";
        ctx.fill();
        text(ctx, (check.ok ? "✓ " : "✗ ") + check.label, x + 51, H - 63, 14, PALETTE.hudText, "center", 800);
      });
    }
    text(ctx, "H help · P pause · M mute", W - 346, H - 34, 13.5, PALETTE.hudDim, "left", 600);

    this.drawWarnings(engine);
    this.drawPopups(engine);
    if (engine.banner && engine.timeSec < engine.banner.untilSec && engine.screen === "play") {
      this.drawBanner(engine.banner);
    }
    void ui;
  }

  drawAttitude(engine, cx, cy, radius) {
    const ctx = this.ctx;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-engine.bank * 0.6);
    ctx.translate(0, engine.pitch * 16);
    ctx.fillStyle = "#7a4a6e";
    ctx.fillRect(-radius, -radius, radius * 2, radius);
    ctx.fillStyle = "#a85a33";
    ctx.fillRect(-radius, 0, radius * 2, radius);
    ctx.fillStyle = "#ffe9b0";
    ctx.fillRect(-radius, -1.4, radius * 2, 2.8);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = PALETTE.hudPanelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = PALETTE.hudText;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy);
    ctx.lineTo(cx - 6, cy);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx + 6, cy);
    ctx.lineTo(cx + 20, cy);
    ctx.stroke();
  }

  drawWarnings(engine) {
    if (engine.screen !== "play") return;
    const ctx = this.ctx;
    let warning = "";
    if (engine.stalled) warning = WARNINGS.stall;
    else if (engine.overspeed) warning = WARNINGS.overspeed;
    else if (engine.fuel < 22) warning = WARNINGS.lowFuel;
    else if (engine.hull < 30) warning = WARNINGS.lowHull;
    else if (engine.wallWarning) warning = WARNINGS.wall;
    else if (
      engine.mission.goalKind === "landing" &&
      engine.approachLeft < 300
    ) {
      warning = WARNINGS.approach;
    }
    if (!warning) return;
    const blink = Math.sin(engine.timeSec * 7) > -0.35;
    if (!blink) return;
    ctx.font = "900 25px 'Avenir Next','Segoe UI',system-ui,sans-serif";
    const width = ctx.measureText(warning).width + 44;
    panel(ctx, CX - width / 2, 126, width, 46);
    text(ctx, warning, CX, 150, 25, PALETTE.hudWarn, "center", 900);
  }

  drawPopups(engine) {
    const ctx = this.ctx;
    for (const popup of engine.popups) {
      const age = engine.timeSec - popup.bornSec;
      const point = project(engine, popup.laneX, popup.altNorm, 26);
      ctx.globalAlpha = clamp(1 - age / 1.5, 0, 1);
      text(
        ctx,
        popup.text,
        point.x,
        point.y - 40 - age * 44,
        23,
        popup.tone === "bad" ? PALETTE.hudBad : PALETTE.ringHot,
        "center",
        900,
      );
    }
    ctx.globalAlpha = 1;
  }

  drawBanner(banner) {
    const ctx = this.ctx;
    panel(ctx, CX - 340, 196, 680, 104);
    text(ctx, banner.title, CX, 232, 38, PALETTE.ringGold, "center", 900);
    text(ctx, banner.sub, CX, 272, 19, PALETTE.hudText, "center", 600);
  }

  bigTitle(ctx, lines, y, size) {
    lines.forEach((line, index) => {
      ctx.font = "900 " + size + "px 'Avenir Next','Segoe UI',system-ui,sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(30, 10, 8, 0.55)";
      ctx.fillText(line, CX + 4, y + index * (size * 1.04) + 5);
      const gradient = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2);
      gradient.addColorStop(0, "#fff3da");
      gradient.addColorStop(0.55, "#ffb35c");
      gradient.addColorStop(1, "#e8532f");
      ctx.fillStyle = gradient;
      ctx.fillText(line, CX, y + index * (size * 1.04));
    });
  }

  drawTitle(engine, ui) {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(18, 7, 20, 0.30)";
    ctx.fillRect(0, 0, W, H);
    this.bigTitle(ctx, ["EMBER CANYON", "RUN"], 118, 96);
    text(
      ctx,
      "Thread the rings. Dodge the spires. Mind the fuel. Land at dusk.",
      CX,
      302,
      25,
      PALETTE.hudText,
      "center",
      700,
    );
    panel(ctx, CX - 430, 336, 860, 150);
    const rows = [
      ["LEG 1 — RING RUN", "Thread 8 target rings down the river canyon"],
      ["LEG 2 — STORM SLALOM", "10 rings through storm cells; star cargo repairs hull"],
      ["LEG 3 — FINAL APPROACH", "Land on Runway 09: centred, low, 75 to 132 knots"],
    ];
    rows.forEach((row, index) => {
      const y = 372 + index * 40;
      text(ctx, row[0], CX - 398, y, 20, PALETTE.ringGold, "left", 900);
      text(ctx, row[1], CX - 92, y, 19, PALETTE.hudText, "left", 600);
    });
    const pulse = 0.72 + 0.28 * Math.sin(engine.timeSec * 4.4);
    ctx.globalAlpha = pulse;
    text(ctx, "PRESS ENTER OR CLICK TO FLY", CX, 538, 34, "#ffffff", "center", 900);
    ctx.globalAlpha = 1;
    text(
      ctx,
      "Arrows / WASD / mouse steer · Q E throttle · Space boost · H help · M mute",
      CX,
      584,
      19,
      PALETTE.hudDim,
      "center",
      600,
    );
    if (ui.bestScore > 0) {
      text(ctx, "BEST SCORE  " + formatScore(ui.bestScore), CX, 624, 19, PALETTE.ringGold, "center", 800);
    }
  }

  statRow(label, value, y) {
    const ctx = this.ctx;
    text(ctx, label, CX - 250, y, 21, PALETTE.hudDim, "left", 700);
    text(ctx, value, CX + 250, y, 24, PALETTE.hudText, "right", 900);
  }

  drawWin(engine) {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(18, 7, 20, 0.34)";
    ctx.fillRect(0, 0, W, H);
    this.bigTitle(ctx, ["TOUCHDOWN"], 104, 84);
    const landing = engine.landing || { grade: "A", label: "SMOOTH", quality: 88, touchdownKt: 96 };
    text(
      ctx,
      "Landing grade " + landing.grade + " — " + landing.label +
        " · " + landing.touchdownKt + " knots at touchdown",
      CX,
      172,
      26,
      PALETTE.ringGold,
      "center",
      800,
    );
    panel(ctx, CX - 310, 206, 620, 318);
    this.statRow("FINAL SCORE", formatScore(engine.score), 250);
    this.statRow("RINGS THREADED", String(engine.ringsThreaded), 298);
    this.statRow("STAR CARGO", String(engine.starsGrabbed), 346);
    this.statRow("NEAR MISSES", String(engine.nearMisses), 394);
    this.statRow("BEST COMBO", "x" + engine.bestCombo, 442);
    this.statRow("HULL REMAINING", Math.round(engine.hull) + "%", 490);
    text(ctx, "PRESS R OR ENTER TO FLY AGAIN", CX, 576, 30, "#ffffff", "center", 900);
    text(ctx, "The canyon at dusk, the river below, home before dark.", CX, 622, 19, PALETTE.hudDim, "center", 600);
  }

  drawLose(engine) {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(24, 5, 8, 0.44)";
    ctx.fillRect(0, 0, W, H);
    this.bigTitle(ctx, ["DOWN IN THE", "CANYON"], 112, 82);
    text(ctx, engine.endReason, CX, 232, 27, PALETTE.hudBad, "center", 900);
    panel(ctx, CX - 310, 268, 620, 252);
    this.statRow("SCORE", formatScore(engine.score), 314);
    this.statRow("REACHED", engine.mission.name, 362);
    this.statRow("RINGS THREADED", String(engine.ringsThreaded), 410);
    this.statRow("NEAR MISSES", String(engine.nearMisses), 458);
    text(ctx, "PRESS R OR ENTER TO FLY AGAIN", CX, 576, 30, "#ffffff", "center", 900);
    text(
      ctx,
      "Slower is steadier: ease the throttle before the spires, not after.",
      CX,
      622,
      19,
      PALETTE.hudDim,
      "center",
      600,
    );
  }

  drawHelp() {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(12, 5, 16, 0.72)";
    ctx.fillRect(0, 0, W, H);
    panel(ctx, CX - 440, 92, 880, 536);
    text(ctx, "HOW TO FLY", CX, 140, 40, PALETTE.ringGold, "center", 900);
    const lines = [
      ["Steer", "Arrow keys, WASD, or move the mouse"],
      ["Throttle", "Q / E, or Ctrl / Shift — watch airspeed"],
      ["Boost", "Hold Space or mouse button (burns fuel fast)"],
      ["Stall", "Under 72 knots the nose drops: dive and add power"],
      ["Overspeed", "Over 186 knots the airframe shakes and drinks fuel"],
      ["Banking", "Hard turns bleed altitude — plan the line early"],
      ["Rings", "Thread the gold rings to clear each leg; combos multiply"],
      ["Fuel cans", "Red cans add 30% fuel; star cargo repairs 9% hull"],
      ["Hazards", "Rock spires, storm cells and bird flocks damage hull"],
      ["Landing", "Runway 09: centred, low, 75 to 132 knots at the threshold"],
      ["Keys", "P pause · H help · M mute · R restart · Enter start"],
    ];
    lines.forEach((line, index) => {
      const y = 196 + index * 38;
      text(ctx, line[0], CX - 398, y, 20, PALETTE.ringGold, "left", 900);
      text(ctx, line[1], CX - 196, y, 20, PALETTE.hudText, "left", 600);
    });
    text(ctx, "PRESS H OR ESC TO CLOSE", CX, 592, 19, PALETTE.hudDim, "center", 800);
  }

  drawPaused() {
    const ctx = this.ctx;
    ctx.fillStyle = "rgba(12, 5, 16, 0.55)";
    ctx.fillRect(0, 0, W, H);
    this.bigTitle(ctx, ["PAUSED"], 300, 72);
    text(ctx, "Press P or Esc to keep flying", CX, 372, 24, PALETTE.hudText, "center", 700);
  }
}

function projectBaseY(point) {
  return Math.min(H + 40, point.y + 190 * point.scale);
}
