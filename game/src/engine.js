// EMBER CANYON RUN — engine.js
// One job: the flight itself. Plane state, throttle/stall/overspeed
// discipline, canyon position, spawning rings/hazards/pickups ahead,
// collisions, fuel and hull, the three mission legs, landing judgement,
// win and crash. It draws nothing and plays no sound: it queues events
// that main.js turns into sound and view.js turns into popups.

import { DAMAGE, FLIGHT, MISSIONS, SCORE, landingGradeFor, missionForLeg } from "./data.js";

export function makeSeededRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}

export function lerp(from, to, amount) {
  return from + (to - from) * amount;
}

let nextEntityId = 1;

function makeEntity(kind, laneX, altNorm, dist) {
  nextEntityId += 1;
  return {
    id: nextEntityId,
    kind,
    laneX,
    altNorm,
    dist,
    phase: (nextEntityId * 1.618) % (Math.PI * 2),
    counted: false,
    nearMissChecked: false,
  };
}

export class FlightEngine {
  constructor(seed) {
    this.random = makeSeededRandom(seed || 20261219);
    this.resetRun();
    this.screen = "title";
  }

  resetRun() {
    this.legIndex = 0;
    this.score = 0;
    this.bestCombo = 1;
    this.combo = 1;
    this.ringsThreaded = 0;
    this.starsGrabbed = 0;
    this.nearMisses = 0;
    this.goArounds = 0;
    this.timeSec = 0;
    this.distanceFlown = 0;
    this.events = [];
    this.popups = [];
    this.banner = null;
    this.endReason = "";
    this.landing = null;
    this.resetPlane();
    this.resetLeg(true);
  }

  resetPlane() {
    this.planeX = 0;
    this.altNorm = 0.52;
    this.altFt = FLIGHT.startAltFt;
    this.speedKt = FLIGHT.startSpeedKt;
    this.throttle = FLIGHT.startThrottle;
    this.headingDeg = FLIGHT.startHeadingDeg;
    this.bank = 0;
    this.pitch = 0;
    this.fuel = FLIGHT.fuelMax;
    this.hull = FLIGHT.hullMax;
    this.invulnerableSec = 0;
    this.shake = 0;
    this.stalled = false;
    this.overspeed = false;
    this.wallWarning = false;
  }

  resetLeg(firstLeg) {
    const mission = missionForLeg(this.legIndex);
    this.entities = [];
    this.legRings = 0;
    this.legDistance = 0;
    this.spawnTimers = {
      ring: 26,
      hazard: 64,
      fuel: 120,
      star: 84,
    };
    if (mission.goalKind === "landing") {
      this.approachLeft = mission.approachDistance;
    } else {
      this.approachLeft = 0;
    }
    if (!firstLeg) {
      this.banner = {
        title: mission.name,
        sub: mission.brief,
        untilSec: this.timeSec + 3.4,
      };
    }
    this.seedOpeningEntities();
  }

  // A hand-placed opening so the first seconds (and the cover screenshot)
  // already show a ring ahead, a spire, a storm cell and a bird flock.
  seedOpeningEntities() {
    const opening = [
      makeEntity("ring", 0.12, 0.55, 58),
      makeEntity("ring", -0.34, 0.68, 104),
      makeEntity("ring", 0.42, 0.4, 152),
      makeEntity("spire", -0.72, 0.3, 82),
      makeEntity("spire", 0.78, 0.34, 126),
      makeEntity("storm", -0.58, 0.78, 138),
      makeEntity("bird", 0.3, 0.82, 96),
      makeEntity("star", -0.1, 0.62, 76),
      makeEntity("fuel", 0.55, 0.3, 168),
    ];
    this.entities.push(...opening);
  }

  startRun() {
    this.resetRun();
    this.screen = "play";
    const mission = missionForLeg(0);
    this.banner = {
      title: mission.name,
      sub: mission.brief,
      untilSec: this.timeSec + 3.4,
    };
  }

  get mission() {
    return missionForLeg(this.legIndex);
  }

  get flying() {
    return this.screen === "play";
  }

