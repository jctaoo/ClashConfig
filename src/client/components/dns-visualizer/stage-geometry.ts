export interface Point2D {
  x: number;
  y: number;
}

export interface CubicCurve {
  p0: Point2D;
  p1: Point2D;
  p2: Point2D;
  p3: Point2D;
}

export interface StageGeometry {
  compact: boolean;
  width: number;
  height: number;
  site: Point2D;
  dns: Point2D;
  gate: Point2D;
  gateLabel: Point2D;
  proxy: Point2D;
  direct: Point2D;
  entryPath: CubicCurve;
  probeStart: Point2D;
  probeEnd: Point2D;
  proxyPath: CubicCurve;
  directPath: CubicCurve;
  ipTagPos: Point2D;
  ipTagStage1Pos: Point2D;
  ipTagStage2Pos: Point2D;
}

export function evaluateCubic(curve: CubicCurve, t: number): Point2D {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  const uuu = uu * u;
  const ttt = tt * t;

  return {
    x: uuu * curve.p0.x + 3 * uu * t * curve.p1.x + 3 * u * tt * curve.p2.x + ttt * curve.p3.x,
    y: uuu * curve.p0.y + 3 * uu * t * curve.p1.y + 3 * u * tt * curve.p2.y + ttt * curve.p3.y,
  };
}

export function cubicToSvgPath({ p0, p1, p2, p3 }: CubicCurve): string {
  return `M ${p0.x} ${p0.y} C ${p1.x} ${p1.y}, ${p2.x} ${p2.y}, ${p3.x} ${p3.y}`;
}

const horizontalGate: Point2D = { x: 296, y: 118 };

export const horizontalGeometry: StageGeometry = {
  compact: false,
  width: 640,
  height: 202,
  site: { x: 84, y: 118 },
  dns: { x: 296, y: 30 },
  gate: horizontalGate,
  gateLabel: { x: 296, y: 168 },
  proxy: { x: 554, y: 66 },
  direct: { x: 554, y: 166 },
  entryPath: {
    p0: { x: 138, y: 118 },
    p1: { x: 192, y: 118 },
    p2: { x: 244, y: 118 },
    p3: horizontalGate,
  },
  probeStart: { x: 296, y: 109 },
  probeEnd: { x: 296, y: 52 },
  proxyPath: {
    p0: horizontalGate,
    p1: { x: 374, y: 118 },
    p2: { x: 406, y: 66 },
    p3: { x: 454, y: 66 },
  },
  directPath: {
    p0: horizontalGate,
    p1: { x: 374, y: 118 },
    p2: { x: 406, y: 166 },
    p3: { x: 454, y: 166 },
  },
  ipTagPos: { x: 350, y: 76 },
  ipTagStage1Pos: { x: 238, y: 76 },
  ipTagStage2Pos: { x: 354, y: 76 },
};

const compactGate: Point2D = { x: 84, y: 124 };

export const compactGeometry: StageGeometry = {
  compact: true,
  width: 320,
  height: 260,
  site: { x: 84, y: 34 },
  dns: { x: 236, y: 124 },
  gate: compactGate,
  gateLabel: { x: 36, y: 124 },
  proxy: { x: 84, y: 226 },
  direct: { x: 236, y: 226 },
  entryPath: {
    p0: { x: 84, y: 58 },
    p1: { x: 84, y: 80 },
    p2: { x: 84, y: 102 },
    p3: compactGate,
  },
  probeStart: { x: 94, y: 124 },
  probeEnd: { x: 134, y: 124 },
  proxyPath: {
    p0: compactGate,
    p1: { x: 84, y: 156 },
    p2: { x: 84, y: 180 },
    p3: { x: 84, y: 182 },
  },
  directPath: {
    p0: compactGate,
    p1: { x: 84, y: 174 },
    p2: { x: 236, y: 152 },
    p3: { x: 236, y: 182 },
  },
  // 窄屏的节点使用固定字号，IP 标签放在 DNS 节点上方的独立区域。
  ipTagPos: { x: 236, y: 50 },
  ipTagStage1Pos: { x: 236, y: 36 },
  ipTagStage2Pos: { x: 236, y: 62 },
};

export function probeTracks(geometry: StageGeometry) {
  const dx = geometry.compact ? 0 : 4;
  const dy = geometry.compact ? 4 : 0;
  const { probeStart: start, probeEnd: end } = geometry;

  return {
    query: { from: { x: start.x - dx, y: start.y - dy }, to: { x: end.x - dx, y: end.y - dy } },
    answer: { from: { x: end.x + dx, y: end.y + dy }, to: { x: start.x + dx, y: start.y + dy } },
  };
}
