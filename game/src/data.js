// EMBER CANYON RUN — data.js
// One job: every number, name and colour the game is tuned by. The engine
// reads flight physics and mission goals from here; the view reads the
// sunset palette. Nothing in this file moves or draws.

export const VIEW = {
  width: 1280,
  height: 720,
  horizonY: 318,
  centerX: 640,
};

export const FLIGHT = {
  minSpeedKt: 52,
  stallSpeedKt: 72,
  cruiseSpeedKt: 128,
  overspeedKt: 186,
  maxSpeedKt: 214,
  startSpeedKt: 124,
  startThrottle: 0.58,
  throttleRate: 0.55,
  boostThrottle: 0.34,
  turnRate: 1.55,
  climbRate: 1.05,
  bankBleed: 0.16,
  stallSink: 0.34,
  floorAltFt: 180,
  ceilingAltFt: 4600,
  startAltFt: 2380,
  startHeadingDeg: 42,
  fuelBurnBase: 0.52,
  fuelBurnThrottle: 1.85,
  fuelCanAmount: 30,
  starRepairAmount: 9,
  hullMax: 100,
  fuelMax: 100,
  invulnerableSec: 1.1,
};

export const DAMAGE = {
  spire: 26,
  storm: 18,
  bird: 11,
  wall: 14,
  goAround: 12,
};

export const SCORE = {
  ring: 250,
  star: 100,
  fuelCan: 60,
  nearMiss: 50,
  legBonus: 500,
  landingBase: 1200,
  comboStep: 1,
  comboMax: 8,
};

// Three mission legs, each with a different goal: thread rings, then thread
// more rings through storm cells while grabbing star cargo, then land.
export const MISSIONS = [
  {
    leg: 1,
    name: "LEG 1 — RING RUN",
    brief: "Thread 8 target rings down the river canyon.",
    goalKind: "rings",
    goalCount: 8,
    ringEvery: [46, 66],
    hazardEvery: [70, 110],
    stormShare: 0.16,
    birdShare: 0.34,
    fuelEvery: [150, 210],
    starEvery: [90, 140],
    wind: 0.0,
  },
  {
    leg: 2,
    name: "LEG 2 — STORM SLALOM",
    brief: "Thread 10 rings through the storm cells. Star cargo repairs hull.",
    goalKind: "rings",
    goalCount: 10,
    ringEvery: [42, 60],
    hazardEvery: [48, 78],
    stormShare: 0.46,
    birdShare: 0.24,
    fuelEvery: [130, 190],
    starEvery: [70, 110],
    wind: 0.16,
  },
  {
    leg: 3,
    name: "LEG 3 — FINAL APPROACH",
    brief: "Line up on the runway: centred, low, 75 to 132 knots. Then land.",
    goalKind: "landing",
    goalCount: 1,
    ringEvery: [80, 120],
    hazardEvery: [90, 140],
    stormShare: 0.2,
    birdShare: 0.3,
    fuelEvery: [160, 220],
    starEvery: [110, 160],
    wind: 0.08,
    approachDistance: 620,
    landingMinKt: 75,
    landingMaxKt: 132,
    landingMaxOffset: 0.38,
    landingMaxAltNorm: 0.36,
  },
];

export const PALETTE = {
  skyTop: "#2b1540",
  skyMid: "#7a2d4e",
  skyLow: "#e86a3a",
  skyGlow: "#ffb35c",
  sunCore: "#ffe3a3",
  sunHalo: "rgba(255, 170, 80, 0.35)",
  mesaFar: "#5d2b4a",
  mesaMid: "#7c3a3c",
  mesaNear: "#9c5233",
  wallLight: "#c97a44",
  wallMid: "#a85a33",
  wallDark: "#7c3f27",
  wallShadow: "#5d2d20",
  floorLight: "#b06a3b",
  floorDark: "#8a4f2e",
  riverLight: "#ffd98a",
  riverMid: "#e88f4d",
  riverDeep: "#9c4f35",
  scrub: "#6e5a2e",
  ringGold: "#ffd34d",
  ringHot: "#fff3b0",
  ringGlow: "rgba(255, 190, 60, 0.45)",
  star: "#ffe97a",
  fuelCan: "#ff5a3c",
  stormDark: "#3a2b4d",
  stormMid: "#57406e",
  lightning: "#ffe97a",
  bird: "#2b1a2e",
  planeBody: "#e8eef2",
  planeShade: "#b9c9d4",
  planeAccent: "#e8532f",
  planeAccentDark: "#b53a20",
  planeGlass: "#9fd8e8",
  planeDark: "#22303c",
  propBlur: "rgba(240, 244, 248, 0.20)",
  hudPanel: "rgba(16, 9, 18, 0.72)",
  hudPanelEdge: "rgba(255, 190, 110, 0.55)",
  hudText: "#fff3da",
  hudDim: "#e8c491",
  hudGood: "#8fe388",
  hudWarn: "#ffd34d",
  hudBad: "#ff6a4d",
  gaugeFace: "#1d1426",
  gaugeTick: "#e8c491",
  gaugeNeedle: "#ff9a3c",
};

export const WARNINGS = {
  stall: "STALL — NOSE DOWN, ADD POWER",
  overspeed: "OVERSPEED — EASE THE THROTTLE",
  lowFuel: "LOW FUEL — FIND A RED FUEL CAN",
  lowHull: "HULL CRITICAL — GRAB STAR CARGO",
  wall: "CANYON WALL — TURN BACK",
  approach: "RUNWAY AHEAD — CENTRE, LOW, SLOW",
  goAround: "GO AROUND — LINE UP AGAIN",
};

export const LANDING_GRADES = [
  { grade: "S", label: "SILK", minScore: 92 },
  { grade: "A", label: "SMOOTH", minScore: 78 },
  { grade: "B", label: "FIRM", minScore: 60 },
  { grade: "C", label: "HEAVY", minScore: 0 },
];

export function missionForLeg(legIndex) {
  return MISSIONS[Math.min(legIndex, MISSIONS.length - 1)];
}

export function landingGradeFor(quality) {
  for (const row of LANDING_GRADES) {
    if (quality >= row.minScore) return row;
  }
  return LANDING_GRADES[LANDING_GRADES.length - 1];
}

export function formatFeet(altFt) {
  return Math.round(altFt).toLocaleString("en-US");
}

export function formatHeading(deg) {
  const wrapped = ((Math.round(deg) % 360) + 360) % 360;
  return String(wrapped).padStart(3, "0");
}

export function formatScore(score) {
  return Math.round(score).toLocaleString("en-US");
}
