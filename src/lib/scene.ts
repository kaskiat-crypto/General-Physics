/**
 * Validación / normalización del JSON de escena (defensa ante datos incompletos de la IA)
 * y "runtime" de evaluación: compila las expresiones, deriva velocidades y aceleraciones
 * numéricamente cuando faltan y calcula escalas automáticas para los vectores.
 */
import { compileExpr, type Fn, type FuncMap, type Vars, BASE_FUNCS } from "./expr";
import type {
  BodySpec,
  BodyShape,
  ChartSpec,
  Domain,
  Expr3,
  SceneSpec,
  StaticSpec,
  StaticType,
  TableSpec,
  Vec3,
  VectorKind,
  VectorSpec,
} from "./types";

export const KIND_COLOR: Record<VectorKind, string> = {
  pos: "#cbd5e1",
  vel: "#4ade80",
  acc: "#f87171",
  acc_t: "#e879f9",
  acc_n: "#22d3ee",
  force: "#fb923c",
  field: "#facc15",
  bfield: "#60a5fa",
  torque: "#a78bfa",
  angmom: "#f472b6",
  momentum: "#2dd4bf",
  omega: "#a3e635",
  custom: "#f8fafc",
};

export const KIND_NAME: Record<VectorKind, string> = {
  pos: "Posición r",
  vel: "Velocidad v",
  acc: "Aceleración a",
  acc_t: "Aceleración tangencial aₜ",
  acc_n: "Aceleración normal aₙ",
  force: "Fuerza F",
  field: "Campo eléctrico / gravitatorio",
  bfield: "Campo magnético B",
  torque: "Momento de fuerza τ",
  angmom: "Momento angular L",
  momentum: "Momento lineal p",
  omega: "Velocidad angular ω",
  custom: "Vector",
};

export const CHART_COLORS = ["#2563eb", "#dc2626", "#16a34a", "#ea580c", "#7c3aed", "#0d9488", "#be185d", "#4b5563"];

const DOMAINS: Domain[] = [
  "cinematica",
  "dinamica",
  "energia",
  "rotacion",
  "gravitacion",
  "ondas_fluidos",
  "termodinamica",
  "electromagnetismo",
];
const KINDS = Object.keys(KIND_COLOR) as VectorKind[];
const SHAPES: BodyShape[] = ["sphere", "box", "cylinder", "ring", "cone", "disk"];
const STATICS: StaticType[] = [
  "plane",
  "box",
  "sphere",
  "cylinder",
  "axis",
  "incline",
  "ring",
  "link",
  "curve",
  "polyline",
  "surface",
  "lathe",
  "label",
];

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const str = (x: unknown, d: string) => (typeof x === "string" && x.trim() ? x : typeof x === "number" ? String(x) : d);
const numv = (x: unknown, d: number, lo = -1e12, hi = 1e12) => {
  const n = typeof x === "number" ? x : typeof x === "string" ? parseFloat(x) : NaN;
  return Number.isFinite(n) ? Math.min(Math.max(n, lo), hi) : d;
};
const vec3 = (x: unknown, d: Vec3): Vec3 => {
  if (Array.isArray(x)) return [numv(x[0], d[0]), numv(x[1], d[1]), numv(x[2], d[2])];
  return [...d] as Vec3;
};
const color = (x: unknown, d: string) => (typeof x === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(x.trim()) ? x.trim() : d);
const exprStr = (x: unknown) => (typeof x === "string" && x.trim() ? x : typeof x === "number" && Number.isFinite(x) ? String(x) : "0");
const expr3 = (x: unknown): Expr3 | undefined =>
  isObj(x) ? { x: exprStr(x.x), y: exprStr(x.y), z: exprStr(x.z) } : undefined;

