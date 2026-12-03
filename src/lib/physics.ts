/**
 * Motor numérico auxiliar: constantes, integradores (RK4 / Euler semi-implícito),
 * tablas de muestreo (que se exponen como funciones t -> valor dentro de las expresiones),
 * búsqueda de raíces y utilidades geométricas.
 */
import type { TableSpec, Vec3 } from "./types";

export const G0 = 9.81; // m/s²
export const G_CONST = 6.674e-11; // N m²/kg²
export const K_E = 8.988e9; // N m²/C²
export const MU0 = 4 * Math.PI * 1e-7; // T m/A
export const R_GAS = 8.314; // J/(mol K)
export const K_B = 1.381e-23; // J/K
export const Q_E = 1.602e-19; // C
export const RAD = Math.PI / 180;

/** Literal numérico seguro para incrustar en expresiones (entre paréntesis para admitir signos). */
export const num = (x: number): string => `(${Number.isFinite(x) ? +x.toPrecision(10) : 0})`;

/** Genera una tabla muestreando f(t) en [0, tMax] con n intervalos. */
export function makeTable(f: (t: number) => number, tMax: number, n = 1200): TableSpec {
  const dt = tMax / n;
  const v: number[] = [];
  for (let i = 0; i <= n; i++) {
    const y = f(i * dt);
    v.push(Number.isFinite(y) ? y : 0);
  }
  return { dt, v };
}

/** Tabla a partir de un array ya calculado con paso dt. */
export const tableFrom = (v: number[], dt: number): TableSpec => ({ dt, v });

/** Un paso de RK4 para y' = f(t, y). */
export function rk4Step(f: (t: number, y: number[]) => number[], t: number, y: number[], h: number): number[] {
  const k1 = f(t, y);
  const k2 = f(t + h / 2, y.map((yi, i) => yi + (h / 2) * k1[i]));
  const k3 = f(t + h / 2, y.map((yi, i) => yi + (h / 2) * k2[i]));
  const k4 = f(t + h, y.map((yi, i) => yi + h * k3[i]));
  return y.map((yi, i) => yi + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/**
 * Integra con RK4 y devuelve una tabla por componente del estado.
 * `sub` pasos internos por cada intervalo de la tabla. `stop` permite cortar la integración.
 */
export function integrate(
  f: (t: number, y: number[]) => number[],
  y0: number[],
  tMax: number,
  n = 1200,
  sub = 4,
  stop?: (t: number, y: number[]) => boolean,
): { tables: TableSpec[]; tEnd: number } {
  const dt = tMax / n;
  const cols: number[][] = y0.map(() => []);
  let y = y0.slice();
  let tEnd = tMax;
  let halted = false;
  for (let i = 0; i <= n; i++) {
    const t = i * dt;
    if (!halted && stop && i > 0 && stop(t, y)) {
      halted = true;
      tEnd = t;
    }
    y.forEach((yi, k) => cols[k].push(Number.isFinite(yi) ? yi : 0));
    if (i < n && !halted) {
      for (let s = 0; s < sub; s++) y = rk4Step(f, t + (s * dt) / sub, y, dt / sub);
    }
  }
  return { tables: cols.map((v) => ({ dt, v })), tEnd };
}

/** Raíces de f en [a, b] por barrido + bisección. */
export function findRoots(f: (t: number) => number, a: number, b: number, steps = 4000): number[] {
  const out: number[] = [];
  let t0 = a;
  let f0 = f(t0);
  for (let i = 1; i <= steps; i++) {
    const t1 = a + ((b - a) * i) / steps;
    const f1 = f(t1);
    if (f0 === 0) out.push(t0);
    else if (f0 * f1 < 0) {
      let lo = t0,
        hi = t1;
      for (let k = 0; k < 60; k++) {
        const mid = (lo + hi) / 2;
        if (f(lo) * f(mid) <= 0) hi = mid;
        else lo = mid;
      }
      out.push((lo + hi) / 2);
    }
    t0 = t1;
    f0 = f1;
  }
  return out;
}

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const norm = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** Elige un paso "agradable" 1-2-5 × 10^k. */
export function niceStep(range: number, targetDivs = 6): number {
  const raw = range / targetDivs;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const r = raw / mag;
  return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * mag;
}

/** Selección de unidad de longitud adecuada para una magnitud en metros. */
export function lengthUnitFor(meters: number): { unit: string; f: number } {
  const units: [string, number][] = [
    ["m", 1],
    ["cm", 1e-2],
    ["mm", 1e-3],
    ["μm", 1e-6],
    ["nm", 1e-9],
  ];
  for (const [u, f] of units) if (meters / f >= 1) return { unit: u, f };
  return { unit: "nm", f: 1e-9 };
}
