/** Utilidades comunes a los simuladores (definición de parámetros, cámara, colores, formato de resultados). */
import type { ChartSeries, ParamDef, ResultItem } from "./types";
import { CHART_COLORS } from "./scene";
import { fmt } from "./format";

export const BODY1 = "#9fb3c8";
export const BODY2 = "#d6c3a1";
export const BODY3 = "#b6a8d6";
export const BODY4 = "#a7d3c0";

/** Colores de vectores usados de forma explícita en varios simuladores. */
export const VC = {
  vel: "#4ade80",
  vel2: "#22d3ee",
  acc: "#f87171",
  force: "#fb923c",
  weight: "#c084fc",
  normal: "#38bdf8",
  friction: "#fb7185",
  net: "#facc15",
  white: "#f8fafc",
  tension: "#fb923c",
};

export const P = (
  key: string,
  label: string,
  unit: string,
  min: number,
  max: number,
  step: number,
  value: number,
  options?: { value: number; label: string }[],
): ParamDef => ({ key, label, unit, min, max, step, value, options });

export const E3 = (x: string, y = "0", z = "0") => ({ x, y, z });

export const cam = (E: number, cx = 0, cy = 0, cz = 0) => ({
  pos: [cx + E * 0.9, cy + E * 0.75, cz + E * 1.55],
  target: [cx, cy, cz],
});

export const S = (label: string, expr: string, i: number): ChartSeries => ({
  label,
  expr,
  color: CHART_COLORS[i % CHART_COLORS.length],
});

export const R = (label: string, value: string): ResultItem => ({ label, value });
export const RU = (label: string, x: number, unit: string, sig = 4): ResultItem => ({ label, value: `${fmt(x, sig)} ${unit}`.trim() });

export const clamp = (x: number, a: number, b: number) => Math.min(Math.max(x, a), b);