export function sanitizeScene(raw: unknown): { spec: SceneSpec; warnings: string[] } {
  const warnings: string[] = [];
  const r: Obj = isObj(raw) ? raw : {};
  if (!isObj(raw)) warnings.push("La escena recibida no es un objeto JSON válido: se usa una escena vacía.");

  const domain = DOMAINS.includes(r.domain as Domain) ? (r.domain as Domain) : "cinematica";
  if (!DOMAINS.includes(r.domain as Domain)) warnings.push("Dominio ausente o desconocido: se asigna 'cinematica'.");

  let camera: SceneSpec["camera"] = null;
  if (isObj(r.camera) && Array.isArray(r.camera.pos)) {
    const pos = vec3(r.camera.pos, [10, 8, 14]);
    const target = vec3(r.camera.target, [0, 0, 0]);
    if (Math.hypot(pos[0] - target[0], pos[1] - target[1], pos[2] - target[2]) > 1e-6) camera = { pos, target };
  }

  const tables: Record<string, TableSpec> = {};
  if (isObj(r.tables)) {
    for (const [name, t] of Object.entries(r.tables)) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || name in BASE_FUNCS) continue;
      if (isObj(t) && Array.isArray(t.v) && t.v.length > 1 && t.v.length < 40000) {
        tables[name] = { dt: numv(t.dt, 1, 1e-18), v: t.v.map((q) => numv(q, 0)) };
      }
    }
  }

  // Cuerpos
  const bodies: BodySpec[] = [];
  const ids = new Set<string>();
  if (Array.isArray(r.bodies)) {
    r.bodies.slice(0, 60).forEach((b, i) => {
      if (!isObj(b)) return;
      let id = str(b.id, `b${i + 1}`);
      if (ids.has(id)) id = `${id}_${i}`;
      ids.add(id);
      const shape = SHAPES.includes(b.shape as BodyShape) ? (b.shape as BodyShape) : "sphere";
      const radius = numv(b.radius, 0, 0, 1e12);
      bodies.push({
        id,
        label: str(b.label, id),
        shape,
        radius,
        size: vec3(b.size, [0, 0, 0]),
        color: color(b.color, "#9fb3c8"),
        opacity: numv(b.opacity, 1, 0.05, 1),
        pos: vec3(b.pos, [0, 0, 0]),
        posExpr: expr3(b.posExpr),
        velExpr: expr3(b.velExpr),
        accExpr: expr3(b.accExpr),
        rotExpr: expr3(b.rotExpr),
        trail: b.trail === undefined ? true : Boolean(b.trail),
        showLabel: b.showLabel === undefined ? true : Boolean(b.showLabel),
      });
    });
  } else warnings.push("Sin 'bodies': la escena se mostrará sin cuerpos móviles.");

  // Vectores
  const vectors: VectorSpec[] = [];
  if (Array.isArray(r.vectors)) {
    r.vectors.slice(0, 400).forEach((v) => {
      if (!isObj(v)) return;
      const kind = KINDS.includes(v.kind as VectorKind) ? (v.kind as VectorKind) : "custom";
      let fromBody = typeof v.fromBody === "string" && ids.has(v.fromBody) ? v.fromBody : undefined;
      if (typeof v.fromBody === "string" && !fromBody) warnings.push(`Vector con fromBody='${v.fromBody}' inexistente: se ancla al origen.`);
      if (!fromBody && !v.fromPos && !v.fromExpr && bodies.length && kind !== "pos") fromBody = bodies[0].id;
      vectors.push({
        fromBody,
        fromPos: Array.isArray(v.fromPos) ? vec3(v.fromPos, [0, 0, 0]) : undefined,
        fromExpr: expr3(v.fromExpr),
        offset: vec3(v.offset, [0, 0, 0]),
        kind,
        label: str(v.label, KIND_NAME[kind].split(" ").pop() || "v"),
        color: color(v.color, KIND_COLOR[kind]),
        scale: numv(v.scale, 0, 0, 1e12),
        expr: expr3(v.expr),
      });
    });
  }

  // Objetos estáticos
  const staticObjects: StaticSpec[] = [];
  if (Array.isArray(r.staticObjects)) {
    r.staticObjects.slice(0, 300).forEach((s) => {
      if (!isObj(s)) return;
      const type = s.type as StaticType;
      if (!STATICS.includes(type)) {
        warnings.push(`Objeto estático de tipo desconocido '${String(s.type)}' omitido.`);
        return;
      }
      staticObjects.push({
        type,
        pos: vec3(s.pos, [0, 0, 0]),
        size: vec3(s.size, [1, 1, 1]),
        rot: vec3(s.rot, [0, 0, 0]),
        color: color(s.color, "#64748b"),
        opacity: numv(s.opacity, type === "plane" ? 0.5 : 0.9, 0.03, 1),
        radius: s.radius === undefined ? undefined : numv(s.radius, 0.5, 0, 1e12),
        text: typeof s.text === "string" ? s.text : undefined,
        style: s.style === "spring" ? "spring" : "line",
        coils: numv(s.coils, 10, 1, 60),
        fromBody: typeof s.fromBody === "string" && ids.has(s.fromBody) ? s.fromBody : undefined,
        toBody: typeof s.toBody === "string" && ids.has(s.toBody) ? s.toBody : undefined,
        from: Array.isArray(s.from) ? vec3(s.from, [0, 0, 0]) : undefined,
        to: Array.isArray(s.to) ? vec3(s.to, [0, 0, 0]) : undefined,
        curve: expr3(s.curve),
        uRange: Array.isArray(s.uRange) ? [numv(s.uRange[0], 0), numv(s.uRange[1], 1)] : undefined,
        expr: typeof s.expr === "string" ? s.expr : undefined,
        range: Array.isArray(s.range)
          ? [numv(s.range[0], -5), numv(s.range[1], 5), numv(s.range[2], -5), numv(s.range[3], 5)]
          : undefined,
        n: numv(s.n, 60, 4, 120),
        points: Array.isArray(s.points) ? s.points.slice(0, 2000).map((p) => vec3(p, [0, 0, 0])) : undefined,
        profile: Array.isArray(s.profile)
          ? s.profile.slice(0, 400).map((p) => [numv((p as number[])?.[0], 0), numv((p as number[])?.[1], 0)] as [number, number])
          : undefined,
        wire: s.wire === undefined ? undefined : Boolean(s.wire),
      });
    });
  }

  // Gráficas 2D
  const charts: ChartSpec[] = [];
  if (Array.isArray(r.charts)) {
    r.charts.slice(0, 6).forEach((c, i) => {
      if (!isObj(c) || !Array.isArray(c.series)) return;
      const series = c.series
        .slice(0, 8)
        .filter(isObj)
        .map((s, k) => ({
          label: str(s.label, `serie ${k + 1}`),
          expr: exprStr(s.expr),
          color: color(s.color, CHART_COLORS[k % CHART_COLORS.length]),
        }));
      if (!series.length) return;
      const mode = c.mode === "space" || c.mode === "param" ? c.mode : "time";
      charts.push({
        title: str(c.title, `Gráfica ${i + 1}`),
        xLabel: str(c.xLabel, mode === "space" ? "x" : "t (s)"),
        yLabel: str(c.yLabel, ""),
        mode,
        xRange: Array.isArray(c.xRange) ? [numv(c.xRange[0], 0), numv(c.xRange[1], 1)] : undefined,
        yRange: Array.isArray(c.yRange) ? [numv(c.yRange[0], -1), numv(c.yRange[1], 1)] : undefined,
        xExpr: typeof c.xExpr === "string" ? c.xExpr : undefined,
        series,
      });
    });
  }

  const readouts = Array.isArray(r.readouts)
    ? r.readouts
        .slice(0, 30)
        .filter(isObj)
        .map((q, i) => ({ label: str(q.label, `Magnitud ${i + 1}`), unit: str(q.unit, ""), expr: exprStr(q.expr) }))
    : [];

  const al = Array.isArray(r.axisLabels) ? r.axisLabels : [];
  const spec: SceneSpec = {
    title: str(r.title, "Escena sin título"),
    domain,
    tMax: numv(r.tMax, 5, 1e-12, 1e9) || 5,
    timeScale: numv(r.timeScale, 1, 1e-12, 1e12),
    camera,
    lengthUnit: str(r.lengthUnit, "m"),
    axisLabels: [str(al[0], "X"), str(al[1], "Y"), str(al[2], "Z")],
    extent: numv(r.extent, 0, 0, 1e12),
    tables,
    staticObjects,
    bodies,
    vectors,
    readouts,
    charts,
  };
  return { spec, warnings };
}

