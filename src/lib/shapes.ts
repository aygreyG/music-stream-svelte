/*
  Material 3 Expressive inspired shapes (clover, cookies, scallops), drawn as
  SVG paths in a 100x100 viewBox from the polar curve r = r0 * (1 + a * cos(n * t)).
*/

export interface Shape {
  path: string;
  /** Rotation that lands on the same silhouette, roughly a quarter turn */
  turn: number;
}

function polarShape(lobes: number, amplitude: number, steps = 180): Shape {
  const r0 = 50 / (1 + amplitude);
  const points: string[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const r = r0 * (1 + amplitude * Math.cos(lobes * t));
    points.push(`${(50 + r * Math.cos(t)).toFixed(2)} ${(50 + r * Math.sin(t)).toFixed(2)}`);
  }
  const period = 360 / lobes;
  return {
    path: `M${points.join('L')}Z`,
    turn: Math.max(1, Math.round(90 / period)) * period
  };
}

export const SHAPES: Shape[] = [
  polarShape(4, 0.14),
  polarShape(6, 0.08),
  polarShape(8, 0.06),
  polarShape(9, 0.05),
  polarShape(12, 0.035)
];

/** Stable, non-negative hash so an item always gets the same shape and color */
export function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}
