/**
 * Motor determinista (modo offline) del Solucionador.
 * Clasifica el enunciado por palabras clave, extrae datos con unidades (reconociendo unidades del SI y habituales),
 * resuelve con las ecuaciones del temario y redacta la solución paso a paso en lenguaje matemático normal.
 * También construye el JSON de escena que alimenta el visor 3D y las gráficas 2D.
 */
import type { Domain } from "./types";
import { fmt } from "./format";
import { G0, G_CONST, K_E, MU0, Q_E, R_GAS, RAD } from "./physics";
import {
  tiro,
  encuentro,
  circular,
  plano,
  atwood,
  colision,
  trabajo,
  rodadura,
  orbita,
  escape_,
  mas,
  pendulo,
  gas,
  carnot,
  lorentz,
  coulomb,
  faraday,
  tuberia,
  conico,
  relativa,
} from "./simulators";

export interface SolStep {
  title: string;
  text: string;
  eq?: string[];
}
export interface Solution {
  title: string;
  domain: Domain;
  summary: string;
  given: string[];
  steps: SolStep[];
  result: { label: string; value: string }[];
  notes: string[];
  scene: Record<string, unknown>;
  source: "offline" | "ai";
}

/* ------------------------- extracción de datos ------------------------- */

type UT = Record<string, number>;
const SPEED: UT = { "km/h": 1 / 3.6, "m/s": 1, "km/s": 1000 };
const ACC: UT = { "m/s²": 1, "m/s2": 1 };
const DIST: UT = { km: 1000, cm: 0.01, mm: 0.001, m: 1 };
const TIME: UT = { min: 60, ms: 1e-3, s: 1, h: 3600 };
const MASS: UT = { kg: 1, g: 1e-3 };
const FORCE: UT = { kN: 1000, N: 1 };
const KSPR: UT = { "N/m": 1 };
const ANG: UT = { "°": 1, "º": 1, grados: 1 };
const BF: UT = { mT: 1e-3, "μT": 1e-6, "µT": 1e-6, T: 1 };
const CHG: UT = { "μC": 1e-6, "µC": 1e-6, nC: 1e-9, mC: 1e-3, C: 1 };
const TEMPK: UT = { K: 1 };
const TEMPC: UT = { "°C": 1, "ºC": 1 };
const VOL: UT = { L: 1, litros: 1, "m³": 1000, m3: 1000, "cm³": 1e-3 };
const PRES: UT = { kPa: 1e3, atm: 101325, Pa: 1, bar: 1e5 };
const ANGV: UT = { "rad/s": 1, rpm: (2 * Math.PI) / 60, Hz: 2 * Math.PI };
const ANGACC: UT = { "rad/s²": 1, "rad/s2": 1 };
const EFLD: UT = { "kV/m": 1e3, "V/m": 1, "N/C": 1 };
const ENERGY: UT = { kJ: 1e3, J: 1 };
const AREA: UT = { "m²": 1, "cm²": 1e-4 };
const OHM: UT = { Ω: 1, ohm: 1 };

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const NUMRE = String.raw`(-?\d+(?:[.,]\d+)?)(?:\s*[x×*]\s*10\^?\s*(-?\d+))?`;

function allQty(text: string, t: UT, offset = 0): number[] {
  const units = Object.keys(t)
    .sort((a, b) => b.length - a.length)
    .map(esc)
    .join("|");
  const re = new RegExp(`${NUMRE}\\s*(${units})(?![A-Za-zµμ/²³^0-9°])`, "g");
  const out: number[] = [];
  for (const m of text.matchAll(re)) {
    const base = parseFloat(m[1].replace(",", "."));
    const v = (m[2] ? base * Math.pow(10, parseInt(m[2], 10)) : base) * t[m[3]] + offset;
    out.push(v);
  }
  return out;
}
const first = (text: string, t: UT, offset = 0) => allQty(text, t, offset)[0];
function after(text: string, kw: RegExp, t: UT, span = 70, offset = 0): number | undefined {
  const m = kw.exec(text);
  if (!m) return undefined;
  const sub = text.slice(m.index + m[0].length, m.index + m[0].length + span);
  return allQty(sub, t, offset)[0];
}
const plainNums = (text: string) => [...text.matchAll(/-?\d+(?:[.,]\d+)?/g)].map((m) => parseFloat(m[0].replace(",", ".")));
const coef = (text: string, kw: RegExp) => {
  const m = kw.exec(text);
  if (!m) return undefined;
  const sub = text.slice(m.index + m[0].length, m.index + m[0].length + 40);
  const n = /(\d+(?:[.,]\d+)?)/.exec(sub);
  return n ? parseFloat(n[1].replace(",", ".")) : undefined;
};
/** Radios (o diámetros/2) en orden de aparición: «10 cm de radio», «radio de 5 cm», «diámetro = 20 cm». */
function radii(text: string): number[] {
  const re = /(?:(\d+(?:[.,]\d+)?)\s*(km|cm|mm|m)\s+de\s+(radio|di[aá]metro))|(?:(radio|di[aá]metro)\s*(?:interior\s*)?(?:es\s*|de\s*|=\s*|igual a\s*)*(\d+(?:[.,]\d+)?)\s*(km|cm|mm|m)(?![A-Za-z/²]))/gi;
  const out: number[] = [];
  for (const m of text.matchAll(re)) {
    const v = parseFloat((m[1] ?? m[5]).replace(",", ".")) * DIST[(m[2] ?? m[6]).toLowerCase()];
    out.push(/di[aá]metro/i.test(m[3] ?? m[4]) ? v / 2 : v);
  }
  return out;
}
const temps = (text: string) => {
  const k = allQty(text, TEMPK);
  const c = allQty(text, TEMPC, 273.15);
  return [...k, ...c];
};

export function parseOverrides(s: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of s.split(/[;\n]+/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*[=:]\s*(-?\d+(?:[.,]\d+)?(?:e-?\d+)?)\s*[A-Za-z°º/²³·]*\s*$/.exec(part);
    if (m) out[m[1]] = parseFloat(m[2].replace(",", "."));
  }
  return out;
}

class Ctx {
  given: string[] = [];
  notes: string[] = [];
  constructor(
    public text: string,
    public ov: Record<string, number>,
  ) {}
  /** Obtiene un dato: primero el campo opcional, luego el enunciado y por último un valor por defecto indicado. */
  get(key: string, label: string, unit: string, found: number | undefined, def: number): number {
    if (this.ov[key] !== undefined) {
      this.given.push(`${label} = ${fmt(this.ov[key])} ${unit} (campo de datos iniciales)`);
      return this.ov[key];
    }
    if (found !== undefined && Number.isFinite(found)) {
      this.given.push(`${label} = ${fmt(found)} ${unit}`);
      return found;
    }
    this.given.push(`${label} = ${fmt(def)} ${unit} (no figura en el enunciado: se toma este valor)`);
    return def;
  }
  has(re: RegExp) {
    return re.test(this.text);
  }
}

/* ------------------------- resolución por tipos ------------------------- */

type Run = (c: Ctx) => Omit<Solution, "given" | "notes" | "source">;
interface Solver {
  id: string;
  score: (t: string) => number;
  run: Run;
}
const kw = (t: string, res: RegExp[]) => res.reduce((a, r) => a + (r.test(t) ? 1 : 0), 0);
const g = G0;
const sq = (x: number) => x * x;
const deg = (x: number) => x / RAD;