/* ------------------------------------------------------------------ */
/*                              RUNTIME                               */
/* ------------------------------------------------------------------ */

const safe = (x: number) => (Number.isFinite(x) ? Math.max(-1e13, Math.min(1e13, x)) : 0);

export interface BodyKin {
  pos: (t: number) => Vec3;
  vel: (t: number) => Vec3;
  acc: (t: number) => Vec3;
  rot: (t: number) => Vec3;
}

export interface Runtime {
  spec: SceneSpec;
  warnings: string[];
  compile: (src: string) => Fn;
  scalar: (src: string) => (t: number) => number;
  kin: Record<string, BodyKin>;
  vecValue: (v: VectorSpec, t: number) => { origin: Vec3; value: Vec3 };
  sample: (t: number) => {
    bodies: { id: string; label: string; color: string; pos: Vec3; vel: Vec3; acc: Vec3 }[];
    readouts: { label: string; unit: string; value: number }[];
  };
}

export function createRuntime(spec: SceneSpec, inheritedWarnings: string[] = []): Runtime {
  const warnings = [...inheritedWarnings];
  const funcs: FuncMap = {};
  for (const [name, tb] of Object.entries(spec.tables)) {
    funcs[name] = (tt: number) => {
      const x = tt / tb.dt;
      if (!(x > 0)) return tb.v[0];
      if (x >= tb.v.length - 1) return tb.v[tb.v.length - 1];
      const i = Math.floor(x);
      const f = x - i;
      return tb.v[i] * (1 - f) + tb.v[i + 1] * f;
    };
  }
  const cache = new Map<string, Fn>();
  const compile = (src: string): Fn => {
    const hit = cache.get(src);
    if (hit) return hit;
    let fn: Fn;
    try {
      const f = compileExpr(src, funcs);
      fn = (v: Vars) => {
        try {
          return safe(f(v));
        } catch {
          return 0;
        }
      };
    } catch (e) {
      warnings.push(`Expresión inválida "${src}" (${e instanceof Error ? e.message : "error"}): se usa 0.`);
      fn = () => 0;
    }
    cache.set(src, fn);
    return fn;
  };

  const V: Vars = { t: 0, x: 0, y: 0, z: 0, u: 0 };
  const scalar = (src: string) => {
    const f = compile(src);
    return (t: number) => {
      V.t = t;
      return f(V);
    };
  };
  const e3 = (e: Expr3) => {
    const fx = scalar(e.x),
      fy = scalar(e.y),
      fz = scalar(e.z);
    return (t: number): Vec3 => [fx(t), fy(t), fz(t)];
  };

  const h = spec.tMax * 4e-3;
  const clampC = (t: number) => (spec.tMax > 2 * h ? Math.min(Math.max(t, h), spec.tMax - h) : t);

  const kin: Record<string, BodyKin> = {};
  for (const b of spec.bodies) {
    const pos: (t: number) => Vec3 = b.posExpr ? e3(b.posExpr) : () => b.pos;
    const vel: (t: number) => Vec3 = b.velExpr
      ? e3(b.velExpr)
      : (t) => {
          const c = clampC(t);
          const a = pos(c + h),
            d = pos(c - h);
          return [(a[0] - d[0]) / (2 * h), (a[1] - d[1]) / (2 * h), (a[2] - d[2]) / (2 * h)];
        };
    const acc: (t: number) => Vec3 = b.accExpr
      ? e3(b.accExpr)
      : b.velExpr
        ? (t) => {
            const c = clampC(t);
            const a = vel(c + h),
              d = vel(c - h);
            return [(a[0] - d[0]) / (2 * h), (a[1] - d[1]) / (2 * h), (a[2] - d[2]) / (2 * h)];
          }
        : (t) => {
            const c = clampC(t);
            const a = pos(c + h),
              m = pos(c),
              d = pos(c - h);
            return [(a[0] - 2 * m[0] + d[0]) / (h * h), (a[1] - 2 * m[1] + d[1]) / (h * h), (a[2] - 2 * m[2] + d[2]) / (h * h)];
          };
    const rot: (t: number) => Vec3 = b.rotExpr ? e3(b.rotExpr) : () => [0, 0, 0];
    kin[b.id] = { pos, vel, acc, rot };
  }

  const vecFns = new Map<VectorSpec, { expr?: (t: number) => Vec3; from?: (t: number) => Vec3 }>();
  const fnsFor = (v: VectorSpec) => {
    let f = vecFns.get(v);
    if (!f) {
      f = { expr: v.expr ? e3(v.expr) : undefined, from: v.fromExpr ? e3(v.fromExpr) : undefined };
      vecFns.set(v, f);
    }
    return f;
  };

  const vecValue = (v: VectorSpec, t: number) => {
    const f = fnsFor(v);
    const k = v.fromBody ? kin[v.fromBody] : undefined;
    let origin: Vec3 = f.from ? f.from(t) : v.fromPos ? v.fromPos : k && v.kind !== "pos" ? k.pos(t) : [0, 0, 0];
    origin = [origin[0] + v.offset[0], origin[1] + v.offset[1], origin[2] + v.offset[2]];
    let value: Vec3 = [0, 0, 0];
    if (f.expr) value = f.expr(t);
    else if (k) {
      if (v.kind === "pos") value = k.pos(t);
      else if (v.kind === "vel" || v.kind === "momentum") value = k.vel(t);
      else if (v.kind === "acc") value = k.acc(t);
      else if (v.kind === "acc_t" || v.kind === "acc_n") {
        const vv = k.vel(t),
          a = k.acc(t);
        const sp = Math.hypot(vv[0], vv[1], vv[2]);
        if (sp > 1e-12) {
          const ut: Vec3 = [vv[0] / sp, vv[1] / sp, vv[2] / sp];
          const at = a[0] * ut[0] + a[1] * ut[1] + a[2] * ut[2];
          const T: Vec3 = [at * ut[0], at * ut[1], at * ut[2]];
          value = v.kind === "acc_t" ? T : [a[0] - T[0], a[1] - T[1], a[2] - T[2]];
        }
      }
    }
    return { origin, value };
  };

  const readoutFns = spec.readouts.map((q) => ({ q, f: scalar(q.expr) }));
  const sample = (t: number) => ({
    bodies: spec.bodies.map((b) => ({
      id: b.id,
      label: b.label,
      color: b.color,
      pos: kin[b.id].pos(t),
      vel: kin[b.id].vel(t),
      acc: kin[b.id].acc(t),
    })),
    readouts: readoutFns.map(({ q, f }) => ({ label: q.label, unit: q.unit, value: f(t) })),
  });

  return { spec, warnings, compile, scalar, kin, vecValue, sample };
}