  queueEvent(kind, detail) {
    this.events.push({ kind, detail });
  }

  drainEvents() {
    const drained = this.events;
    this.events = [];
    return drained;
  }

  addPopup(text, laneX, altNorm, tone) {
    this.popups.push({
      text,
      laneX,
      altNorm,
      tone: tone || "good",
      bornSec: this.timeSec,
    });
    if (this.popups.length > 7) this.popups.shift();
  }

  addScore(points, label, laneX, altNorm) {
    this.score += points;
    this.addPopup("+" + points + " " + label, laneX, altNorm, "good");
  }

  // input: { turn: -1..1, climb: -1..1, throttleDelta, boost }
  update(dt, input) {
    if (this.screen !== "play") return;
    const step = Math.min(dt, 0.05);
    this.timeSec += step;
    this.updateThrottle(step, input);
    this.updateSpeedAndAltitude(step, input);
    this.updatePosition(step, input);
    this.updateFuel(step);
    this.updateSpawning(step);
    this.updateEntities(step);
    this.updateApproach(step);
    this.popups = this.popups.filter((popup) => this.timeSec - popup.bornSec < 1.5);
    if (this.invulnerableSec > 0) this.invulnerableSec -= step;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - step * 2.4);
  }

  updateThrottle(step, input) {
    this.throttle = clamp(
      this.throttle + input.throttleDelta * FLIGHT.throttleRate * step,
      0,
      1,
    );
    this.effectiveThrottle = clamp(
      this.throttle + (input.boost ? FLIGHT.boostThrottle : 0),
      0,
      1.18,
    );
  }

  updateSpeedAndAltitude(step, input) {
    const targetSpeed =
      FLIGHT.minSpeedKt +
      this.effectiveThrottle * (FLIGHT.maxSpeedKt - FLIGHT.minSpeedKt);
    // Climbing trades speed, diving gains it: throttle discipline matters.
    const pitchTrade = -input.climb * 26;
    this.speedKt += (targetSpeed + pitchTrade - this.speedKt) * Math.min(1, step * 0.85);
    this.speedKt = clamp(this.speedKt, 38, FLIGHT.maxSpeedKt + 12);

    this.stalled = this.speedKt < FLIGHT.stallSpeedKt;
    this.overspeed = this.speedKt > FLIGHT.overspeedKt;

    const authority = clamp((this.speedKt - 44) / 70, 0.32, 1.12);
    let climbNorm = input.climb * FLIGHT.climbRate * authority;
    climbNorm -= Math.abs(this.bank) * FLIGHT.bankBleed;
    if (this.stalled) climbNorm -= FLIGHT.stallSink;
    this.altNorm = clamp(this.altNorm + climbNorm * step * 0.42, 0.04, 0.97);
    this.altFt =
      FLIGHT.floorAltFt +
      this.altNorm * (FLIGHT.ceilingAltFt - FLIGHT.floorAltFt);
    this.pitch = lerp(this.pitch, input.climb * 0.5 + (this.stalled ? -0.55 : 0), step * 5);
    if (this.overspeed) this.shake = Math.max(this.shake, 0.22);
    if (this.stalled) this.shake = Math.max(this.shake, 0.3);
  }

  updatePosition(step, input) {
    const authority = clamp((this.speedKt - 40) / 78, 0.3, 1.1);
    const wind = this.mission.wind * Math.sin(this.timeSec * 0.45);
    this.bank = lerp(this.bank, input.turn, Math.min(1, step * 6.5));
    this.planeX += (input.turn * FLIGHT.turnRate * authority + wind) * step * 0.62;
    this.headingDeg += this.bank * step * 17;
    this.wallWarning = Math.abs(this.planeX) > 0.92;
    if (Math.abs(this.planeX) > 1.12) {
      this.planeX = clamp(this.planeX, -1.12, 1.12);
      this.takeDamage(DAMAGE.wall, "CANYON WALL");
      this.planeX *= 0.82;
    }
    const forward = this.speedKt * step * 0.16;
    this.distanceFlown += forward;
    this.legDistance += forward;
    this.forwardStep = forward;
  }

  updateFuel(step) {
    const burn =
      FLIGHT.fuelBurnBase + this.effectiveThrottle * FLIGHT.fuelBurnThrottle;
    this.fuel -= burn * step * 0.62;
    if (this.fuel <= 0) {
      this.fuel = 0;
      this.crash("OUT OF FUEL — THE CANYON KEEPS THE PLANE");
    }
  }

  randomBetween(range) {
    return range[0] + this.random() * (range[1] - range[0]);
  }

  updateSpawning(step) {
    const mission = this.mission;
    const travel = this.forwardStep || 0;
    for (const key of Object.keys(this.spawnTimers)) {
      this.spawnTimers[key] -= travel;
    }
    if (this.spawnTimers.ring <= 0 && mission.goalKind === "rings") {
      this.spawnTimers.ring = this.randomBetween(mission.ringEvery);
      this.entities.push(
        makeEntity(
          "ring",
          (this.random() * 2 - 1) * 0.72,
          0.28 + this.random() * 0.55,
          190,
        ),
      );
    }
    if (this.spawnTimers.hazard <= 0) {
      this.spawnTimers.hazard = this.randomBetween(mission.hazardEvery);
      const roll = this.random();
      let kind = "spire";
      if (roll < mission.stormShare) kind = "storm";
      else if (roll < mission.stormShare + mission.birdShare) kind = "bird";
      const altNorm =
        kind === "spire" ? 0.26 + this.random() * 0.2 : 0.45 + this.random() * 0.45;
      const laneX =
        kind === "spire"
          ? (this.random() < 0.5 ? -1 : 1) * (0.45 + this.random() * 0.5)
          : (this.random() * 2 - 1) * 0.85;
      this.entities.push(makeEntity(kind, laneX, altNorm, 195));
    }
    if (this.spawnTimers.fuel <= 0) {
      this.spawnTimers.fuel = this.randomBetween(mission.fuelEvery);
      this.entities.push(
        makeEntity("fuel", (this.random() * 2 - 1) * 0.7, 0.22 + this.random() * 0.4, 190),
      );
    }
    if (this.spawnTimers.star <= 0) {
      this.spawnTimers.star = this.randomBetween(mission.starEvery);
      this.entities.push(
        makeEntity("star", (this.random() * 2 - 1) * 0.75, 0.3 + this.random() * 0.55, 188),
      );
    }
    void step;
  }

  updateEntities(step) {
    const travel = this.forwardStep || 0;
    const survivors = [];
    for (const entity of this.entities) {
      const before = entity.dist;
      entity.dist -= travel;
      if (entity.kind === "bird") {
        entity.laneX += Math.sin(this.timeSec * 1.7 + entity.phase) * step * 0.14;
        entity.altNorm += Math.cos(this.timeSec * 2.3 + entity.phase) * step * 0.05;
      }
      if (before > 3 && entity.dist <= 3 && !entity.counted) {
        entity.counted = true;
        this.resolvePassing(entity);
      }
      if (entity.dist > -14) survivors.push(entity);
    }
    this.entities = survivors;
  }

  planeGapTo(entity) {
    const dx = entity.laneX - this.planeX;
    const dy = (entity.altNorm - this.altNorm) * 1.35;
    return Math.sqrt(dx * dx + dy * dy);
  }

  resolvePassing(entity) {
    const gap = this.planeGapTo(entity);
    if (entity.kind === "ring") {
      if (gap < 0.34) {
        this.threadRing(entity);
      } else {
        this.combo = 1;
        this.addPopup("RING MISSED", entity.laneX, entity.altNorm, "bad");
        this.queueEvent("miss", entity);
      }
      return;
    }
    if (entity.kind === "star") {
      if (gap < 0.3) {
        this.starsGrabbed += 1;
        this.hull = clamp(this.hull + FLIGHT.starRepairAmount, 0, FLIGHT.hullMax);
        this.addScore(SCORE.star, "STAR CARGO +HULL", entity.laneX, entity.altNorm);
        this.queueEvent("star", entity);
      }
      return;
    }
    if (entity.kind === "fuel") {
      if (gap < 0.32) {
        this.fuel = clamp(this.fuel + FLIGHT.fuelCanAmount, 0, FLIGHT.fuelMax);
        this.addScore(SCORE.fuelCan, "FUEL +30", entity.laneX, entity.altNorm);
        this.queueEvent("fuel", entity);
      }
      return;
    }
    const hitRadius = entity.kind === "spire" ? 0.3 : entity.kind === "storm" ? 0.42 : 0.27;
    if (gap < hitRadius) {
      const label =
        entity.kind === "spire"
          ? "ROCK SPIRE"
          : entity.kind === "storm"
            ? "STORM CELL"
            : "BIRD STRIKE";
      this.takeDamage(DAMAGE[entity.kind], label);
      this.queueEvent("hit", entity);
    } else if (gap < hitRadius + 0.22) {
      this.nearMisses += 1;
      this.addScore(SCORE.nearMiss, "NEAR MISS", entity.laneX, entity.altNorm);
      this.queueEvent("nearMiss", entity);
    }
  }

  threadRing(entity) {
    this.ringsThreaded += 1;
    this.legRings += 1;
    this.combo = clamp(this.combo + SCORE.comboStep, 1, SCORE.comboMax);
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const points = SCORE.ring * this.combo;
    this.addScore(points, "RING x" + this.combo, entity.laneX, entity.altNorm);
    this.queueEvent("ring", entity);
    const mission = this.mission;
    if (mission.goalKind === "rings" && this.legRings >= mission.goalCount) {
      this.completeLeg();
    }
  }

  completeLeg() {
    this.score += SCORE.legBonus;
    this.queueEvent("legComplete", this.mission);
    this.fuel = clamp(this.fuel + 18, 0, FLIGHT.fuelMax);
    this.legIndex += 1;
    if (this.legIndex >= MISSIONS.length) {
      this.legIndex = MISSIONS.length - 1;
      return;
    }
    this.resetLeg(false);
  }

  updateApproach(step) {
    const mission = this.mission;
    if (mission.goalKind !== "landing" || this.screen !== "play") return;
    this.approachLeft -= this.forwardStep || 0;
    if (this.approachLeft > 0) return;
    const centred = Math.abs(this.planeX) <= mission.landingMaxOffset;
    const low = this.altNorm <= mission.landingMaxAltNorm;
    const speedOk =
      this.speedKt >= mission.landingMinKt && this.speedKt <= mission.landingMaxKt;
    if (centred && low && speedOk) {
      this.land();
      return;
    }
    if (!low && this.altNorm > 0.62) {
      this.goAround("TOO HIGH OVER THE THRESHOLD");
      return;
    }
    if (!centred && Math.abs(this.planeX) > 0.72) {
      this.crash("OFF THE RUNWAY — INTO THE CANYON WALL");
      return;
    }
    if (this.speedKt > mission.landingMaxKt + 34) {
      this.crash("TOO FAST — RAN OUT OF RUNWAY");
      return;
    }
    this.goAround(
      !speedOk ? "WRONG SPEED AT THE THRESHOLD" : "NOT LINED UP AT THE THRESHOLD",
    );
    void step;
  }

  goAround(reason) {
    this.goArounds += 1;
    this.approachLeft = this.mission.approachDistance;
    this.takeDamage(DAMAGE.goAround, "GO AROUND");
    this.banner = {
      title: "GO AROUND",
      sub: reason + ". Circle back: centred, low, 75 to 132 knots.",
      untilSec: this.timeSec + 3.2,
    };
    this.queueEvent("goAround", reason);
  }

  land() {
    const mission = this.mission;
    const centreQuality = 1 - Math.abs(this.planeX) / mission.landingMaxOffset;
    const speedMid = (mission.landingMinKt + mission.landingMaxKt) / 2;
    const speedQuality =
      1 - Math.abs(this.speedKt - speedMid) / (mission.landingMaxKt - speedMid);
    const quality = Math.round(
      clamp(centreQuality * 42 + speedQuality * 34 + (this.hull / 100) * 24, 0, 100),
    );
    const grade = landingGradeFor(quality);
    const landingPoints = SCORE.landingBase + quality * 12;
    this.score += landingPoints;
    this.landing = {
      quality,
      grade: grade.grade,
      label: grade.label,
      touchdownKt: Math.round(this.speedKt),
      points: landingPoints,
    };
    this.screen = "win";
    this.queueEvent("landing", this.landing);
  }

  takeDamage(amount, label) {
    if (this.invulnerableSec > 0 || this.screen !== "play") return;
    this.hull -= amount;
    this.combo = 1;
    this.shake = Math.min(1, this.shake + 0.65);
    this.invulnerableSec = FLIGHT.invulnerableSec;
    this.addPopup("-" + amount + " HULL · " + label, this.planeX, this.altNorm + 0.18, "bad");
    if (this.hull <= 0) {
      this.hull = 0;
      this.crash(label + " — THE AIRFRAME GAVE UP");
    }
  }

  crash(reason) {
    if (this.screen !== "play") return;
    this.endReason = reason;
    this.screen = "lose";
    this.shake = 1;
    this.queueEvent("crash", reason);
  }

  // Frozen showcase states for screenshots (?screen=play/title/win/lose).
  // These set the exact same state a real run reaches, then main.js stops
  // the clock so the render is a true frame of the game.
  showcase(screenName) {
    this.resetRun();
    if (screenName === "title") {
      this.screen = "title";
      this.timeSec = 4.2;
      this.entities = [
        makeEntity("ring", 0.44, 0.62, 120),
        makeEntity("ring", -0.5, 0.5, 168),
        makeEntity("bird", -0.42, 0.86, 104),
      ];
      return;
    }
    this.screen = "play";
    this.legIndex = 1;
    this.resetLeg(true);
    this.timeSec = 38.5;
    this.score = 4850;
    this.combo = 4;
    this.bestCombo = 5;
    this.ringsThreaded = 11;
    this.legRings = 3;
    this.starsGrabbed = 2;
    this.planeX = -0.08;
    this.altNorm = 0.5;
    this.altFt = 2340;
    this.speedKt = 128;
    this.throttle = 0.62;
    this.headingDeg = 42;
    this.bank = -0.34;
    this.pitch = 0.14;
    this.fuel = 62;
    this.hull = 78;
    this.banner = null;
    this.entities = [
      makeEntity("ring", 0.16, 0.56, 36),
      makeEntity("ring", -0.38, 0.7, 96),
      makeEntity("ring", 0.44, 0.44, 150),
      makeEntity("spire", -0.78, 0.3, 62),
      makeEntity("spire", 0.84, 0.34, 118),
      makeEntity("storm", -0.66, 0.82, 132),
      makeEntity("bird", 0.52, 0.88, 84),
      makeEntity("star", -0.44, 0.58, 54),
      makeEntity("fuel", 0.58, 0.28, 164),
    ];
    if (screenName === "win") {
      this.legIndex = 2;
      this.score = 9320;
      this.ringsThreaded = 18;
      this.starsGrabbed = 4;
      this.nearMisses = 6;
      this.fuel = 34;
      this.hull = 71;
      this.speedKt = 96;
      this.altFt = 214;
      this.altNorm = 0.1;
      this.planeX = 0.04;
      this.bank = 0.03;
      this.landing = {
        quality: 88,
        grade: "A",
        label: "SMOOTH",
        touchdownKt: 96,
        points: 2256,
      };
      this.entities = [];
      this.screen = "win";
    }
    if (screenName === "lose") {
      this.score = 3610;
      this.hull = 0;
      this.fuel = 41;
      this.speedKt = 64;
      this.altFt = 620;
      this.altNorm = 0.16;
      this.planeX = 0.42;
      this.bank = 0.72;
      this.endReason = "ROCK SPIRE — THE AIRFRAME GAVE UP";
      this.entities = [
        makeEntity("spire", 0.72, 0.3, 44),
        makeEntity("ring", -0.4, 0.66, 130),
        makeEntity("storm", -0.62, 0.84, 150),
      ];
      this.screen = "lose";
    }
  }
}