const SOLVERS: Solver[] = [
  /* ---------------- Cinemática: tiro parabólico / vertical ---------------- */
  {
    id: "tiro",
    score: (t) => kw(t, [/lanz|dispara|proyectil|parab[oó]lic|oblicu|cañ[oó]n|patea|arroja|tiro|se deja caer|ca[ií]da libre|cae\b|suelta/i]) * 2 + kw(t, [/[aá]ngulo|°|º/, /alcance|altura m[aá]xima|tiempo de vuelo/i]),
    run: (c) => {
      const drop = c.has(/deja caer|se suelta|ca[ií]da libre|cae desde|se deja/i);
      const up = c.has(/verticalmente hacia arriba|hacia arriba/i) && !c.has(/[aá]ngulo/i);
      const y0f = after(c.text, /(altura inicial|desde (?:una |un |el |la )?(?:altura|lo alto|borde|acantilado|edificio|torre|azotea|balc[oó]n)|acantilado de|edificio de|torre de|altura de)/i, DIST) ?? (drop ? first(c.text, DIST) : undefined);
      const v0 = drop ? c.get("v0", "Velocidad inicial v₀", "m/s", 0, 0) : c.get("v0", "Velocidad inicial v₀", "m/s", first(c.text, SPEED), 20);
      const theta = drop ? -90 : up ? 90 : c.get("theta", "Ángulo de lanzamiento θ", "°", first(c.text, ANG), 45);
      const y0 = c.get("y0", "Altura inicial y₀", "m", y0f, 0);
      const phi = c.ov.phi ?? 0;
      const gg = c.ov.g ?? g;
      const b = tiro({ v0, theta, phi, y0, g: gg });
      const th = theta * RAD;
      const vx0 = v0 * Math.cos(th),
        vy0 = v0 * Math.sin(th);
      const T = (vy0 + Math.sqrt(sq(vy0) + 2 * gg * y0)) / gg;
      const H = y0 + (vy0 > 0 ? sq(vy0) / (2 * gg) : 0);
      const vy1 = vy0 - gg * T;
      return {
        title: drop ? "Caída libre" : up ? "Tiro vertical" : "Tiro parabólico",
        domain: "cinematica",
        summary: "Movimiento con aceleración constante a = (0, −g): uniforme en el eje horizontal y uniformemente acelerado en el vertical.",
        steps: [
          { title: "Sistema de referencia y modelo", text: `Se toma el eje x horizontal, el eje y vertical hacia arriba y el origen en el suelo, bajo el punto de lanzamiento. Se desprecia el rozamiento del aire, de modo que la única aceleración es la de la gravedad, g = ${fmt(gg)} m/s², dirigida hacia abajo.`, eq: ["aₓ = 0 ;  a_y = −g"] },
          { title: "Descomposición de la velocidad inicial", text: "La velocidad inicial se proyecta sobre los ejes con el ángulo de lanzamiento medido desde la horizontal.", eq: [`v₀x = v₀·cos θ = ${fmt(v0)}·cos(${fmt(theta)}°) = ${fmt(vx0)} m/s`, `v₀y = v₀·sen θ = ${fmt(v0)}·sen(${fmt(theta)}°) = ${fmt(vy0)} m/s`] },
          { title: "Ecuaciones del movimiento", text: "Se aplican MRU en x y MRUA en y, con las condiciones iniciales dadas.", eq: [`x(t) = ${fmt(vx0)}·t`, `y(t) = ${fmt(y0)} + ${fmt(vy0)}·t − ½·${fmt(gg)}·t²`, `vx(t) = ${fmt(vx0)} m/s ;  vy(t) = ${fmt(vy0)} − ${fmt(gg)}·t`] },
          { title: "Tiempo de vuelo", text: "El proyectil llega al suelo cuando y(T) = 0. Resulta una ecuación de segundo grado en T y se toma la raíz positiva.", eq: [`½·g·T² − v₀y·T − y₀ = 0`, `T = [v₀y + √(v₀y² + 2·g·y₀)] / g = [${fmt(vy0)} + √(${fmt(sq(vy0))} + ${fmt(2 * gg * y0)})] / ${fmt(gg)} = ${fmt(T)} s`] },
          { title: "Alcance horizontal", text: "Durante el tiempo de vuelo la velocidad horizontal es constante.", eq: [`x_max = v₀x·T = ${fmt(vx0)}·${fmt(T)} = ${fmt(vx0 * T)} m`] },
          { title: "Altura máxima", text: "En el punto más alto la velocidad vertical se anula: v_y = v₀y − g·t = 0.", eq: [`t_sub = v₀y / g = ${fmt(Math.max(vy0, 0) / gg)} s`, `y_max = y₀ + v₀y² / (2·g) = ${fmt(H)} m`] },
          { title: "Velocidad de impacto", text: "Se evalúan las componentes en t = T y se compone el módulo.", eq: [`v_y(T) = ${fmt(vy0)} − ${fmt(gg)}·${fmt(T)} = ${fmt(vy1)} m/s`, `|v| = √(vx² + vy²) = ${fmt(Math.hypot(vx0, vy1))} m/s`] },
        ],
        result: [
          { label: "Tiempo de vuelo", value: `${fmt(T)} s` },
          { label: "Alcance horizontal", value: `${fmt(vx0 * T)} m` },
          { label: "Altura máxima", value: `${fmt(H)} m` },
          { label: "Velocidad de impacto", value: `${fmt(Math.hypot(vx0, vy1))} m/s` },
        ],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Cinemática: encuentro / persecución ---------------- */
  {
    id: "encuentro",
    score: (t) => kw(t, [/encuentr|alcanza|persigu|persecuci|se cruzan|adelant|sale|parte del reposo/i, /acelera|aceleraci[oó]n/i, /velocidad constante|m\/s|km\/h/i]) * 2 - 1,
    run: (c) => {
      const speeds = allQty(c.text, SPEED);
      const accs = allQty(c.text, ACC);
      const dists = allQty(c.text, DIST);
      const rest = c.has(/reposo|parte del/i);
      const vA = c.get("vA", "Velocidad constante de A (v_A)", "m/s", speeds[0], 15);
      const aB = c.get("aB", "Aceleración de B (a_B)", "m/s²", accs[0], 3);
      const v0B = c.get("v0B", "Velocidad inicial de B", "m/s", rest ? 0 : speeds[1], 0);
      const x0A = c.get("x0A", "Posición inicial de A (ventaja sobre B)", "m", dists[0], 40);
      const xB0 = c.get("xB0", "Posición inicial de B", "m", undefined, 0);
      const t0 = c.get("t0", "Instante de salida de B (t₀)", "s", after(c.text, /(despu[eé]s de|tras|m[aá]s tarde|retraso)/i, TIME), 0);
      const b = encuentro({ vA, x0A, xB0, aB, v0B, t0 });
      // ½·aB·τ² + (v0B − vA)·τ + (xB0 − x0A − vA·t0) = 0 con τ = t − t0
      const qa = aB / 2,
        qb = v0B - vA,
        qc = xB0 - x0A - vA * t0;
      let tau: number[] = [];
      const disc = sq(qb) - 4 * qa * qc;
      if (Math.abs(qa) < 1e-12) tau = Math.abs(qb) > 1e-12 ? [-qc / qb] : [];
      else if (disc >= 0) tau = [(-qb - Math.sqrt(disc)) / (2 * qa), (-qb + Math.sqrt(disc)) / (2 * qa)].sort((x, y) => x - y);
      const valid = tau.filter((x) => x >= -1e-9);
      const te = valid.length ? t0 + valid[0] : NaN;
      const xe = x0A + vA * te;
      return {
        title: "Encuentro / persecución (MRU y MRUA)",
        domain: "cinematica",
        summary: "El encuentro ocurre cuando las posiciones de ambos móviles coinciden en el mismo instante: x_A(t) = x_B(t).",
        steps: [
          { title: "Modelo de cada móvil", text: "A se mueve con velocidad constante (MRU) y B parte con aceleración constante (MRUA) desde su posición inicial en el instante t₀. Se usa un único eje x positivo en el sentido del movimiento y un único reloj.", eq: [`x_A(t) = x₀A + v_A·t = ${fmt(x0A)} + ${fmt(vA)}·t`, `x_B(t) = x₀B + v₀B·(t − t₀) + ½·a_B·(t − t₀)² = ${fmt(xB0)} + ${fmt(v0B)}·(t − ${fmt(t0)}) + ½·${fmt(aB)}·(t − ${fmt(t0)})²   (t ≥ t₀)`] },
          { title: "Condición de encuentro", text: "Se igualan las posiciones. Con τ = t − t₀ se obtiene una ecuación de segundo grado en τ.", eq: [`½·a_B·τ² + (v₀B − v_A)·τ + (x₀B − x₀A − v_A·t₀) = 0`, `${fmt(qa)}·τ² + ${fmt(qb)}·τ + ${fmt(qc)} = 0`] },
          { title: "Resolución", text: Number.isFinite(te) ? "Se calcula el discriminante y se toma la menor raíz con τ ≥ 0, es decir, el primer instante en que B alcanza a A." : "El discriminante es negativo o no hay raíz con τ ≥ 0: con estos datos los móviles no se encuentran.", eq: Math.abs(qa) < 1e-12 ? [`τ = −(${fmt(qc)}) / (${fmt(qb)})`] : [`Δ = b² − 4·a·c = ${fmt(disc)}`, ...(disc >= 0 ? [`τ = (−b ± √Δ) / (2·a) = ${valid.map((x) => fmt(x)).join(" s ; ")} s`] : [])] },
          ...(Number.isFinite(te)
            ? [
                { title: "Instante y lugar del encuentro", text: "El instante se obtiene sumando t₀ a τ y la posición se evalúa en la ecuación de cualquiera de los dos móviles.", eq: [`t = t₀ + τ = ${fmt(te)} s`, `x = x₀A + v_A·t = ${fmt(xe)} m`, `v_B(t) = v₀B + a_B·τ = ${fmt(v0B + aB * (te - t0))} m/s`] },
              ]
            : []),
        ],
        result: Number.isFinite(te) ? [{ label: "Instante de encuentro", value: `${fmt(te)} s` }, { label: "Posición del encuentro", value: `${fmt(xe)} m` }, { label: "Velocidad de B en el encuentro", value: `${fmt(v0B + aB * (te - t0))} m/s` }] : [{ label: "Resultado", value: "No hay encuentro" }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Dinámica: plano inclinado ---------------- */
  {
    id: "plano",
    score: (t) => kw(t, [/inclinad|rampa|plano inclinado/i]) * 3 + kw(t, [/rozamiento|fricci[oó]n|coeficiente/i, /bloque|cuerpo|caja/i]) - (/rueda|rod[ae]|esfera|aro|cilindro/i.test(t) ? 3 : 0),
    run: (c) => {
      const m = c.get("m", "Masa m", "kg", first(c.text, MASS), 5);
      const alpha = c.get("alpha", "Ángulo del plano α", "°", first(c.text, ANG), 30);
      const generic = coef(c.text, /coeficiente de rozamiento(?: din[aá]mico| cin[eé]tico| est[aá]tico)?(?: es| de|=|:)?/i) ?? coef(c.text, /μ\s*=?/i);
      const mus = c.get("mus", "Coeficiente estático μ_e", "", coef(c.text, /est[aá]tico[^0-9]{0,25}/i) ?? generic, 0.35);
      const mukRaw = c.get("muk", "Coeficiente cinético μ_c", "", coef(c.text, /(?:cin[eé]tico|din[aá]mico)[^0-9]{0,25}/i) ?? generic, 0.25);
      const muk = Math.min(mukRaw, mus);
      const up = c.has(/sube|hacia arriba|lanza/i);
      const v0 = c.get("v0", "Velocidad inicial hacia arriba", "m/s", up ? first(c.text, SPEED) : undefined, 0);
      const d = after(c.text, /(recorre|desliza|distancia|longitud)/i, DIST);
      const a = alpha * RAD;
      const N = m * g * Math.cos(a),
        Pp = m * g * Math.sin(a),
        fk = muk * N;
      const slide = Math.tan(a) > mus;
      const a2 = g * (Math.sin(a) - muk * Math.cos(a));
      const a1 = g * (Math.sin(a) + muk * Math.cos(a));
      const b = plano({ m, alpha, mus, muk, v0, s0: 8 });
      return {
        title: "Plano inclinado con rozamiento",
        domain: "dinamica",
        summary: "Se aplica la segunda ley de Newton a lo largo del plano y en la dirección perpendicular, con rozamiento estático o cinético según el caso.",
        steps: [
          { title: "Diagrama de cuerpo libre", text: "Sobre el bloque actúan el peso P (vertical hacia abajo), la normal N (perpendicular al plano) y el rozamiento f (paralelo al plano y opuesto al movimiento o a la tendencia a moverse). Se eligen ejes paralelo y perpendicular al plano.", eq: [`P = m·g = ${fmt(m)}·${fmt(g)} = ${fmt(m * g)} N`] },
          { title: "Componentes del peso", text: "El peso se descompone en una componente paralela al plano, que tiende a hacer bajar el bloque, y otra perpendicular.", eq: [`P∥ = m·g·sen α = ${fmt(Pp)} N`, `P⊥ = m·g·cos α = ${fmt(N)} N`] },
          { title: "Equilibrio perpendicular al plano", text: "No hay movimiento en la dirección perpendicular, luego la suma de fuerzas en ese eje es nula.", eq: [`N − P⊥ = 0  →  N = m·g·cos α = ${fmt(N)} N`] },
          { title: "¿Desliza el bloque?", text: "Se compara la componente paralela del peso con el rozamiento estático máximo, μ_e·N. Es equivalente a comparar tan α con μ_e.", eq: [`μ_e·N = ${fmt(mus * N)} N  ${mus * N >= Pp ? "≥" : "<"}  P∥ = ${fmt(Pp)} N`, `tan α = ${fmt(Math.tan(a))}  ${slide ? ">" : "≤"}  μ_e = ${fmt(mus)}`] },
          slide
            ? { title: "Dinámica del deslizamiento", text: `Al deslizar actúa el rozamiento cinético f_c = μ_c·N dirigido hacia arriba del plano. La segunda ley de Newton en la dirección del plano da la aceleración.${v0 > 0 ? " Durante la subida, el rozamiento y la componente del peso apuntan ambos hacia abajo." : ""}`, eq: [`f_c = μ_c·N = ${fmt(fk)} N`, `m·a = m·g·sen α − μ_c·m·g·cos α`, `a = g·(sen α − μ_c·cos α) = ${fmt(a2)} m/s²`, ...(v0 > 0 ? [`Subida: a = −g·(sen α + μ_c·cos α) = ${fmt(-a1)} m/s² ; distancia = v₀²/(2·|a|) = ${fmt(sq(v0) / (2 * a1))} m`] : []), ...(d ? [`v = √(2·a·d) = ${fmt(Math.sqrt(2 * a2 * d))} m/s`] : [])] }
            : { title: "Equilibrio estático", text: "El rozamiento estático necesario para mantener el bloque en reposo es igual a la componente paralela del peso, y es menor que su valor máximo.", eq: [`f_e = P∥ = ${fmt(Pp)} N  ≤  μ_e·N = ${fmt(mus * N)} N`, "a = 0"] },
        ],
        result: [
          { label: "Normal N", value: `${fmt(N)} N` },
          { label: "Componente paralela del peso", value: `${fmt(Pp)} N` },
          { label: slide ? "Aceleración de bajada" : "Aceleración", value: `${fmt(slide ? a2 : 0)} m/s²` },
          { label: "Estado", value: slide ? "Desliza hacia abajo" : "En equilibrio estático" },
        ],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Dinámica: Atwood ---------------- */
  {
    id: "atwood",
    score: (t) => kw(t, [/polea|atwood/i, /cuerda|cuelgan|colgad/i]) * 2,
    run: (c) => {
      const ms = allQty(c.text, MASS);
      const m1 = c.get("m1", "Masa m₁", "kg", ms[0], 3);
      const m2 = c.get("m2", "Masa m₂", "kg", ms[1], 5);
      const b = atwood({ m1, m2 });
      const a = ((m2 - m1) * g) / (m1 + m2),
        T = (2 * m1 * m2 * g) / (m1 + m2);
      return {
        title: "Máquina de Atwood",
        domain: "dinamica",
        summary: "Cuerda ideal e inextensible sobre una polea sin masa ni rozamiento: ambas masas tienen la misma aceleración en módulo y la misma tensión.",
        steps: [
          { title: "Diagrama de cuerpo libre", text: "Cada masa soporta su peso y la tensión de la cuerda. Se toma como sentido positivo, para cada masa, el de su movimiento (m₂ baja, m₁ sube) suponiendo m₂ > m₁.", eq: [`P₁ = m₁·g = ${fmt(m1 * g)} N ;  P₂ = m₂·g = ${fmt(m2 * g)} N`] },
          { title: "Segunda ley de Newton para cada masa", text: "Al ser la cuerda inextensible y la polea ideal, la aceleración es común y la tensión es la misma a ambos lados.", eq: ["m₁:  T − m₁·g = m₁·a", "m₂:  m₂·g − T = m₂·a"] },
          { title: "Resolución del sistema", text: "Sumando ambas ecuaciones se elimina la tensión y se despeja la aceleración; después se sustituye para obtener T.", eq: [`a = (m₂ − m₁)·g / (m₁ + m₂) = ${fmt(a)} m/s²`, `T = 2·m₁·m₂·g / (m₁ + m₂) = ${fmt(T)} N`] },
          { title: "Comprobación", text: "Se verifica en cada masa que la fuerza neta es igual a m·a.", eq: [`T − m₁·g = ${fmt(T - m1 * g)} N = m₁·a = ${fmt(m1 * a)} N`] },
        ],
        result: [{ label: "Aceleración", value: `${fmt(a)} m/s²` }, { label: "Tensión", value: `${fmt(T)} N` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Dinámica: colisiones ---------------- */
  {
    id: "colision",
    score: (t) => kw(t, [/colisi|choque|choca|impacta|se quedan unidos|se pegan|el[aá]stic/i]) * 3,
    run: (c) => {
      const ms = allQty(c.text, MASS);
      const vs = allQty(c.text, SPEED);
      const unidos = c.has(/unidos|se pegan|perfectamente inel[aá]stic|pl[aá]stic/i);
      const elastic = c.has(/el[aá]stic/i) && !c.has(/inel[aá]stic/i);
      const eFound = coef(c.text, /(?:restituci[oó]n|\be)\s*(?:=|vale|es|de)?\s*/i);
      const m1 = c.get("m1", "Masa m₁", "kg", ms[0], 2);
      const m2 = c.get("m2", "Masa m₂", "kg", ms[1], 3);
      const v1 = c.get("v1", "Velocidad v₁", "m/s", vs[0], 4);
      const opposing = c.has(/sentido contrario|sentido opuesto|uno contra otro|se acercan/i);
      const v2 = c.get("v2", "Velocidad v₂", "m/s", vs[1] !== undefined ? (opposing ? -Math.abs(vs[1]) : vs[1]) : undefined, 0);
      const e = c.get("e", "Coeficiente de restitución e", "", unidos ? 0 : elastic ? 1 : eFound, 0.5);
      const b = colision({ m1, m2, v1, v2, e });
      const M = m1 + m2;
      const v1f = (m1 * v1 + m2 * v2 + m2 * e * (v2 - v1)) / M;
      const v2f = (m1 * v1 + m2 * v2 + m1 * e * (v1 - v2)) / M;
      const K0 = 0.5 * m1 * sq(v1) + 0.5 * m2 * sq(v2),
        Kf = 0.5 * m1 * sq(v1f) + 0.5 * m2 * sq(v2f);
      return {
        title: "Colisión unidimensional",
        domain: "dinamica",
        summary: "En el choque las fuerzas externas son despreciables frente a las internas: se conserva el momento lineal; la energía cinética se conserva solo si e = 1.",
        steps: [
          { title: "Conservación del momento lineal", text: "Si la fuerza externa neta sobre el sistema es nula, el momento total antes y después del choque es el mismo. Se toma positivo el sentido de v₁.", eq: ["m₁·v₁ + m₂·v₂ = m₁·v₁f + m₂·v₂f", `${fmt(m1)}·${fmt(v1)} + ${fmt(m2)}·${fmt(v2)} = ${fmt(m1 * v1 + m2 * v2)} kg·m/s`] },
          { title: "Coeficiente de restitución", text: "Relaciona la velocidad relativa de separación con la de acercamiento: e = 1 en choque elástico, 0 < e < 1 inelástico y e = 0 plástico (los cuerpos quedan unidos).", eq: ["e = −(v₂f − v₁f) / (v₂i − v₁i)  →  v₂f − v₁f = −e·(v₂ − v₁)"] },
          { title: "Resolución", text: "Se resuelve el sistema de las dos ecuaciones anteriores para las velocidades finales.", eq: [`v₁f = [m₁·v₁ + m₂·v₂ + m₂·e·(v₂ − v₁)] / (m₁ + m₂) = ${fmt(v1f)} m/s`, `v₂f = [m₁·v₁ + m₂·v₂ + m₁·e·(v₁ − v₂)] / (m₁ + m₂) = ${fmt(v2f)} m/s`] },
          { title: "Balance de energía", text: "Se compara la energía cinética total antes y después; la diferencia es la energía disipada.", eq: [`K_antes = ${fmt(K0)} J ;  K_después = ${fmt(Kf)} J`, `ΔK = ${fmt(Kf - K0)} J`, `v_CM = (m₁·v₁ + m₂·v₂)/(m₁ + m₂) = ${fmt((m1 * v1 + m2 * v2) / M)} m/s (constante)`] },
        ],
        result: [{ label: "v₁ después", value: `${fmt(v1f)} m/s` }, { label: "v₂ después", value: `${fmt(v2f)} m/s` }, { label: "Energía disipada", value: `${fmt(K0 - Kf)} J` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Rotación: rodadura ---------------- */
  {
    id: "rodadura",
    score: (t) => kw(t, [/rueda|rodad|rueda sin deslizar|rodando|rueda\b|rueda|rueda|rod[ae]/i, /esfera|aro|disco|cilindro/i, /inclinad|rampa|plano|altura/i]) * 2,
    run: (c) => {
      const idx = c.has(/hueca/i) ? 3 : c.has(/esfera/i) ? 2 : c.has(/aro|anillo/i) ? 0 : 1;
      const cc = [1, 0.5, 0.4, 2 / 3][idx];
      const names = ["aro", "disco / cilindro macizo", "esfera maciza", "esfera hueca"];
      const alpha = c.get("alpha", "Ángulo del plano α", "°", first(c.text, ANG), 25);
      const h = after(c.text, /(altura|desciende|baja)/i, DIST);
      const m = c.get("m", "Masa m", "kg", first(c.text, MASS), 1);
      const b = rodadura({ alpha, m, cuerpo: idx });
      const a = (g * Math.sin(alpha * RAD)) / (1 + cc);
      const vf = h ? Math.sqrt((2 * g * h) / (1 + cc)) : NaN;
      return {
        title: `Rodadura sin deslizamiento (${names[idx]})`,
        domain: "rotacion",
        summary: "Al rodar sin deslizar, la energía potencial se reparte entre traslación y rotación; el rozamiento estático no disipa energía.",
        steps: [
          { title: "Condición de rodadura", text: "El punto de contacto está instantáneamente en reposo, por lo que la velocidad del centro de masas y la velocidad angular están ligadas.", eq: ["v_CM = ω·R ;  a_CM = α·R"] },
          { title: "Momento de inercia", text: `Para un ${names[idx]} respecto de su eje por el centro de masas:`, eq: [`I_CM = ${["M·R²", "½·M·R²", "⅖·M·R²", "⅔·M·R²"][idx]}  =  ${fmt(cc)}·M·R²`] },
          { title: "Ecuaciones de la dinámica", text: "Traslación del centro de masas y rotación respecto de él, con f el rozamiento estático.", eq: ["M·g·sen α − f = M·a", "f·R = I_CM·α = I_CM·a/R"] },
          { title: "Aceleración", text: "Se elimina f y se despeja a.", eq: [`a = g·sen α / (1 + I_CM/(M·R²)) = ${fmt(g)}·sen(${fmt(alpha)}°) / (1 + ${fmt(cc)}) = ${fmt(a)} m/s²`] },
          { title: "Energía (alternativa)", text: "Con conservación de la energía: M·g·h = ½·M·v² + ½·I_CM·ω².", eq: ["v = √(2·g·h / (1 + I_CM/(M·R²)))", ...(h ? [`v = √(2·${fmt(g)}·${fmt(h)} / (1 + ${fmt(cc)})) = ${fmt(vf)} m/s`] : ["(no se indica la altura: se compara solo la aceleración)"])] },
        ],
        result: [{ label: "Aceleración del centro de masas", value: `${fmt(a)} m/s²` }, ...(h ? [{ label: "Velocidad al final", value: `${fmt(vf)} m/s` }] : []), { label: "Comparación", value: "esfera maciza > disco > esfera hueca > aro" }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Gravitación ---------------- */
  {
    id: "gravitacion",
    score: (t) => kw(t, [/sat[eé]lite|[oó]rbita|orbital|kepler|planeta|escape|gravitaci|luna|marte/i]) * 3,
    run: (c) => {
      const planets: { re: RegExp; n: string; GM: number; R: number }[] = [
        { re: /luna/i, n: "la Luna", GM: 4.905e12, R: 1.737e6 },
        { re: /marte/i, n: "Marte", GM: 4.283e13, R: 3.39e6 },
        { re: /j[uú]piter/i, n: "Júpiter", GM: 1.267e17, R: 6.9911e7 },
        { re: /\bsol\b/i, n: "el Sol", GM: 1.327e20, R: 6.957e8 },
      ];
      const pl = planets.find((p) => p.re.test(c.text)) ?? { n: "la Tierra", GM: 3.986e14, R: 6.371e6 };
      const GM = pl.GM;
      const Rp = pl.R;
      const escapeQ = c.has(/escape/i);
      const hf = after(c.text, /(altura|altitud)/i, DIST);
      const rf = after(c.text, /radio (?:orbital|de la [oó]rbita)|[oó]rbita (?:de|a) /i, DIST);
      const r = c.get("r", "Radio de la órbita r", "m", rf ?? (hf !== undefined ? Rp + hf : undefined), escapeQ ? Rp : Rp + 400e3);
      const m = c.get("msat", "Masa del satélite m", "kg", first(c.text, MASS), 1000);
      const vorb = Math.sqrt(GM / r),
        T = 2 * Math.PI * Math.sqrt(r ** 3 / GM),
        vesc = Math.sqrt(2 * GM / r),
        E = (-GM * m) / (2 * r);
      const Mf = GM / 3.986e14;
      const rMm = r / 1e6;
      const b = escapeQ ? escape_({ r0: rMm, ratio: 1.414, Mf, Rp: Rp / 1e6 }) : orbita({ a: rMm, e: 0, Mf, Rp: Rp / 1e6 });
      return {
        title: escapeQ ? "Velocidad de escape" : "Órbita circular y energía orbital",
        domain: "gravitacion",
        summary: `Campo gravitatorio de ${pl.n} (GM = ${fmt(GM)} m³/s²), tratado como masa puntual.`,
        steps: escapeQ
          ? [
              { title: "Condición de escape", text: "El cuerpo escapa si su energía mecánica total es mayor o igual que cero (referencia U = 0 en el infinito). El caso límite es E = 0.", eq: ["E = ½·m·v² − G·M·m / r = 0"] },
              { title: "Despeje de la velocidad", text: "Se divide entre m y se despeja v.", eq: ["v_esc = √(2·G·M / r)", `v_esc = √(2·${fmt(GM)} / ${fmt(r)}) = ${fmt(vesc)} m/s`] },
              { title: "Relación con la órbita circular", text: "A la misma distancia, la velocidad de escape es √2 veces la velocidad orbital circular.", eq: [`v_orb = √(G·M/r) = ${fmt(vorb)} m/s ;  v_esc/v_orb = ${fmt(vesc / vorb)}`] },
            ]
          : [
              { title: "Equilibrio centrípeto", text: "En una órbita circular la fuerza gravitatoria actúa como fuerza centrípeta.", eq: ["G·M·m / r² = m·v² / r"] },
              { title: "Velocidad orbital", text: "Se despeja v: no depende de la masa del satélite.", eq: [`v_orb = √(G·M / r) = √(${fmt(GM)} / ${fmt(r)}) = ${fmt(vorb)} m/s`] },
              { title: "Periodo (tercera ley de Kepler)", text: "El periodo es la longitud de la órbita dividida por la velocidad.", eq: ["T = 2π·r / v_orb = 2π·√(r³ / (G·M))", `T = ${fmt(T)} s = ${fmt(T / 60)} min`] },
              { title: "Energía mecánica", text: "La energía cinética vale la mitad del valor absoluto de la potencial, así que la energía total es negativa (órbita ligada).", eq: ["K = ½·G·M·m / r ;  U = −G·M·m / r", `E = K + U = −G·M·m / (2r) = ${fmt(E)} J`] },
              { title: "Velocidad de escape a esa distancia", text: "Para comparar, la velocidad de escape en el mismo radio es:", eq: [`v_esc = √(2·G·M / r) = ${fmt(vesc)} m/s`] },
            ],
        result: escapeQ ? [{ label: "Velocidad de escape", value: `${fmt(vesc)} m/s` }, { label: "Velocidad orbital circular", value: `${fmt(vorb)} m/s` }] : [{ label: "Velocidad orbital", value: `${fmt(vorb)} m/s` }, { label: "Periodo", value: `${fmt(T)} s` }, { label: "Energía mecánica", value: `${fmt(E)} J` }, { label: "Velocidad de escape", value: `${fmt(vesc)} m/s` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Electromagnetismo: Lorentz ---------------- */
  {
    id: "lorentz",
    score: (t) => (/magn[eé]tic|lorentz|ciclotr/i.test(t) && !/espira|flujo|fem\b|induc/i.test(t) ? 2 + kw(t, [/prot[oó]n|electr[oó]n|part[ií]cula|\bcarga|\bi[oó]n\b/i, /velocidad|m\/s|km\/s/i]) * 2 : 0),
    run: (c) => {
      const part = c.has(/electr[oó]n/i) ? 1 : c.has(/alfa|α/i) ? 2 : 0;
      const props = [
        { n: "protón", q: Q_E, m: 1.6726e-27 },
        { n: "electrón", q: Q_E, m: 9.109e-31 },
        { n: "partícula α", q: 2 * Q_E, m: 6.6447e-27 },
      ][part];
      const v = c.get("v0m", "Velocidad v", "m/s", first(c.text, SPEED), 1e6);
      const Bt = c.get("Bt", "Campo magnético B", "T", first(c.text, BF), 0.1);
      const gam = c.get("gam", "Ángulo entre v y B", "°", after(c.text, /[aá]ngulo/i, ANG), 90);
      const E = c.get("Efield", "Campo eléctrico E", "V/m", first(c.text, EFLD), 0);
      const g_ = gam * RAD;
      const vperp = v * Math.sin(g_),
        vpar = v * Math.cos(g_);
      const R_ = (props.m * vperp) / (props.q * Bt);
      const wc = (props.q * Bt) / props.m;
      const Tc = (2 * Math.PI) / wc;
      const b = lorentz({ part, v0: v / 1e6, gam, B: Bt * 1e3, Ex: E / 1e3, Ey: 0 });
      return {
        title: `Movimiento de un ${props.n} en un campo magnético`,
        domain: "electromagnetismo",
        summary: "La fuerza magnética es perpendicular a la velocidad: no realiza trabajo y solo curva la trayectoria (circular o helicoidal).",
        steps: [
          { title: "Fuerza de Lorentz", text: "Sobre una carga en movimiento actúa la fuerza F = q·(E + v × B). Con E = 0 solo queda la parte magnética, cuyo módulo es:", eq: [`F = q·v·B·sen γ = ${fmt(props.q)}·${fmt(v)}·${fmt(Bt)}·sen(${fmt(gam)}°) = ${fmt(props.q * v * Bt * Math.sin(g_))} N`] },
          { title: "Descomposición de la velocidad", text: "La componente perpendicular a B produce el giro; la paralela no sufre fuerza y se mantiene constante.", eq: [`v⊥ = v·sen γ = ${fmt(vperp)} m/s ;  v∥ = v·cos γ = ${fmt(vpar)} m/s`] },
          { title: "Radio de giro", text: "Se iguala la fuerza magnética a la fuerza centrípeta: q·v⊥·B = m·v⊥² / R.", eq: [`R = m·v⊥ / (|q|·B) = ${fmt(R_)} m`] },
          { title: "Frecuencia y periodo ciclotrón", text: "Son independientes de la velocidad.", eq: [`ω_c = |q|·B / m = ${fmt(wc)} rad/s`, `T = 2π / ω_c = ${fmt(Tc)} s`] },
          { title: "Trayectoria", text: vpar === 0 || Math.abs(vpar) < 1e-9 * v ? "Como v∥ = 0, la trayectoria es una circunferencia." : "Como v∥ ≠ 0, la trayectoria es una hélice de paso:", eq: [`p = v∥·T = ${fmt(vpar * Tc)} m`, ...(E !== 0 ? [`Selector de velocidades: con E ⟂ B la carga no se desvía si v = E/B = ${fmt(E / Bt)} m/s`] : [])] },
        ],
        result: [{ label: "Radio", value: `${fmt(R_)} m` }, { label: "Periodo", value: `${fmt(Tc)} s` }, { label: "Paso de la hélice", value: `${fmt(vpar * Tc)} m` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Electromagnetismo: Coulomb ---------------- */
  {
    id: "coulomb",
    score: (t) => kw(t, [/coulomb|campo el[eé]ctrico|potencial el[eé]ctrico|cargas?/i, /μC|µC|nC|mC/i]) * 2 - (/magn[eé]tico|espira|flujo/i.test(t) ? 3 : 0),
    run: (c) => {
      const qs = allQty(c.text, CHG);
      const q1 = c.get("q1c", "Carga q₁", "C", qs[0], 4e-6);
      const q2 = c.get("q2c", "Carga q₂", "C", qs[1], -4e-6);
      const d = c.get("d", "Distancia d", "m", first(c.text, DIST), 5);
      const F = (K_E * Math.abs(q1 * q2)) / (d * d);
      const Em = (K_E * (q1 + q2 * 1)) / ((d / 2) ** 2) * 1; // campo en el punto medio (módulo con signos según eje)
      const Eaxis = (K_E * q1) / (d / 2) ** 2 - (K_E * q2) / (d / 2) ** 2; // componente x en el punto medio (q1 en -d/2, q2 en +d/2)
      const Vm = (K_E * (q1 + q2)) / (d / 2);
      const U = (K_E * q1 * q2) / d;
      void Em;
      const dv = Math.min(Math.max(d, 2), 10);
      const b = coulomb({ q1: q1 * 1e6, q2: q2 * 1e6, d: dv, q0: 1, m0: 5, zs: 2.5 });
      return {
        title: "Ley de Coulomb, campo y potencial",
        domain: "electromagnetismo",
        summary: "Interacción electrostática entre cargas puntuales en el vacío y principio de superposición.",
        steps: [
          { title: "Fuerza de Coulomb", text: `El módulo de la fuerza es proporcional al producto de las cargas e inversamente proporcional al cuadrado de la distancia. Las cargas son de ${q1 * q2 > 0 ? "igual signo: la fuerza es repulsiva" : "signo contrario: la fuerza es atractiva"}.`, eq: [`F = k_e·|q₁·q₂| / d² = 8,988×10⁹·${fmt(Math.abs(q1 * q2))} / ${fmt(d * d)} = ${fmt(F)} N`] },
          { title: "Campo eléctrico en el punto medio", text: "Se suman vectorialmente los campos de cada carga (superposición). Se toma el eje x desde q₁ hacia q₂.", eq: [`E = k_e·q₁/(d/2)² − k_e·q₂/(d/2)² = ${fmt(Eaxis)} N/C  (componente x)`] },
          { title: "Potencial eléctrico en el punto medio", text: "El potencial es un escalar: se suman los de cada carga con su signo (V = 0 en el infinito).", eq: [`V = k_e·(q₁ + q₂) / (d/2) = ${fmt(Vm)} V`] },
          { title: "Energía potencial del par", text: "Trabajo necesario para formar la configuración desde el infinito.", eq: [`U = k_e·q₁·q₂ / d = ${fmt(U)} J`] },
        ],
        result: [{ label: "Fuerza entre las cargas", value: `${fmt(F)} N` }, { label: "Campo en el punto medio", value: `${fmt(Eaxis)} N/C` }, { label: "Potencial en el punto medio", value: `${fmt(Vm)} V` }, { label: "Energía potencial", value: `${fmt(U)} J` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Oscilaciones: MAS / péndulo ---------------- */
  {
    id: "mas",
    score: (t) => kw(t, [/oscil|arm[oó]nico|periodo|per[ií]odo|frecuencia|p[eé]ndulo|\bMAS\b/i, /resorte|muelle|masa|p[eé]ndulo/i]) * 2 - (/ondas?|longitud de onda/i.test(t) ? 2 : 0) - (/comprime|rozamiento/i.test(t) ? 2 : 0),
    run: (c) => {
      if (c.has(/p[eé]ndulo/i)) {
        const L = c.get("L", "Longitud L", "m", after(c.text, /longitud/i, DIST) ?? first(c.text, DIST), 2);
        const th0 = c.get("th0", "Amplitud angular θ₀", "°", first(c.text, ANG), 10);
        const w0 = Math.sqrt(g / L),
          T0 = (2 * Math.PI) / w0;
        const b = pendulo({ L, th0 });
        return {
          title: "Péndulo simple",
          domain: "ondas_fluidos",
          summary: "Para pequeñas oscilaciones (sen θ ≈ θ) el péndulo simple es un oscilador armónico.",
          steps: [
            { title: "Ecuación del movimiento", text: "La componente tangencial del peso es la fuerza recuperadora. Para ángulos pequeños resulta proporcional a θ.", eq: ["m·L·θ'' = −m·g·sen θ ≈ −m·g·θ", "θ'' + (g/L)·θ = 0"] },
            { title: "Frecuencia angular y periodo", text: "Es la ecuación de un MAS con ω² = g/L; el periodo no depende de la masa ni de la amplitud (en el límite lineal).", eq: [`ω = √(g/L) = ${fmt(w0)} rad/s`, `T = 2π/ω = 2π·√(L/g) = ${fmt(T0)} s ;  f = ${fmt(1 / T0)} Hz`] },
            { title: "Velocidad máxima", text: "Por conservación de la energía mecánica, en el punto más bajo toda la energía es cinética.", eq: [`v_max = √(2·g·L·(1 − cos θ₀)) = ${fmt(Math.sqrt(2 * g * L * (1 - Math.cos(th0 * RAD))))} m/s`] },
          ],
          result: [{ label: "Periodo", value: `${fmt(T0)} s` }, { label: "Frecuencia", value: `${fmt(1 / T0)} Hz` }],
          scene: b.scene,
        };
      }
      const k = c.get("k", "Constante del resorte k", "N/m", first(c.text, KSPR), 20);
      const m = c.get("m", "Masa m", "kg", first(c.text, MASS), 2);
      const A = c.get("A", "Amplitud A", "m", after(c.text, /amplitud|estira|comprime|separa/i, DIST) ?? first(c.text, DIST), 1);
      const phi = c.get("phi", "Fase inicial φ₀", "°", undefined, 0);
      const w = Math.sqrt(k / m),
        T = (2 * Math.PI) / w;
      const b = mas({ A, k, m, phi });
      return {
        title: "Movimiento armónico simple (masa-resorte)",
        domain: "ondas_fluidos",
        summary: "La fuerza recuperadora elástica F = −k·x produce un MAS con a = −ω²·x.",
        steps: [
          { title: "Ecuación del movimiento", text: "Segunda ley de Newton con la fuerza de Hooke.", eq: ["m·a = −k·x", "a = −(k/m)·x = −ω²·x"] },
          { title: "Frecuencia angular, periodo y frecuencia", text: "Se identifica ω² = k/m.", eq: [`ω = √(k/m) = √(${fmt(k)}/${fmt(m)}) = ${fmt(w)} rad/s`, `T = 2π/ω = ${fmt(T)} s ;  f = 1/T = ${fmt(1 / T)} Hz`] },
          { title: "Cinemática del MAS", text: "Se derivan sucesivamente la posición para obtener velocidad y aceleración.", eq: [`x(t) = A·cos(ω·t + φ₀) = ${fmt(A)}·cos(${fmt(w)}·t + ${fmt(phi * RAD)})`, `v_max = A·ω = ${fmt(A * w)} m/s ;  a_max = A·ω² = ${fmt(A * w * w)} m/s²`] },
          { title: "Energía", text: "La energía mecánica es constante y proporcional al cuadrado de la amplitud.", eq: [`E = ½·k·A² = ½·${fmt(k)}·${fmt(A)}² = ${fmt(0.5 * k * A * A)} J`] },
        ],
        result: [{ label: "Periodo", value: `${fmt(T)} s` }, { label: "Frecuencia", value: `${fmt(1 / T)} Hz` }, { label: "Velocidad máxima", value: `${fmt(A * w)} m/s` }, { label: "Energía total", value: `${fmt(0.5 * k * A * A)} J` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Termodinámica: carnot ---------------- */
  {
    id: "carnot",
    score: (t) => kw(t, [/carnot|m[aá]quina t[eé]rmica|rendimiento|foco|ciclo/i]) * 3,
    run: (c) => {
      const ts = temps(c.text).sort((a, b) => b - a);
      const Th = c.get("Th", "Temperatura del foco caliente T_h", "K", ts[0], 600);
      const Tc = c.get("Tc", "Temperatura del foco frío T_c", "K", ts[1], 300);
      const Qabs = c.get("Qabs", "Calor absorbido Q_abs", "J", first(c.text, ENERGY), 1000);
      const eta = 1 - Tc / Th;
      const b = carnot({ Th, Tc, V1: 4, rv: 2.5, cvf: 1.5 });
      return {
        title: "Máquina térmica y ciclo de Carnot",
        domain: "termodinamica",
        summary: "El segundo principio limita el rendimiento de cualquier máquina que opere entre dos focos; el máximo corresponde al ciclo reversible de Carnot.",
        steps: [
          { title: "Temperaturas en kelvin", text: "Las temperaturas deben estar en kelvin antes de calcular cocientes.", eq: [`T_h = ${fmt(Th)} K ;  T_c = ${fmt(Tc)} K`] },
          { title: "Rendimiento máximo", text: "El rendimiento de una máquina de Carnot solo depende de las temperaturas de los focos.", eq: [`η_Carnot = 1 − T_c / T_h = 1 − ${fmt(Tc)}/${fmt(Th)} = ${fmt(eta)} = ${fmt(eta * 100)} %`] },
          { title: "Trabajo y calor cedido", text: "Con el calor absorbido dado, el trabajo neto y el calor cedido salen de η = W/Q_abs = 1 − |Q_ced|/Q_abs.", eq: [`W = η·Q_abs = ${fmt(eta * Qabs)} J`, `|Q_ced| = Q_abs − W = ${fmt(Qabs - eta * Qabs)} J`] },
          { title: "Ciclo en el diagrama P–V", text: "Dos isotermas (A→B a T_h, C→D a T_c) y dos adiabáticas (B→C y D→A). El área interior es el trabajo neto." },
        ],
        result: [{ label: "Rendimiento de Carnot", value: `${fmt(eta * 100)} %` }, { label: "Trabajo neto", value: `${fmt(eta * Qabs)} J` }, { label: "Calor cedido", value: `${fmt(Qabs * (1 - eta))} J` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Termodinámica: gas ideal ---------------- */
  {
    id: "gas",
    score: (t) => kw(t, [/gas ideal|isob[aá]ric|is[oó]cor|isot[eé]rm|adiab[aá]tic|pist[oó]n|moles?|\bmol\b/i, /presi[oó]n|volumen|temperatura/i]) * 2,
    run: (c) => {
      const proc = c.has(/is[oó]cor/i) ? 1 : c.has(/isot[eé]rm/i) ? 2 : c.has(/adiab[aá]tic/i) ? 3 : 0;
      const cvf = c.has(/diat[oó]mic/i) ? 2.5 : 1.5;
      const n = c.get("n", "Cantidad de gas n", "mol", first(c.text, { mol: 1, moles: 1 }) ?? (/\bun mol\b/i.test(c.text) ? 1 : undefined), 1);
      const T1 = c.get("T1", "Temperatura inicial T₁", "K", temps(c.text)[0], 300);
      const Pg = first(c.text, PRES);
      const V1 = c.get("V1", "Volumen inicial V₁", "L", first(c.text, VOL) ?? (Pg ? (n * R_GAS * T1) / (Pg / 1000) : undefined), 10);
      const ratio = c.has(/duplic|el doble/i) ? 2 : c.has(/se triplica/i) ? 3 : c.has(/mitad/i) ? 0.5 : undefined;
      const V2f = after(c.text, /(hasta|final|llega a)/i, VOL);
      const r = c.get("r", "Razón final (V₂/V₁, o P₂/P₁ en isócoro)", "", V2f ? V2f / V1 : ratio, 2);
      const gamma = (cvf + 1) / cvf;
      const P1 = (n * R_GAS * T1) / V1;
      const b = gas({ proc, cvf, n, T1, V1, r });
      const names = ["isobárico", "isócoro", "isotermo", "adiabático reversible"];
      let V2 = V1, P2 = P1, T2 = T1, W = 0;
      if (proc === 0) { V2 = V1 * r; T2 = (P1 * V2) / (n * R_GAS); W = P1 * (V2 - V1); }
      else if (proc === 1) { P2 = P1 * r; T2 = (P2 * V1) / (n * R_GAS); }
      else if (proc === 2) { V2 = V1 * r; P2 = (n * R_GAS * T1) / V2; W = n * R_GAS * T1 * Math.log(r); }
      else { V2 = V1 * r; P2 = P1 * Math.pow(V1 / V2, gamma); T2 = (P2 * V2) / (n * R_GAS); W = (P1 * V1 - P2 * V2) / (gamma - 1); }
      const dU = n * cvf * R_GAS * (T2 - T1);
      const Q = dU + W;
      return {
        title: `Proceso ${names[proc]} de un gas ideal`,
        domain: "termodinamica",
        summary: "Se combinan la ecuación de estado, la ecuación del proceso y el primer principio. Convenio: W es el trabajo realizado POR el gas, de modo que ΔU = Q − W.",
        steps: [
          { title: "Estado inicial", text: "Se calcula la presión inicial con la ecuación del gas ideal (1 kPa·L = 1 J).", eq: [`P₁ = n·R·T₁ / V₁ = ${fmt(n)}·8,314·${fmt(T1)} / ${fmt(V1)} = ${fmt(P1)} kPa`] },
          { title: "Ecuación del proceso", text: ["Presión constante: V/T es constante.", "Volumen constante: P/T es constante.", "Temperatura constante: P·V es constante.", `Sin intercambio de calor y reversible: P·V^γ = cte y T·V^(γ−1) = cte, con γ = C_P/C_V = ${fmt(gamma, 3)}.`][proc], eq: [`Estado final:  P₂ = ${fmt(P2)} kPa ;  V₂ = ${fmt(V2)} L ;  T₂ = ${fmt(T2)} K`] },
          { title: "Trabajo realizado por el gas", text: "Es el área bajo la curva en el diagrama P–V.", eq: [["W = P·(V₂ − V₁)", "W = 0 (no hay variación de volumen)", "W = n·R·T·ln(V₂/V₁)", "W = (P₁V₁ − P₂V₂)/(γ − 1)"][proc], `W = ${fmt(W)} J`] },
          { title: "Variación de energía interna", text: `Depende solo de la variación de temperatura (C_V = ${cvf === 1.5 ? "3R/2, gas monoatómico" : "5R/2, gas diatómico"}).`, eq: [`ΔU = n·C_V·ΔT = ${fmt(dU)} J`] },
          { title: "Calor intercambiado", text: "Del primer principio ΔU = Q − W:", eq: [`Q = ΔU + W = ${fmt(dU)} + ${fmt(W)} = ${fmt(Q)} J`] },
        ],
        result: [{ label: "Estado final", value: `P₂ = ${fmt(P2)} kPa ; V₂ = ${fmt(V2)} L ; T₂ = ${fmt(T2)} K` }, { label: "W (por el gas)", value: `${fmt(W)} J` }, { label: "ΔU", value: `${fmt(dU)} J` }, { label: "Q", value: `${fmt(Q)} J` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Inducción: Faraday ---------------- */
  {
    id: "faraday",
    score: (t) => kw(t, [/faraday|flujo magn[eé]tico|fem|inducid|inducci[oó]n|lenz/i, /espira|bobina/i]) * 2,
    run: (c) => {
      const B = c.get("B", "Campo magnético B", "T", first(c.text, BF), 0.8);
      const areaF = first(c.text, AREA);
      const rad = after(c.text, /radio/i, DIST);
      const side = after(c.text, /lado/i, DIST) ?? (() => { const m = /(\d+(?:[.,]\d+)?)\s*m\s*de\s*lado/i.exec(c.text); return m ? parseFloat(m[1].replace(",", ".")) : undefined; })();
      const A = c.get("A", "Área de la espira A", "m²", areaF ?? (rad ? Math.PI * rad * rad : side ? side * side : undefined), 0.25);
      const N = c.get("N", "Número de espiras N", "", (() => { const m = /(\d+)\s*(?:espiras|vueltas)/i.exec(c.text); return m ? parseInt(m[1], 10) : undefined; })(), 20);
      const w = c.get("w", "Velocidad angular ω", "rad/s", first(c.text, ANGV), 2 * Math.PI * 0.5);
      const Rc = c.get("Rc", "Resistencia R", "Ω", first(c.text, OHM), 10);
      const em = N * B * A * w;
      const b = faraday({ B, a: Math.sqrt(A), N, f: w / (2 * Math.PI), Rc });
      return {
        title: "Inducción electromagnética (Faraday-Lenz)",
        domain: "electromagnetismo",
        summary: "Una variación del flujo magnético a través de un circuito induce una fem que se opone a la causa que la produce.",
        steps: [
          { title: "Flujo magnético", text: "Para un campo uniforme y una espira plana el flujo depende del ángulo entre B y la normal al área. Al girar con velocidad angular ω, ese ángulo es ω·t.", eq: [`Φ_B(t) = B·A·cos(ω·t) = ${fmt(B * A)}·cos(${fmt(w)}·t) Wb  (por espira)`] },
          { title: "Ley de Faraday-Lenz", text: "La fem inducida es menos la derivada del flujo total (N espiras).", eq: ["fem = −N·dΦ_B/dt = N·B·A·ω·sen(ω·t)"] },
          { title: "Valor máximo", text: "Se alcanza cuando sen(ω·t) = ±1.", eq: [`fem_max = N·B·A·ω = ${fmt(N)}·${fmt(B)}·${fmt(A)}·${fmt(w)} = ${fmt(em)} V`] },
          { title: "Corriente y potencia", text: "Con la ley de Ohm, I = fem/R; la potencia media disipada en un régimen alterno es la mitad del máximo.", eq: [`I_max = fem_max / R = ${fmt(em / Rc)} A`, `P_media = fem_max² / (2·R) = ${fmt((em * em) / (2 * Rc))} W`] },
        ],
        result: [{ label: "fem máxima", value: `${fmt(em)} V` }, { label: "Corriente máxima", value: `${fmt(em / Rc)} A` }, { label: "Potencia media", value: `${fmt((em * em) / (2 * Rc))} W` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Fluidos ---------------- */
  {
    id: "tuberia",
    score: (t) => kw(t, [/tuber[ií]a|caudal|bernoulli|continuidad|estrechamiento|garganta|fluido/i, /agua|sección|presi[oó]n/i]) * 2,
    run: (c) => {
      const rs = radii(c.text);
      const r1 = c.get("r1", "Radio de la sección 1 (r₁)", "m", rs[0], 0.5);
      const r2 = c.get("r2", "Radio de la sección 2 (r₂)", "m", rs[1], 0.2);
      const v1 = c.get("v1", "Velocidad v₁", "m/s", first(c.text, SPEED), 2);
      const P1 = c.get("P1", "Presión P₁", "kPa", (first(c.text, PRES) ?? NaN) / 1000, 200);
      const rho = c.get("rho", "Densidad ρ", "kg/m³", undefined, 1000);
      const b = tuberia({ r1, r2, v1, P1, rho });
      const r2e = Math.min(r2, r1 * 0.9);
      const v2 = v1 * sq(r1 / r2e);
      const P2 = P1 * 1000 + 0.5 * rho * (sq(v1) - sq(v2));
      return {
        title: "Continuidad y ecuación de Bernoulli",
        domain: "ondas_fluidos",
        summary: "Fluido ideal (incompresible, no viscoso) en régimen estacionario a lo largo de una línea de corriente.",
        steps: [
          { title: "Ecuación de continuidad", text: "El caudal es el mismo en todas las secciones.", eq: ["A₁·v₁ = A₂·v₂ = Q", `Q = π·r₁²·v₁ = ${fmt(Math.PI * r1 * r1 * v1)} m³/s`, `v₂ = v₁·(r₁/r₂)² = ${fmt(v2)} m/s`] },
          { title: "Ecuación de Bernoulli", text: "En una tubería horizontal no varía el término de altura, de modo que:", eq: ["P₁ + ½·ρ·v₁² = P₂ + ½·ρ·v₂²", `P₂ = P₁ + ½·ρ·(v₁² − v₂²) = ${fmt(P1 * 1000)} + ½·${fmt(rho)}·(${fmt(sq(v1))} − ${fmt(sq(v2))}) = ${fmt(P2)} Pa`] },
          { title: "Interpretación", text: "Donde la sección se estrecha la velocidad aumenta y la presión disminuye." + (P2 < 0 ? " Aquí P₂ resulta negativa: el modelo ideal deja de ser válido (cavitación)." : "") },
        ],
        result: [{ label: "Caudal", value: `${fmt(Math.PI * r1 * r1 * v1)} m³/s` }, { label: "Velocidad en la sección 2", value: `${fmt(v2)} m/s` }, { label: "Presión en la sección 2", value: `${fmt(P2 / 1000)} kPa` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Movimiento circular ---------------- */
  {
    id: "circular",
    score: (t) => kw(t, [/circular|rpm|rad\/s|vueltas|gira|giratorio|tiovivo|noria/i, /radio/i]) * 2 - (/p[eé]ndulo|sat[eé]lite|[oó]rbita|inclinad|campo magn/i.test(t) ? 4 : 0),
    run: (c) => {
      const Rr = c.get("R", "Radio R", "m", after(c.text, /radio/i, DIST) ?? first(c.text, DIST), 5);
      const rpmv = c.has(/rpm/i) ? first(c.text, { rpm: ANGV.rpm }) : undefined;
      const per = after(c.text, /(periodo|per[ií]odo)/i, TIME);
      const w0 = c.get("w0", "Velocidad angular inicial ω₀", "rad/s", rpmv ?? first(c.text, ANGV) ?? (per ? (2 * Math.PI) / per : undefined), 1);
      const al = c.get("al", "Aceleración angular α", "rad/s²", first(c.text, ANGACC), 0);
      const tm = c.get("tm", "Duración considerada", "s", after(c.text, /(durante|en|tras|al cabo de)/i, TIME), 10);
      const wf = w0 + al * tm,
        thf = w0 * tm + 0.5 * al * tm * tm;
      const b = circular({ R: Rr, w0, al, tm });
      return {
        title: al === 0 ? "Movimiento circular uniforme" : "Movimiento circular uniformemente acelerado",
        domain: "cinematica",
        summary: "Las magnitudes angulares y lineales se relacionan mediante el radio de la trayectoria.",
        steps: [
          { title: "Magnitudes angulares", text: "Se expresa la velocidad angular en rad/s y se obtienen el periodo y la frecuencia del movimiento inicial.", eq: [`ω₀ = ${fmt(w0)} rad/s ;  T = 2π/ω₀ = ${w0 !== 0 ? fmt((2 * Math.PI) / Math.abs(w0)) : "—"} s ;  f = ${fmt(Math.abs(w0) / (2 * Math.PI))} Hz`] },
          { title: "Relaciones lineales-angulares", text: "La velocidad lineal es tangente a la circunferencia; la aceleración normal apunta al centro.", eq: [`v = ω·R = ${fmt(w0 * Rr)} m/s`, `a_c = ω²·R = v²/R = ${fmt(w0 * w0 * Rr)} m/s²`, ...(al !== 0 ? [`a_t = α·R = ${fmt(al * Rr)} m/s²`] : [])] },
          ...(al !== 0 || tm
            ? [{ title: `Evolución en t = ${fmt(tm)} s`, text: "Con aceleración angular constante se aplican las ecuaciones del MCUA.", eq: [`ω(t) = ω₀ + α·t = ${fmt(wf)} rad/s`, `θ(t) = ω₀·t + ½·α·t² = ${fmt(thf)} rad = ${fmt(thf / (2 * Math.PI))} vueltas`, `v = ${fmt(wf * Rr)} m/s ;  a_c = ${fmt(wf * wf * Rr)} m/s²`] }]
            : []),
        ],
        result: [{ label: "Velocidad lineal final", value: `${fmt(wf * Rr)} m/s` }, { label: "Aceleración centrípeta final", value: `${fmt(wf * wf * Rr)} m/s²` }, { label: "Ángulo recorrido", value: `${fmt(thf)} rad` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Trabajo y energía ---------------- */
  {
    id: "trabajo",
    score: (t) => kw(t, [/trabajo|potencia|arrastra|empuja|tira de|fuerza de .{0,6}N/i, /fuerza|N\b/]) * 2 - (/inclinad|choc|colisi|gas|resorte/i.test(t) ? 3 : 0),
    run: (c) => {
      const m = c.get("m", "Masa m", "kg", first(c.text, MASS), 10);
      const F = c.get("F", "Fuerza F", "N", first(c.text, FORCE), 60);
      const phi = c.get("phi", "Ángulo φ de la fuerza con la horizontal", "°", first(c.text, ANG), 0);
      const mu = c.get("mu", "Coeficiente de rozamiento μ", "", coef(c.text, /(?:rozamiento|μ)[^0-9]{0,30}/i), 0.2);
      const d = after(c.text, /(recorre|desplaza|distancia|a lo largo de)/i, DIST) ?? first(c.text, DIST);
      const f = phi * RAD;
      const N = Math.max(m * g - F * Math.sin(f), 0);
      const a = Math.max(F * Math.cos(f) - mu * N, 0) / m;
      const fr = a > 0 ? mu * N : Math.min(F * Math.cos(f), mu * N);
      const dd = d ?? 0.5 * a * 36;
      const tm = a > 0 ? Math.sqrt((2 * dd) / a) : 6;
      const b = trabajo({ m, F, phi, mu, tm: Math.min(Math.max(tm, 1), 30) });
      const WF = F * Math.cos(f) * dd,
        Wf = -fr * dd;
      const v = Math.sqrt(2 * a * dd);
      return {
        title: "Trabajo, energía cinética y potencia",
        domain: "energia",
        summary: "El trabajo total de las fuerzas es igual a la variación de la energía cinética (teorema de las fuerzas vivas).",
        steps: [
          { title: "Fuerzas sobre el cuerpo", text: "Actúan la fuerza aplicada F, el peso P, la normal N y el rozamiento. La normal y el peso son perpendiculares al desplazamiento y no realizan trabajo.", eq: [`N = m·g − F·sen φ = ${fmt(N)} N`, `f = μ·N = ${fmt(fr)} N`] },
          { title: "Trabajo de cada fuerza", text: `Para fuerza constante W = F·Δr·cos φ, con Δr = ${fmt(dd)} m.`, eq: [`W_F = F·cos φ·Δr = ${fmt(WF)} J`, `W_roz = −f·Δr = ${fmt(Wf)} J`, `W_N = W_P = 0`] },
          { title: "Teorema trabajo-energía", text: "La suma de trabajos es la variación de energía cinética.", eq: [`W_total = ${fmt(WF + Wf)} J = ΔK = ½·m·v² − 0`, `v = √(2·W_total / m) = ${fmt(v)} m/s`] },
          { title: "Potencia", text: "Potencia media y potencia instantánea final de la fuerza aplicada.", eq: [`P_media = W_total / Δt = ${fmt((WF + Wf) / (tm || 1))} W   (Δt = ${fmt(tm)} s)`, `P_inst = F·v·cos φ = ${fmt(F * v * Math.cos(f))} W`] },
        ],
        result: [{ label: "Trabajo de F", value: `${fmt(WF)} J` }, { label: "Trabajo del rozamiento", value: `${fmt(Wf)} J` }, { label: "Variación de energía cinética", value: `${fmt(WF + Wf)} J` }, { label: "Velocidad final", value: `${fmt(v)} m/s` }],
        scene: b.scene,
      };
    },
  },
  /* ---------------- Péndulo cónico y velocidad relativa (menos frecuentes) ---------------- */
  {
    id: "conico",
    score: (t) => kw(t, [/p[eé]ndulo c[oó]nico|c[oó]nico/i]) * 4,
    run: (c) => {
      const L = c.get("L", "Longitud L", "m", first(c.text, DIST), 3);
      const th = c.get("th", "Ángulo con la vertical θ", "°", first(c.text, ANG), 30);
      const m = c.get("m", "Masa m", "kg", first(c.text, MASS), 1);
      const t = th * RAD;
      const w = Math.sqrt(g / (L * Math.cos(t)));
      const b = conico({ L, th, m });
      return {
        title: "Péndulo cónico",
        domain: "dinamica",
        summary: "La componente vertical de la tensión equilibra el peso y la horizontal es la fuerza centrípeta.",
        steps: [
          { title: "Ecuaciones", text: "Eje vertical (equilibrio) y eje radial (movimiento circular).", eq: ["T·cos θ = m·g", "T·sen θ = m·ω²·r ;  r = L·sen θ"] },
          { title: "Resolución", text: "Dividiendo las dos ecuaciones y sustituyendo r:", eq: [`ω = √(g / (L·cos θ)) = ${fmt(w)} rad/s`, `T = m·g / cos θ = ${fmt((m * g) / Math.cos(t))} N`, `Periodo = 2π/ω = ${fmt((2 * Math.PI) / w)} s ;  v = ω·r = ${fmt(w * L * Math.sin(t))} m/s`] },
        ],
        result: [{ label: "Velocidad angular", value: `${fmt(w)} rad/s` }, { label: "Tensión", value: `${fmt((m * g) / Math.cos(t))} N` }],
        scene: b.scene,
      };
    },
  },
  {
    id: "relativa",
    score: (t) => kw(t, [/r[ií]o|corriente|bote|barca|relativa/i, /anchura|orilla|cruza/i]) * 2,
    run: (c) => {
      const sp = allQty(c.text, SPEED);
      const vb = c.get("vb", "Velocidad del bote respecto al agua", "m/s", sp[0], 4);
      const vr = c.get("vr", "Velocidad de la corriente", "m/s", sp[1], 2);
      const W = c.get("W", "Anchura del río", "m", first(c.text, DIST), 40);
      const beta = c.get("beta", "Rumbo respecto a la perpendicular", "°", first(c.text, ANG), 0);
      const bb = beta * RAD;
      const T = W / (vb * Math.cos(bb));
      const vx = vr - vb * Math.sin(bb),
        vz = vb * Math.cos(bb);
      const b = relativa({ vb, beta, vr, W });
      return {
        title: "Velocidad relativa: bote en un río",
        domain: "cinematica",
        summary: "Composición galileana de velocidades: v_A,C = v_A,B + v_B,C.",
        steps: [
          { title: "Composición de velocidades", text: "A = bote, B = agua, C = tierra. La velocidad respecto a tierra es la suma vectorial de la del bote respecto al agua y la del agua respecto a tierra.", eq: [`v_bote/tierra = (v_r − v_b·sen β ; v_b·cos β) = (${fmt(vx)} ; ${fmt(vz)}) m/s`, `|v| = ${fmt(Math.hypot(vx, vz))} m/s`] },
          { title: "Tiempo de cruce y deriva", text: "El cruce depende solo de la componente perpendicular a la orilla; la deriva, de la paralela.", eq: [`t = W / (v_b·cos β) = ${fmt(T)} s`, `deriva = v_x·t = ${fmt(vx * T)} m`] },
        ],
        result: [{ label: "Tiempo de cruce", value: `${fmt(T)} s` }, { label: "Deriva", value: `${fmt(vx * T)} m` }],
        scene: b.scene,
      };
    },
  },
];

void G_CONST;
void MU0;
void deg;
void plainNums;

export const SUPPORTED_OFFLINE = [
  "Tiro parabólico, caída libre y tiro vertical",
  "Encuentro y persecución (MRU + MRUA)",
  "Movimiento circular (MCU / MCUA) y velocidad relativa",
  "Plano inclinado con rozamiento, máquina de Atwood y péndulo cónico",
  "Colisiones elásticas e inelásticas",
  "Trabajo, energía y potencia",
  "Rodadura de aros, discos y esferas",
  "Órbitas, tercera ley de Kepler y velocidad de escape",
  "MAS (masa-resorte y péndulo)",
  "Gas ideal (procesos) y ciclo de Carnot",
  "Fuerza de Lorentz, ley de Coulomb e inducción de Faraday",
  "Continuidad y Bernoulli",
];

export const EXAMPLE_STATEMENTS: { label: string; text: string }[] = [
  { label: "Tiro parabólico", text: "Un proyectil se lanza desde un acantilado de 30 m de altura con una velocidad de 25 m/s y un ángulo de 40° sobre la horizontal. Calcula el tiempo de vuelo, el alcance, la altura máxima y la velocidad con que llega al suelo." },
  { label: "Persecución", text: "Un coche A circula con velocidad constante de 20 m/s y se encuentra 100 m por delante de un coche B que parte del reposo con aceleración constante de 3 m/s². ¿Cuándo y dónde alcanza B al coche A?" },
  { label: "Plano inclinado", text: "Un bloque de 5 kg se deja libre en un plano inclinado 35° con coeficiente de rozamiento estático 0,45 y cinético 0,30. Determina si se desliza y calcula su aceleración." },
  { label: "Órbita", text: "Un satélite de 800 kg describe una órbita circular a 500 km de altura sobre la superficie de la Tierra. Calcula su velocidad orbital, su periodo y su energía mecánica." },
  { label: "Partícula en campo magnético", text: "Un protón entra con una velocidad de 2×10^6 m/s formando un ángulo de 60° con un campo magnético uniforme de 0,2 T. Describe su trayectoria y calcula el radio, el periodo y el paso de la hélice." },
  { label: "Colisión", text: "Una bola de 2 kg que se mueve a 6 m/s choca frontalmente con otra de 3 kg que se mueve a 1 m/s en el mismo sentido. Calcula las velocidades finales si el choque es elástico." },
];

/** Ejecuta el motor determinista. Devuelve null si no reconoce el tipo de problema. */
export function solveOffline(text: string, overrides: Record<string, number> = {}): Solution | null {
  const scored = SOLVERS.map((s) => ({ s, score: s.score(text) })).sort((a, b) => b.score - a.score);
  if (!scored.length || scored[0].score <= 0) return null;
  const ctx = new Ctx(text, overrides);
  const out = scored[0].s.run(ctx);
  return { ...out, given: ctx.given, notes: ctx.notes, source: "offline" };
}
