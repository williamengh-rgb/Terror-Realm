import type { WallBox, MazeData, MonsterType, PickupType, Pickup } from './types';

export const CELL = 6;
export const WALL_H = 3.5;
const WALL_T = 0.5;

interface Cell {
  walls: { N: boolean; S: boolean; E: boolean; W: boolean };
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function cellCenter(col: number, row: number) {
  return { x: col * CELL + CELL / 2, z: row * CELL + CELL / 2 };
}

function makeWall(cx: number, cz: number, hw: number, hd: number): WallBox {
  return { cx, cz, hw, hd, minX: cx - hw, maxX: cx + hw, minZ: cz - hd, maxZ: cz + hd };
}

export function generateMaze(width: number, height: number): MazeData {
  const grid: Cell[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => ({
      walls: { N: true, S: true, E: true, W: true },
    }))
  );
  const visited = Array.from({ length: height }, () => new Array<boolean>(width).fill(false));

  function carve(c: number, r: number) {
    visited[r][c] = true;
    const dirs = shuffle([
      { dc: 0, dr: -1, wall: 'N' as const, opp: 'S' as const },
      { dc: 0, dr: 1, wall: 'S' as const, opp: 'N' as const },
      { dc: 1, dr: 0, wall: 'E' as const, opp: 'W' as const },
      { dc: -1, dr: 0, wall: 'W' as const, opp: 'E' as const },
    ]);
    for (const { dc, dr, wall, opp } of dirs) {
      const nc = c + dc, nr = r + dr;
      if (nc >= 0 && nc < width && nr >= 0 && nr < height && !visited[nr][nc]) {
        grid[r][c].walls[wall] = false;
        grid[nr][nc].walls[opp] = false;
        carve(nc, nr);
      }
    }
  }
  carve(0, 0);

  const wallBoxes: WallBox[] = [];
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const x0 = c * CELL, z0 = r * CELL;
      const cell = grid[r][c];
      if (cell.walls.N) wallBoxes.push(makeWall(x0 + CELL / 2, z0, CELL / 2 + WALL_T / 2, WALL_T / 2));
      if (cell.walls.W) wallBoxes.push(makeWall(x0, z0 + CELL / 2, WALL_T / 2, CELL / 2 + WALL_T / 2));
      if (r === height - 1 && cell.walls.S) wallBoxes.push(makeWall(x0 + CELL / 2, z0 + CELL, CELL / 2 + WALL_T / 2, WALL_T / 2));
      if (c === width - 1 && cell.walls.E) wallBoxes.push(makeWall(x0 + CELL, z0 + CELL / 2, WALL_T / 2, CELL / 2 + WALL_T / 2));
    }
  }

  const usedCells = new Set<string>();
  usedCells.add('0,0');

  const stairC = width - 1, stairR = height - 1;
  const stairPos = cellCenter(stairC, stairR);
  usedCells.add(`${stairC},${stairR}`);

  const pickups: Pickup[] = [];
  const pickupTypes: PickupType[] = ['pistol', 'ammo', 'health', 'ammo', 'health', 'ammo', 'health'];
  const numPickups = Math.min(pickupTypes.length, Math.floor(width * height / 5));
  while (pickups.length < numPickups) {
    const c = Math.floor(Math.random() * width);
    const r = Math.floor(Math.random() * height);
    const key = `${c},${r}`;
    if (!usedCells.has(key)) {
      usedCells.add(key);
      const center = cellCenter(c, r);
      pickups.push({ x: center.x, z: center.z, type: pickupTypes[pickups.length] });
    }
  }

  const monsterSpawns: { x: number; z: number; type: MonsterType }[] = [];
  const numMonsters = 3 + Math.floor(width * height / 15);
  let monsterIdx = 0;
  while (monsterSpawns.length < numMonsters) {
    const c = Math.floor(Math.random() * width);
    const r = Math.floor(Math.random() * height);
    const dist = Math.sqrt(c * c + r * r);
    if (dist < 2) continue;
    const key = `${c},${r}`;
    if (!usedCells.has(key)) {
      usedCells.add(key);
      const center = cellCenter(c, r);
      const type: MonsterType = monsterIdx % 4 === 3 ? 'hard' : monsterIdx % 2 === 0 ? 'weak' : 'medium';
      monsterSpawns.push({ x: center.x, z: center.z, type });
      monsterIdx++;
    }
  }

  const flickerLightPositions: { x: number; z: number }[] = [];
  const numLights = Math.floor(width * height / 8);
  while (flickerLightPositions.length < numLights) {
    const c = Math.floor(Math.random() * width);
    const r = Math.floor(Math.random() * height);
    const key = `fl-${c},${r}`;
    if (!usedCells.has(key)) {
      usedCells.add(key);
      flickerLightPositions.push(cellCenter(c, r));
    }
  }

  return {
    width, height, wallBoxes,
    playerStart: cellCenter(0, 0),
    stairPos,
    pickups,
    monsterSpawns,
    flickerLightPositions,
  };
}

export function hitWall(x: number, z: number, wallBoxes: WallBox[], radius = 0.45): boolean {
  for (const w of wallBoxes) {
    if (x + radius > w.minX && x - radius < w.maxX && z + radius > w.minZ && z - radius < w.maxZ) {
      return true;
    }
  }
  return false;
}
