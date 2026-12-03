/**
 * Tipos compartidos del esquema JSON de escena 3D (visor universal).
 * Todos los campos del JSON que llega de la IA se normalizan a estos tipos
 * mediante `sanitizeScene` (ver scene.ts), de modo que el visor nunca recibe datos rotos.
 */

export type Vec3 = [number, number, number];

export interface Expr3 {
  x: string;
  y: string;
  z: string;
}

export type Domain =
  | "cinematica"
  | "dinamica"
  | "energia"
  | "rotacion"
  | "gravitacion"
  | "ondas_fluidos"
  | "termodinamica"
  | "electromagnetismo";

export type VectorKind =
  | "pos"
  | "vel"
  | "acc"
  | "acc_t"
  | "acc_n"
  | "force"
  | "field"
  | "bfield"
  | "torque"
  | "angmom"
  | "momentum"
  | "omega"
  | "custom";

export type BodyShape = "sphere" | "box" | "cylinder" | "ring" | "cone" | "disk";

export interface BodySpec {
  id: string;
  label: string;
  shape: BodyShape;
  radius: number;
  size: Vec3;
  color: string;
  opacity: number;
  pos: Vec3;
  posExpr?: Expr3;
  velExpr?: Expr3;
  accExpr?: Expr3;
  rotExpr?: Expr3;
  trail: boolean;
  showLabel: boolean;
}

export interface VectorSpec {
  fromBody?: string;
  fromPos?: Vec3;
  fromExpr?: Expr3;
  offset: Vec3;
  kind: VectorKind;
  label: string;
  color: string;
  scale: number; // 0 = escala automática por tipo
  expr?: Expr3;
}

export type StaticType =
  | "plane"
  | "box"
  | "sphere"
  | "cylinder"
  | "axis"
  | "incline"
  | "ring"
  | "link"
  | "curve"
  | "polyline"
  | "surface"
  | "lathe"
  | "label";

export interface StaticSpec {
  type: StaticType;
  pos: Vec3;
  size: Vec3;
  rot: Vec3;
  color: string;
  opacity: number;
  radius?: number;
  text?: string;
  // link
  style?: "line" | "spring";
  coils?: number;
  fromBody?: string;
  toBody?: string;
  from?: Vec3;
  to?: Vec3;
  // curve / surface
  curve?: Expr3;
  uRange?: [number, number];
  expr?: string;
  range?: [number, number, number, number];
  n?: number;
  points?: Vec3[];
  profile?: [number, number][];
  wire?: boolean;
}

export type ChartMode = "time" | "space" | "param";

export interface ChartSeries {
  label: string;
  expr: string;
  color: string;
}

export interface ChartSpec {
  title: string;
  xLabel: string;
  yLabel: string;
  mode: ChartMode;
  xRange?: [number, number];
  yRange?: [number, number];
  xExpr?: string;
  series: ChartSeries[];
}

export interface ReadoutSpec {
  label: string;
  unit: string;
  expr: string;
}

export interface TableSpec {
  dt: number;
  v: number[];
}

export interface SceneSpec {
  title: string;
  domain: Domain;
  tMax: number;
  timeScale: number;
  camera: { pos: Vec3; target: Vec3 } | null;
  lengthUnit: string;
  axisLabels: [string, string, string];
  extent: number; // 0 = automático
  tables: Record<string, TableSpec>;
  staticObjects: StaticSpec[];
  bodies: BodySpec[];
  vectors: VectorSpec[];
  readouts: ReadoutSpec[];
  charts: ChartSpec[];
}

/** Elemento del apartado de resultados numéricos (simuladores y solucionador). */
export interface ResultItem {
  label: string;
  value: string;
}

export interface BuiltSim {
  scene: Record<string, unknown>;
  results: ResultItem[];
}

export interface ParamDef {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  value: number;
  options?: { value: number; label: string }[];
}

export interface SimDef {
  id: string;
  title: string;
  description: string;
  params: ParamDef[];
  build: (p: Record<string, number>) => BuiltSim;
}
