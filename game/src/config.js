// Tumbleworks — shared tuning: world size, physics constants, palette,
// part catalogue and level metadata. One job: the numbers every other
// module reads, so tuning never means hunting through game code.

// Fixed internal playfield; the canvas scales to fit the window.
export const WORLD = {
  width: 1280,
  height: 720,
  groundY: 640,
  gravity: 980,          // px / s^2, at gravity slider 1.0
  airDrag: 0.999,        // velocity retained per step (verlet damping)
  substeps: 2,           // physics substeps per frame
  iterations: 4,         // constraint relaxation passes per substep
  breakStrain: 0.22,     // link stretch (fraction of rest length) that snaps it
  snapRadius: 16,        // px: how close an endpoint must be to weld
  grid: 20,              // px grid for snap-to-grid placement
};

// Warm hand-drawn palette: cream paper sky, earth ground, honest materials.
export const PALETTE = {
  skyTop: '#f7ead0',
  skyBottom: '#cfe3ee',
  hillFar: '#c9d9a8',
  hillNear: '#a9bf7f',
  ground: '#8a6b46',
  groundTop: '#6f9e4f',
  wood: '#b07d4a',
  woodDark: '#8a5f33',
  woodLight: '#d09a5e',
  metal: '#7d8b99',
  metalDark: '#5a6773',
  metalLight: '#a7b4c0',
  rope: '#c9a86a',
  ball: '#d9442b',
  wheel: '#3a2e28',
  egg: '#f6efdd',
  flag: '#3e9b4f',
  ink: '#3a2e28',
  panel: '#fbf3df',
  accent: '#d9442b',
};

// Parts the toolbar offers. cost counts against a level's part budget.
export const PARTS = {
  beam:  { name: 'Beam',   cost: 1, desc: 'Drag between two points. Welds to anything it touches.' },
  block: { name: 'Block',  cost: 2, desc: 'A solid wooden crate. Click to place, drag to size it.' },
  wheel: { name: 'Wheel',  cost: 2, desc: 'Rolls freely. Attach beams to its hub to build a cart.' },
  rope:  { name: 'Rope',   cost: 1, desc: 'Drag from an anchor to a hang point. Sags, swings, holds.' },
  ball:  { name: 'Ball',   cost: 1, desc: 'Heavy steel ball. Drops, rolls, smashes.' },
  egg:   { name: 'Egg',    cost: 0, desc: 'Fragile. One hard knock and it cracks.' },
};

// Challenge levels (free mode is id 'free').
export const LEVELS = [
  {
    id: 'bridge',
    name: 'Bridge the Gap',
    goal: 'Roll the ball across the gap to the green flag. Build a bridge that holds.',
    budget: 14,
    par: 8,
    timeLimit: 0,
  },
  {
    id: 'tower',
    name: 'Topple the Tower',
    goal: 'Knock the tower down with the wrecking ball. Drag the ball back, let go, watch it fall.',
    budget: 3,
    par: 1,
    timeLimit: 0,
  },
  {
    id: 'egg',
    name: 'Guard the Egg',
    goal: 'The wrecking ball swings three times. Build a shelter so the egg survives.',
    budget: 12,
    par: 8,
    timeLimit: 0,
  },
  {
    id: 'free',
    name: 'Free Build',
    goal: 'No budget, no timer. Build anything, then break it.',
    budget: Infinity,
    par: 0,
    timeLimit: 0,
  },
];

export const STARS = {
  // stars by parts used vs par, per level id
  bridge: (used, par) => (used <= par ? 3 : used <= par + 4 ? 2 : 1),
  tower: (used) => (used <= 1 ? 3 : used <= 2 ? 2 : 1),
  egg: (used, par) => (used <= par ? 3 : used <= par + 4 ? 2 : 1),
  free: () => 0,
};