/** Extensión característica de la escena (para cuadrícula, cámara y tamaños por defecto). */
export function computeExtent(rt: Runtime): number {
  const s = rt.spec;
  if (s.extent > 0) return s.extent;
  let m = 0;
  const upd = (p: Vec3) => {
    m = Math.max(m, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
  };
  for (const b of s.bodies) for (let i = 0; i <= 60; i++) upd(rt.kin[b.id].pos((s.tMax * i) / 60));
  for (const o of s.staticObjects) {
    if (o.type === "label" || o.type === "link") {
      upd(o.pos);
      if (o.from) upd(o.from);
      if (o.to) upd(o.to);
    } else if (o.type === "curve" && o.curve && o.uRange) {
      for (let i = 0; i <= 40; i++) {
        const u = o.uRange[0] + ((o.uRange[1] - o.uRange[0]) * i) / 40;
        const vv: Vars = { t: 0, u, x: 0, y: 0, z: 0 };
        upd([rt.compile(o.curve.x)(vv), rt.compile(o.curve.y)(vv), rt.compile(o.curve.z)(vv)]);
      }
    } else if (o.type === "polyline" && o.points) o.points.forEach(upd);
    else if (o.type === "surface" && o.range) m = Math.max(m, Math.abs(o.range[0]), Math.abs(o.range[1]), Math.abs(o.range[2]), Math.abs(o.range[3]));
    else if (o.type === "lathe" && o.profile) o.profile.forEach(([a, b]) => (m = Math.max(m, Math.abs(a), Math.abs(b))));
    else if (o.type === "plane") upd(o.pos);
    else {
      upd([Math.abs(o.pos[0]) + o.size[0] / 2, Math.abs(o.pos[1]) + o.size[1] / 2, Math.abs(o.pos[2]) + o.size[2] / 2]);
    }
  }
  return m > 1e-9 ? m : 5;
}

/** Escala (longitud de flecha por unidad de magnitud) para cada vector; agrupa por tipo físico. */
export function resolveVectorScales(rt: Runtime, extent: number): number[] {
  const s = rt.spec;
  const maxByKind = new Map<string, number>();
  const mags = s.vectors.map((v) => {
    let mx = 0;
    if (v.scale <= 0) {
      for (let i = 0; i <= 48; i++) {
        const { value } = rt.vecValue(v, (s.tMax * i) / 48);
        mx = Math.max(mx, Math.hypot(value[0], value[1], value[2]));
      }
      const key = v.kind === "custom" ? v.label : v.kind;
      maxByKind.set(key, Math.max(maxByKind.get(key) ?? 0, mx));
    }
    return mx;
  });
  return s.vectors.map((v, i) => {
    if (v.scale > 0) return v.scale;
    const key = v.kind === "custom" ? v.label : v.kind;
    const mx = maxByKind.get(key) ?? mags[i];
    return mx > 1e-12 ? (0.2 * extent) / mx : 1;
  });
}
