/**
 * Simuladores de los bloques 5 a 8: gravitación, oscilaciones/ondas/fluidos, termodinámica y electromagnetismo.
 * Las trayectorias que requieren integración numérica (RK4) se precalculan y se exponen como tablas
 * al evaluador de expresiones (funciones X(t), VX(t), ...).
 */
import type { BuiltSim, SimDef } from "./types";
import { G0, RAD, num, integrate, makeTable, tableFrom, R_GAS, K_E, MU0, Q_E, lengthUnitFor } from "./physics";
import { fmt } from "./format";
import { BODY1, BODY2, BODY3, VC, P, E3, cam, S, R, RU, clamp } from "./simutil";

const g = G0;
const sin = Math.sin,
  cos = Math.cos,
  PI = Math.PI;

/* ============================ BLOQUE 5 ============================ */

const GM_E = 3.986e-4; // Mm³/s² (Tierra)
const R_T = 6.371; // Mm

function orbitRK(GM: number, x0: number, vz0: number, T: number, stopR?: number) {
  const f = (_t: number, y: number[]) => {
    const r = Math.hypot(y[0], y[1]);
    const k = -GM / (r * r * r);
    return [y[2], y[3], k * y[0], k * y[1]];
  };
  return integrate(f, [x0, 0, 0, vz0], T, 3000, 8, (_t, y) => stopR !== undefined && Math.hypot(y[0], y[1]) < stopR);
}

const orbitTables = (tb: { dt: number; v: number[] }[]) => ({ X: tb[0], Z: tb[1], VX: tb[2], VZ: tb[3] });

export function orbita(p: Record<string, number>): BuiltSim {
  const { a, Mf } = p;
  const Rc = p.Rp ?? R_T;
  const e = Math.min(p.e, Math.max(1 - (Rc + 1) / a, 0));
  const GM = GM_E * Mf;
  const rp = a * (1 - e),
    ra = a * (1 + e);
  const vp = Math.sqrt((GM * (1 + e)) / (a * (1 - e)));
  const T = 2 * PI * Math.sqrt((a * a * a) / GM);
  const { tables } = orbitRK(GM, rp, -vp, T);
  const rr = "hypot(X(t),Z(t))";
  const gm = num(GM);
  const b = a * Math.sqrt(1 - e * e);
  const Es = (-GM * 1e6) / (2 * a); // MJ/kg
  return {
    scene: {
      title: "Órbita kepleriana alrededor de la Tierra",
      domain: "gravitacion",
      tMax: T,
      timeScale: T / 14,
      lengthUnit: "Mm",
      camera: cam(ra * 1.15, -a * e * 0.5, 0, 0),
      tables: orbitTables(tables),
      staticObjects: [
        { type: "sphere", pos: [0, 0, 0], radius: Rc, color: "#1d4ed8", opacity: 1 },
        { type: "label", text: "Cuerpo central", pos: [0, Rc * 1.5, 0] },
        { type: "curve", curve: E3(`${num(-a * e)}+${num(a)}*cos(u)`, "0", `-${num(b)}*sin(u)`), uRange: [0, 2 * PI], color: "#64748b" },
      ],
      bodies: [
        {
          id: "s",
          label: "Satélite",
          shape: "sphere",
          radius: ra * 0.035,
          color: BODY2,
          posExpr: E3("X(t)", "0", "Z(t)"),
          velExpr: E3("VX(t)", "0", "VZ(t)"),
          accExpr: E3(`-${gm}*X(t)/${rr}^3`, "0", `-${gm}*Z(t)/${rr}^3`),
          trail: true,
        },
      ],
      vectors: [
        { fromBody: "s", kind: "vel", label: "v" },
        { fromBody: "s", kind: "acc", label: "g (aceleración gravitatoria)" },
        { fromBody: "s", kind: "acc_t", label: "aₜ" },
        { fromBody: "s", kind: "acc_n", label: "aₙ" },
        { fromBody: "s", kind: "pos", label: "r" },
      ],
      charts: [
        { title: "Distancia al centro r(t)", xLabel: "t (s)", yLabel: "r (Mm)", mode: "time", series: [S("r(t)", rr, 0)] },
        { title: "Rapidez orbital v(t)", xLabel: "t (s)", yLabel: "v (km/s)", mode: "time", series: [S("v(t)", "1000*hypot(VX(t),VZ(t))", 1)] },
        {
          title: "Energías específicas (por unidad de masa)",
          xLabel: "t (s)",
          yLabel: "E/m (MJ/kg)",
          mode: "time",
          series: [S("K/m", "0.5e6*(VX(t)^2+VZ(t)^2)", 0), S("U/m = −GM/r", `-1e6*${gm}/${rr}`, 1), S("E/m", `0.5e6*(VX(t)^2+VZ(t)^2)-1e6*${gm}/${rr}`, 2)],
        },
        { title: "Velocidad areolar (2.ª ley de Kepler)", xLabel: "t (s)", yLabel: "dA/dt (Mm²/s)", mode: "time", series: [S("½·|r × v|", "0.5*abs(X(t)*VZ(t)-Z(t)*VX(t))", 3)] },
      ],
    },
    results: [
      RU("Perigeo r_p = a(1 − e)", rp, "Mm"),
      RU("Apogeo r_a = a(1 + e)", ra, "Mm"),
      RU("Periodo T = 2π√(a³/GM)", T, "s"),
      RU("Periodo en horas", T / 3600, "h"),
      RU("Velocidad en el perigeo", vp * 1000, "km/s"),
      RU("Velocidad en el apogeo", ((vp * rp) / ra) * 1000, "km/s"),
      RU("Energía mecánica específica −GM/(2a)", Es, "MJ/kg"),
      RU("Constante de Kepler T²/a³ = 4π²/(GM)", (4 * PI * PI) / GM, "s²/Mm³"),
    ],
  };
}

export function escape_(p: Record<string, number>): BuiltSim {
  const { r0, ratio } = p;
  const GM = GM_E * (p.Mf ?? 1);
  const Rc = p.Rp ?? R_T;
  const vc = Math.sqrt(GM / r0);
  const vesc = Math.sqrt(2) * vc;
  const v0 = ratio * vc;
  const Tc = 2 * PI * Math.sqrt((r0 * r0 * r0) / GM);
  const Es = 0.5 * v0 * v0 - GM / r0;
  const h = r0 * v0;
  const ecc = Math.sqrt(Math.max(1 + (2 * Es * h * h) / (GM * GM), 0));
  let tMax0 = 3 * Tc;
  let aSM = NaN,
    Torb = NaN;
  if (Es < 0) {
    aSM = -GM / (2 * Es);
    Torb = 2 * PI * Math.sqrt((aSM * aSM * aSM) / GM);
    tMax0 = Math.min(Torb * 1.02, 6 * Tc);
  }
  const { tables, tEnd } = orbitRK(GM, r0, -v0, tMax0, Rc);
  const impact = tEnd < tMax0 - 1e-9;
  const tMax = Math.max(tEnd, tMax0 / 100);
  const rr = "hypot(X(t),Z(t))";
  const gm = num(GM);
  let tipo = "Hipérbola (escape con exceso de velocidad)";
  if (Math.abs(ratio - 1) < 0.004) tipo = "Circular";
  else if (Math.abs(ratio - Math.SQRT2) < 0.004) tipo = "Parábola (velocidad de escape exacta)";
  else if (Es < 0) tipo = "Elipse";
  const rpe = Es < 0 ? aSM * (1 - ecc) : NaN;
  return {
    scene: {
      title: "Velocidad de escape y tipos de trayectoria",
      domain: "gravitacion",
      tMax,
      timeScale: tMax / 14,
      lengthUnit: "Mm",
      camera: cam(Math.max(r0 * 2.2, 14), 0, 0, 0),
      tables: orbitTables(tables),
      staticObjects: [
        { type: "sphere", pos: [0, 0, 0], radius: Rc, color: "#1d4ed8", opacity: 1 },
        { type: "curve", curve: E3(`${num(r0)}*cos(u)`, "0", `-${num(r0)}*sin(u)`), uRange: [0, 2 * PI], color: "#475569", opacity: 0.7 },
        { type: "label", text: "Órbita circular de referencia", pos: [-r0 * 0.7, 0, -r0 * 0.75] },
      ],
      bodies: [
        {
          id: "s",
          label: "Proyectil",
          shape: "sphere",
          radius: r0 * 0.06,
          color: BODY2,
          posExpr: E3("X(t)", "0", "Z(t)"),
          velExpr: E3("VX(t)", "0", "VZ(t)"),
          accExpr: E3(`-${gm}*X(t)/${rr}^3`, "0", `-${gm}*Z(t)/${rr}^3`),
          trail: true,
        },
      ],
      vectors: [
        { fromBody: "s", kind: "vel", label: "v" },
        { fromBody: "s", kind: "acc", label: "g" },
      ],
      charts: [
        { title: "Energía específica según v₀ / v_circ", xLabel: "v₀ / v_circular", yLabel: "E/m (MJ/kg)", mode: "space", xRange: [0.4, 1.7], series: [S("E/m = ½v₀² − GM/r₀", `0.5e6*(x*${num(vc)})^2-1e6*${gm}/${num(r0)}`, 0), S("E = 0 (límite de escape)", "0", 7)] },
        { title: "Distancia al centro r(t)", xLabel: "t (s)", yLabel: "r (Mm)", mode: "time", series: [S("r(t)", rr, 0)] },
        {
          title: "Energías específicas",
          xLabel: "t (s)",
          yLabel: "E/m (MJ/kg)",
          mode: "time",
          series: [S("K/m", "0.5e6*(VX(t)^2+VZ(t)^2)", 0), S("U/m", `-1e6*${gm}/${rr}`, 1), S("E/m", `0.5e6*(VX(t)^2+VZ(t)^2)-1e6*${gm}/${rr}`, 2)],
        },
      ],
    },
    results: [
      RU("Velocidad circular v_orb = √(GM/r₀)", vc * 1000, "km/s"),
      RU("Velocidad de escape √(2GM/r₀)", vesc * 1000, "km/s"),
      RU("Velocidad de lanzamiento v₀", v0 * 1000, "km/s"),
      RU("Energía específica E/m", Es * 1e6, "MJ/kg"),
      R("Tipo de trayectoria", tipo + (impact && Es < 0 ? " (con impacto en la superficie)" : "")),
      RU("Excentricidad e", ecc, ""),
      ...(Es < 0 ? [RU("Semieje mayor a", aSM, "Mm"), RU("Periodo", Torb, "s"), RU("Distancia mínima", rpe, "Mm")] : []),
    ],
  };
}

/* ============================ BLOQUE 6 ============================ */

export function mas(p: Record<string, number>): BuiltSim {
  const { A, k, m, phi } = p;
  const w = Math.sqrt(k / m);
  const T = (2 * PI) / w;
  const ph = phi * RAD;
  const arg = `${num(w)}*t+${num(ph)}`;
  const X = `${num(A)}*cos(${arg})`,
    V = `-${num(A * w)}*sin(${arg})`,
    Acc = `-${num(A * w * w)}*cos(${arg})`;
  const Et = 0.5 * k * A * A;
  return {
    scene: {
      title: "Movimiento armónico simple: masa-resorte",
      domain: "ondas_fluidos",
      tMax: clamp(3 * T, 3, 30),
      camera: { pos: [0, 5, 13], target: [-1, 0.8, 0] },
      staticObjects: [
        { type: "box", pos: [-5.75, 1, 0], size: [0.5, 2, 2.4], color: "#64748b" },
        { type: "box", pos: [-1, -0.05, 0], size: [14, 0.1, 2.4], color: "#334155" },
        { type: "link", from: [-5.5, 0.5, 0], toBody: "b", style: "spring", coils: 12, radius: 0.35, color: "#e2e8f0" },
        { type: "polyline", points: [[0, 0, 1.2], [0, 2.6, 1.2]], color: "#94a3b8" },
        { type: "label", text: "x = 0 (equilibrio)", pos: [0, 3, 0] },
      ],
      bodies: [{ id: "b", label: `m = ${fmt(m)} kg`, shape: "box", size: [1, 1, 1], color: BODY2, posExpr: E3(X, "0.5", "0"), velExpr: E3(V), accExpr: E3(Acc), trail: false }],
      vectors: [
        { fromBody: "b", kind: "vel", label: "v", offset: [0, 1.0, 0] },
        { fromBody: "b", kind: "force", label: "F = −k·x", expr: E3(`-${num(k)}*(${X})`), offset: [0, 1.7, 0] },
        { fromBody: "b", kind: "acc", label: "a = −ω²·x", offset: [0, 2.4, 0] },
        { fromPos: [0, 0.05, 1.0], kind: "pos", label: "x(t)", expr: E3(X), color: "#cbd5e1", scale: 1 },
      ],
      charts: [
        { title: "Posición, velocidad y aceleración", xLabel: "t (s)", yLabel: "x (m), v (m/s), a (m/s²)", mode: "time", series: [S("x(t)", X, 0), S("v(t)", V, 1), S("a(t)", Acc, 2)] },
        { title: "Energías en función del tiempo", xLabel: "t (s)", yLabel: "E (J)", mode: "time", series: [S("K", `0.5*${num(m)}*(${V})^2`, 0), S("U", `0.5*${num(k)}*(${X})^2`, 1), S("E", num(Et), 2)] },
        { title: "Energías en función de la posición", xLabel: "x (m)", yLabel: "E (J)", mode: "space", xRange: [-A, A], series: [S("U = ½·k·x²", `0.5*${num(k)}*x^2`, 1), S("K = E − U", `0.5*${num(k)}*(${num(A)}^2-x^2)`, 0), S("E", num(Et), 2)] },
        { title: "Espacio de fases (v frente a x)", xLabel: "x (m)", yLabel: "v (m/s)", mode: "param", xExpr: X, series: [S("v(x)", V, 4)] },
      ],
    },
    results: [
      RU("Frecuencia angular ω = √(k/m)", w, "rad/s"),
      RU("Periodo T = 2π/ω", T, "s"),
      RU("Frecuencia f = 1/T", 1 / T, "Hz"),
      RU("Velocidad máxima A·ω", A * w, "m/s"),
      RU("Aceleración máxima A·ω²", A * w * w, "m/s²"),
      RU("Energía total ½·k·A²", Et, "J"),
    ],
  };
}

export function pendulo(p: Record<string, number>): BuiltSim {
  const { L, th0 } = p;
  const t0 = th0 * RAD;
  const w0 = Math.sqrt(g / L);
  const T0 = (2 * PI) / w0;
  const tMax = 3 * T0;
  const { tables } = integrate((_t, y) => [y[1], -(g / L) * sin(y[0])], [t0, 0], tMax, 1500, 4);
  const Y0 = L + 0.6;
  const x = `${num(L)}*sin(TH(t))`,
    y = `${num(Y0)}-${num(L)}*cos(TH(t))`;
  const ap = `${num(t0)}*cos(${num(w0)}*t)`;
  const Tm = `(${num(g)}*cos(TH(t))+${num(L)}*W(t)^2)`;
  const q = t0;
  const Texact = T0 * (1 + q ** 2 / 16 + (11 * q ** 4) / 3072 + (173 * q ** 6) / 737280);
  return {
    scene: {
      title: "Péndulo simple: solución exacta frente a pequeñas oscilaciones",
      domain: "ondas_fluidos",
      tMax,
      camera: cam(L * 1.7, 0, Y0 * 0.55, 0),
      tables: { TH: tables[0], W: tables[1] },
      staticObjects: [
        { type: "sphere", pos: [0, Y0, 0], radius: 0.08, color: "#94a3b8" },
        { type: "link", from: [0, Y0, 0], toBody: "real", style: "line", color: "#e2e8f0" },
        { type: "link", from: [0, Y0, 0], toBody: "apr", style: "line", color: "#fbbf24" },
      ],
      bodies: [
        { id: "real", label: "Solución exacta", shape: "sphere", radius: 0.18, color: BODY1, posExpr: E3(x, y, "0"), velExpr: E3(`${num(L)}*W(t)*cos(TH(t))`, `${num(L)}*W(t)*sin(TH(t))`, "0"), trail: true },
        { id: "apr", label: "MAS (aprox.)", shape: "sphere", radius: 0.14, color: "#fbbf24", opacity: 0.55, posExpr: E3(`${num(L)}*sin(${ap})`, `${num(Y0)}-${num(L)}*cos(${ap})`, "-0.5"), trail: false },
      ],
      vectors: [
        { fromBody: "real", kind: "vel", label: "v" },
        { fromBody: "real", kind: "force", label: "T", color: VC.tension, expr: E3(`-${Tm}*sin(TH(t))`, `${Tm}*cos(TH(t))`, "0") },
        { fromBody: "real", kind: "force", label: "P (m = 1 kg)", color: VC.weight, expr: E3("0", num(-g), "0") },
        { fromBody: "real", kind: "acc", label: "a" },
      ],
      charts: [
        { title: "Ángulo: exacto frente a aproximación lineal", xLabel: "t (s)", yLabel: "θ (°)", mode: "time", series: [S("θ exacto", "deg(TH(t))", 0), S("θ₀·cos(ω t)", `deg(${ap})`, 3)] },
        { title: "Energías (por kg de masa)", xLabel: "t (s)", yLabel: "E (J/kg)", mode: "time", series: [S("K", `0.5*${num(L * L)}*W(t)^2`, 0), S("U = g·L·(1 − cos θ)", `${num(g * L)}*(1-cos(TH(t)))`, 1), S("E", `0.5*${num(L * L)}*W(t)^2+${num(g * L)}*(1-cos(TH(t)))`, 2)] },
        {
          title: "Periodo según la amplitud",
          xLabel: "θ₀ (°)",
          yLabel: "T (s)",
          mode: "space",
          xRange: [5, 150],
          series: [S("T exacto (serie)", `${num(T0)}*(1+(x*PI/180)^2/16+11*(x*PI/180)^4/3072+173*(x*PI/180)^6/737280)`, 0), S("T₀ = 2π√(L/g)", num(T0), 7)],
        },
      ],
    },
    results: [
      RU("Frecuencia angular (pequeños ángulos) ω = √(g/L)", w0, "rad/s"),
      RU("Periodo T₀ = 2π√(L/g)", T0, "s"),
      RU("Periodo para la amplitud dada", Texact, "s"),
      RU("Error relativo de T₀", ((Texact - T0) / Texact) * 100, "%"),
      RU("Velocidad máxima √(2·g·L·(1 − cos θ₀))", Math.sqrt(2 * g * L * (1 - cos(t0))), "m/s"),
    ],
  };
}

export function onda(p: Record<string, number>): BuiltSim {
  const { A, lam, v, modo } = p;
  const kk = (2 * PI) / lam,
    f = v / lam,
    w = 2 * PI * f;
  const Lc = 12,
    N = 13;
  const stand = modo >= 0.5;
  const k = num(kk),
    ww = num(w),
    AA = num(A);
  const statics: Record<string, unknown>[] = stand
    ? [
        { type: "curve", curve: E3("u", `${AA}*sin(${k}*u-${ww}*t)`, "1.8"), uRange: [0, Lc], color: "#60a5fa" },
        { type: "curve", curve: E3("u", `${AA}*sin(${k}*u+${ww}*t)`, "-1.8"), uRange: [0, Lc], color: "#f472b6" },
        { type: "curve", curve: E3("u", `2*${AA}*sin(${k}*u)*cos(${ww}*t)`, "0"), uRange: [0, Lc], color: "#f8fafc" },
        { type: "label", text: "Onda incidente", pos: [Lc + 1.5, 0, 1.8] },
        { type: "label", text: "Onda reflejada", pos: [Lc + 1.5, 0, -1.8] },
        { type: "label", text: "Suma: onda estacionaria", pos: [Lc + 1.5, 0, 0] },
      ]
    : [
        { type: "curve", curve: E3("u", `${AA}*sin(${k}*u-${ww}*t)`, "0"), uRange: [0, Lc], color: "#60a5fa" },
        { type: "label", text: "Onda viajera hacia +x", pos: [Lc / 2, A * 1.6 + 0.6, 0] },
      ];
  const bodies = Array.from({ length: N }, (_, i) => {
    const xi = (i * Lc) / (N - 1);
    return stand
      ? { id: `p${i}`, label: `p${i}`, shape: "sphere", radius: 0.13, color: BODY2, posExpr: E3(num(xi), `2*${AA}*sin(${k}*${num(xi)})*cos(${ww}*t)`, "0"), velExpr: E3("0", `-2*${AA}*${ww}*sin(${k}*${num(xi)})*sin(${ww}*t)`, "0"), trail: false, showLabel: false }
      : { id: `p${i}`, label: `p${i}`, shape: "sphere", radius: 0.13, color: BODY2, posExpr: E3(num(xi), `${AA}*sin(${k}*${num(xi)}-${ww}*t)`, "0"), velExpr: E3("0", `-${AA}*${ww}*cos(${k}*${num(xi)}-${ww}*t)`, "0"), trail: false, showLabel: false };
  });
  const yAt = (xe: string) => (stand ? `2*${AA}*sin(${k}*${xe})*cos(${ww}*t)` : `${AA}*sin(${k}*${xe}-${ww}*t)`);
  return {
    scene: {
      title: stand ? "Onda estacionaria (superposición de ondas contrapropagantes)" : "Onda armónica transversal viajera",
      domain: "ondas_fluidos",
      tMax: clamp(3 / f, 2, 30),
      camera: { pos: [Lc * 0.45, Lc * 0.4, Lc * 1.1], target: [Lc / 2, 0, 0] },
      staticObjects: statics,
      bodies,
      vectors: bodies.filter((_, i) => i % 2 === 0).map((b) => ({ fromBody: b.id, kind: "vel", label: "v transversal" })),
      charts: [
        {
          title: "Perfil de la onda y(x, t)",
          xLabel: "x (m)",
          yLabel: "y (m)",
          mode: "space",
          xRange: [0, Lc],
          series: stand
            ? [S("incidente", `${AA}*sin(${k}*x-${ww}*t)`, 0), S("reflejada", `${AA}*sin(${k}*x+${ww}*t)`, 1), S("suma", yAt("x"), 2), S("envolvente", `2*${AA}*abs(sin(${k}*x))`, 7), S("envolvente −", `-2*${AA}*abs(sin(${k}*x))`, 7)]
            : [S("y(x, t) = A·sen(k·x − ω·t)", yAt("x"), 0)],
        },
        { title: "Oscilación de dos puntos del medio", xLabel: "t (s)", yLabel: "y (m)", mode: "time", series: [S(`x = λ/4 = ${fmt(lam / 4)} m`, yAt(num(lam / 4)), 0), S(`x = λ/2 = ${fmt(lam / 2)} m`, yAt(num(lam / 2)), 1)] },
      ],
    },
    results: [
      RU("Número de onda k = 2π/λ", kk, "rad/m"),
      RU("Frecuencia f = v/λ", f, "Hz"),
      RU("Frecuencia angular ω = 2π·f", w, "rad/s"),
      RU("Periodo T = 1/f", 1 / f, "s"),
      RU("Velocidad de propagación v = ω/k", w / kk, "m/s"),
      RU("Velocidad transversal máxima A·ω", A * w, "m/s"),
      ...(stand ? [RU("Separación entre nodos λ/2", lam / 2, "m"), RU("Amplitud en los vientres 2A", 2 * A, "m")] : []),
    ],
  };
}

export function interferencia(p: Record<string, number>): BuiltSim {
  const { A, lam, d, dphi } = p;
  const kk = (2 * PI) / lam,
    w = PI;
  const ph = dphi * RAD;
  const rr1 = (z: string) => `sqrt((x+${num(d / 2)})^2+(${z})^2+0.01)`;
  const rr2 = (z: string) => `sqrt((x-${num(d / 2)})^2+(${z})^2+0.01)`;
  const height = (z: string) => `${num(A)}*(sin(${num(kk)}*${rr1(z)}-${num(w)}*t)/(1+0.1*${rr1(z)})+sin(${num(kk)}*${rr2(z)}-${num(w)}*t+${num(ph)})/(1+0.1*${rr2(z)}))`;
  const a1 = (z: string) => `${num(A)}/(1+0.1*${rr1(z)})`,
    a2 = (z: string) => `${num(A)}/(1+0.1*${rr2(z)})`;
  const amp = (z: string) => `sqrt((${a1(z)})^2+(${a2(z)})^2+2*(${a1(z)})*(${a2(z)})*cos(${num(kk)}*(${rr2(z)}-${rr1(z)})+${num(ph)}))`;
  const nMax = 2 * Math.floor(d / lam) + 1;
  return {
    scene: {
      title: "Interferencia de dos fuentes puntuales (cubeta de ondas)",
      domain: "ondas_fluidos",
      tMax: 8,
      camera: { pos: [14, 11, 16], target: [0, 0, 0] },
      extent: 10,
      bodies: [],
      staticObjects: [
        { type: "surface", expr: height("z"), range: [-10, 10, -10, 10], n: 72, opacity: 0.9 },
        { type: "sphere", pos: [-d / 2, 0, 0], radius: 0.3, color: "#f59e0b" },
        { type: "sphere", pos: [d / 2, 0, 0], radius: 0.3, color: "#f59e0b" },
        { type: "label", text: "Fuente 1", pos: [-d / 2, 1.4, 0] },
        { type: "label", text: "Fuente 2", pos: [d / 2, 1.4, 0] },
      ],
      charts: [
        { title: "Perfil instantáneo en z = 4 m", xLabel: "x (m)", yLabel: "elevación (m)", mode: "space", xRange: [-10, 10], series: [S("y(x, 4, t)", height("4"), 0), S("amplitud", amp("4"), 1), S("−amplitud", `-(${amp("4")})`, 1)] },
      ],
    },
    results: [
      RU("Longitud de onda λ", lam, "m"),
      RU("Diferencia de fase inicial", dphi, "°"),
      R("Máximos (interferencia constructiva)", `|r₁ − r₂| = n·λ ${dphi === 0 ? "" : "(corrida por Δφ)"}`),
      R("Mínimos (interferencia destructiva)", "|r₁ − r₂| = (n + ½)·λ"),
      R("Líneas de máximos entre las fuentes (Δφ = 0)", `${nMax}`),
    ],
  };
}

export function tuberia(p: Record<string, number>): BuiltSim {
  const { r1, v1, P1, rho } = p;
  const r2 = Math.min(p.r2, r1 * 0.9);
  const wd = 2;
  const Rx = (x: number) => r1 - (r1 - r2) * Math.exp(-((x / wd) ** 2));
  const vx = (x: number) => v1 * (r1 / Rx(x)) ** 2;
  // tiempo de tránsito: dx/dτ = v(x) de x = -8 a x = 8
  const dtT = 0.01;
  const XP: number[] = [-8];
  let x = -8;
  for (let i = 0; i < 20000 && x < 8; i++) {
    for (let s = 0; s < 5; s++) {
      const h = dtT / 5;
      const k1 = vx(x),
        k2 = vx(x + (h * k1) / 2);
      x += h * k2;
    }
    XP.push(x);
  }
  const Tc = (XP.length - 1) * dtT;
  const kr = Math.max(1, 0.5 / r1); // exageración radial solo para visualizar tuberías finas
  const NP = 12;
  const Xs = (off: number) => `XP(mod(t+${num(off)},${num(Tc)}))`;
  const Rs = (xe: string) => `(${num(r1)}-${num(r1 - r2)}*exp(-((${xe})/${wd})^2))`;
  const bodies = Array.from({ length: NP }, (_, i) => {
    const off = (i * Tc) / NP,
      phi = i * 2.4;
    const X = Xs(off);
    return {
      id: `q${i}`,
      label: `q${i}`,
      shape: "sphere",
      radius: Math.max(r2 * kr * 0.12, 0.03),
      color: BODY2,
      posExpr: E3(X, `${num(0.6 * kr)}*${Rs(X)}*sin(${num(phi)})`, `${num(0.6 * kr)}*${Rs(X)}*cos(${num(phi)})`),
      velExpr: E3(`${num(v1)}*(${num(r1)}/${Rs(X)})^2`, "0", "0"),
      trail: false,
      showLabel: false,
    };
  });
  const prof: [number, number][] = [];
  for (let i = 0; i <= 80; i++) {
    const xx = -8 + i * 0.2;
    prof.push([xx, Rx(xx) * kr]);
  }
  const v2 = vx(0),
    Q = PI * r1 * r1 * v1;
  const P2 = P1 * 1000 + 0.5 * rho * (v1 * v1 - v2 * v2);
  const vS = `${num(v1)}*(${num(r1)}/${Rs("x")})^2`;
  const PS = `${num(P1)}+0.5*${num(rho)}*(${num(v1 * v1)}-(${vS})^2)/1000`;
  return {
    scene: {
      title: "Tubería con estrechamiento: continuidad y Bernoulli",
      domain: "ondas_fluidos",
      tMax: clamp(Tc * 1.5, 6, 40),
      lengthUnit: "m",
      camera: { pos: [5, 5, 14], target: [0, 0, 0] },
      extent: 8,
      tables: { XP: tableFrom(XP, dtT) },
      staticObjects: [
        { type: "lathe", profile: prof, pos: [0, 0, 0], color: "#38bdf8", opacity: 0.2 },
        { type: "label", text: "Sección 1: A₁, v₁, P₁", pos: [-6, r1 * kr + 0.8, 0] },
        { type: "label", text: "Sección 2 (garganta): A₂, v₂, P₂", pos: [0, r1 * kr + 1.4, 0] },
        ...(kr > 1 ? [{ type: "label", text: `Radios dibujados ×${fmt(kr, 2)} para verlos mejor`, pos: [4, -r1 * kr - 0.8, 0] }] : []),
      ],
      bodies,
      vectors: [0, 4, 8].map((i) => ({ fromBody: `q${i}`, kind: "vel", label: "v del fluido" })),
      charts: [
        { title: "Velocidad del fluido v(x) (continuidad)", xLabel: "x (m)", yLabel: "v (m/s)", mode: "space", xRange: [-8, 8], series: [S("v(x) = v₁·(r₁/r(x))²", vS, 0)] },
        { title: "Presión y términos de Bernoulli", xLabel: "x (m)", yLabel: "kPa", mode: "space", xRange: [-8, 8], series: [S("P(x)", PS, 0), S("½·ρ·v²", `0.5*${num(rho)}*(${vS})^2/1000`, 1), S("P + ½·ρ·v² (constante)", `${num(P1 + (0.5 * rho * v1 * v1) / 1000)}`, 2)] },
      ],
    },
    results: [
      RU("Caudal Q = A₁·v₁", Q, "m³/s"),
      RU("Velocidad en la garganta v₂ = v₁·(A₁/A₂)", v2, "m/s"),
      RU("Presión en la garganta P₂", P2 / 1000, "kPa"),
      RU("Caída de presión P₁ − P₂", (P1 * 1000 - P2) / 1000, "kPa"),
      ...(P2 < 0 ? [R("Aviso", "P₂ < 0: el modelo ideal deja de ser válido (cavitación)")] : []),
    ],
  };
}

/* ============================ BLOQUE 7 ============================ */

export function gas(p: Record<string, number>): BuiltSim {
  const { proc, cvf, n, T1, V1, r } = p;
  const gamma = (cvf + 1) / cvf;
  const P1 = (n * R_GAS * T1) / V1; // kPa (V en litros)
  const tM = 6;
  const state = (s: number) => {
    let V = V1,
      Pp = P1,
      T = T1;
    switch (Math.round(proc)) {
      case 0:
        V = V1 * (1 + (r - 1) * s);
        T = (Pp * V) / (n * R_GAS);
        break;
      case 1:
        Pp = P1 * (1 + (r - 1) * s);
        T = (Pp * V) / (n * R_GAS);
        break;
      case 2:
        V = V1 * Math.pow(r, s);
        Pp = (n * R_GAS * T1) / V;
        break;
      default:
        V = V1 * Math.pow(r, s);
        Pp = P1 * Math.pow(V1 / V, gamma);
        T = (Pp * V) / (n * R_GAS);
    }
    const pr = Math.round(proc);
    const W = pr === 0 ? P1 * (V - V1) : pr === 1 ? 0 : pr === 2 ? n * R_GAS * T1 * Math.log(V / V1) : (P1 * V1 - Pp * V) / (gamma - 1);
    const dU = n * cvf * R_GAS * (T - T1);
    return { V, P: Pp, T, W, dU, Q: dU + W };
  };
  const tb = (k: keyof ReturnType<typeof state>) => makeTable((t) => state(t / tM)[k], tM, 600);
  const end = state(1);
  const Vmax = Math.max(V1, end.V);
  const Tavg = (T1 + end.T) / 2;
  const pistonY = `(0.35+6.6*Vt(t)/${num(Vmax)})`;
  const names = ["Isobárico", "Isócoro", "Isotermo", "Adiabático reversible"];
  const pname = names[clamp(Math.round(proc), 0, 3)];
  const parts = Array.from({ length: 26 }, (_, i) => {
    const q = (a: number) => ((i * a) % 11) / 11;
    const fq = (0.5 + 0.12 * Math.sqrt(Tavg / 300) * (1 + q(7))) * 1.2;
    return {
      id: `g${i}`,
      label: `g${i}`,
      shape: "sphere",
      radius: 0.14,
      color: "#fca5a5",
      posExpr: E3(`1.7*tri(${num(fq * (1 + q(3)))}*t+${num(q(5))})`, `0.2+(${pistonY}-0.45)*(0.5+0.5*tri(${num(fq * (1.1 + q(13)))}*t+${num(q(9))}))`, `1.7*tri(${num(fq * (0.9 + q(5)))}*t+${num(q(2))})`),
      trail: false,
      showLabel: false,
    };
  });
  return {
    scene: {
      title: `Gas ideal: proceso ${pname.toLowerCase()}`,
      domain: "termodinamica",
      tMax: tM,
      lengthUnit: "u",
      camera: { pos: [9, 7, 13], target: [0, 3.6, 0] },
      extent: 8,
      tables: { Vt: tb("V"), Pt: tb("P"), Tt: tb("T"), Wt: tb("W"), Qt: tb("Q"), Ut: tb("dU") },
      staticObjects: [
        { type: "cylinder", pos: [0, 4, 0], size: [4.4, 8, 1], color: "#38bdf8", opacity: 0.12 },
        { type: "label", text: `${pname} · γ = ${fmt(gamma, 3)}`, pos: [0, 9, 0] },
      ],
      bodies: [{ id: "piston", label: "Pistón", shape: "disk", radius: 2.15, size: [0, 0.25, 0], color: "#94a3b8", posExpr: E3("0", pistonY, "0"), trail: false, showLabel: false }, ...parts],
      vectors: [{ fromBody: "piston", kind: "force", label: "Fuerza del gas P·A", expr: E3("0", "Pt(t)", "0"), offset: [0, 0.2, 0], scale: 0 }],
      charts: [
        { title: "Diagrama P–V", xLabel: "V (L)", yLabel: "P (kPa)", mode: "param", xExpr: "Vt(t)", series: [S(`P(V) · ${pname}`, "Pt(t)", 0)] },
        { title: "Temperatura y presión", xLabel: "t (s)", yLabel: "T (K), P (kPa)", mode: "time", series: [S("T (K)", "Tt(t)", 1), S("P (kPa)", "Pt(t)", 0)] },
        { title: "Primer principio: ΔU = Q − W", xLabel: "t (s)", yLabel: "J", mode: "time", series: [S("W (por el gas)", "Wt(t)", 0), S("Q (absorbido)", "Qt(t)", 1), S("ΔU", "Ut(t)", 2)] },
      ],
    },
    results: [
      RU("Estado inicial", P1, "kPa · " + fmt(V1) + " L · " + fmt(T1) + " K", 4),
      R("Estado final", `P₂ = ${fmt(end.P)} kPa ; V₂ = ${fmt(end.V)} L ; T₂ = ${fmt(end.T)} K`),
      RU("Trabajo realizado por el gas W", end.W, "J"),
      RU("Variación de energía interna ΔU = n·C_V·ΔT", end.dU, "J"),
      RU("Calor absorbido Q = ΔU + W", end.Q, "J"),
      R("Convenio", "W es el trabajo realizado POR el gas: ΔU = Q − W"),
    ],
  };
}

export function carnot(p: Record<string, number>): BuiltSim {
  const Th = p.Th;
  const Tc = Math.min(p.Tc, Th - 30);
  const { V1, rv, cvf } = p;
  const n = 1;
  const gamma = (cvf + 1) / cvf;
  const VA = V1,
    VB = V1 * rv;
  const ratio = Math.pow(Th / Tc, 1 / (gamma - 1));
  const VC = VB * ratio,
    VD = VA * ratio;
  const st = (t: number) => {
    const s = clamp(t, 0, 4);
    const k = Math.min(Math.floor(s), 3),
      u = s - k;
    let V: number, T: number;
    if (k === 0) {
      V = VA * Math.pow(VB / VA, u);
      T = Th;
    } else if (k === 1) {
      V = VB * Math.pow(VC / VB, u);
      T = Th * Math.pow(VB / V, gamma - 1);
    } else if (k === 2) {
      V = VC * Math.pow(VD / VC, u);
      T = Tc;
    } else {
      V = VD * Math.pow(VA / VD, u);
      T = Tc * Math.pow(VD / V, gamma - 1);
    }
    return { V, T, P: (n * R_GAS * T) / V };
  };
  const NN = 2000,
    dt = 4 / NN;
  const Wc: number[] = [0],
    Qc: number[] = [0];
  const s0 = st(0);
  for (let i = 1; i <= NN; i++) {
    const a = st((i - 1) * dt),
      b = st(i * dt);
    Wc.push(Wc[i - 1] + 0.5 * (a.P + b.P) * (b.V - a.V));
    Qc.push(n * cvf * R_GAS * (b.T - s0.T) + Wc[i]);
  }
  let Vm = 0,
    Pm = 0;
  for (let i = 0; i <= NN; i++) {
    const q = st(i * dt);
    Vm = Math.max(Vm, q.V);
    Pm = Math.max(Pm, q.P);
  }
  Vm *= 1.05;
  Pm *= 1.1;
  const Tm = Th * 1.1;
  const mapX = "12*Vt(@)/" + num(Vm),
    mapY = "8*Pt(@)/" + num(Pm),
    mapZ = "12*Tt(@)/" + num(Tm);
  const cv = (v: string) => E3(mapX.replace("@", v), mapY.replace("@", v), mapZ.replace("@", v));
  const Qh = n * R_GAS * Th * Math.log(VB / VA),
    Qcc = n * R_GAS * Tc * Math.log(VC / VD);
  const pt = (V: number, T: number) => [(12 * V) / Vm, (8 * ((n * R_GAS * T) / V)) / Pm, (12 * T) / Tm];
  const surf = `clamp(8*(${num(n * R_GAS)}*(z*${num(Tm / 12)})/(x*${num(Vm / 12)}))/${num(Pm)},0,10)`;
  return {
    scene: {
      title: "Ciclo de Carnot sobre la superficie P–V–T",
      domain: "termodinamica",
      tMax: 4,
      lengthUnit: "u. norm.",
      axisLabels: ["V (norm.)", "P (norm.)", "T (norm.)"],
      camera: { pos: [20, 14, 22], target: [6, 3, 6] },
      extent: 12,
      tables: { Vt: makeTable((t) => st(t).V, 4, 800), Tt: makeTable((t) => st(t).T, 4, 800), Pt: makeTable((t) => st(t).P, 4, 800), Wt: tableFrom(Wc, dt), Qt: tableFrom(Qc, dt) },
      staticObjects: [
        { type: "surface", expr: surf, range: [(12 * VA * 0.7) / Vm, 12, (12 * Tc * 0.75) / Tm, 12], n: 52, opacity: 0.55 },
        { type: "curve", curve: cv("u"), uRange: [0, 4], color: "#f8fafc" },
        { type: "label", text: "A", pos: pt(VA, Th) },
        { type: "label", text: "B", pos: pt(VB, Th) },
        { type: "label", text: "C", pos: pt(VC, Tc) },
        { type: "label", text: "D", pos: pt(VD, Tc) },
      ],
      bodies: [{ id: "estado", label: "Estado del gas", shape: "sphere", radius: 0.3, color: "#fde047", posExpr: cv("t"), trail: false }],
      vectors: [],
      charts: [
        { title: "Diagrama P–V del ciclo", xLabel: "V (L)", yLabel: "P (kPa)", mode: "param", xExpr: "Vt(t)", series: [S("ciclo A→B→C→D→A", "Pt(t)", 0)] },
        { title: "Temperatura del gas", xLabel: "t (s)  [1 s por etapa]", yLabel: "T (K)", mode: "time", series: [S("T(t)", "Tt(t)", 1)] },
        { title: "Trabajo y calor acumulados", xLabel: "t (s)", yLabel: "J", mode: "time", series: [S("W acumulado", "Wt(t)", 0), S("Q acumulado", "Qt(t)", 1)] },
      ],
    },
    results: [
      RU("Calor absorbido Q_h = n·R·T_h·ln(V_B/V_A)", Qh, "J"),
      RU("Calor cedido |Q_c| = n·R·T_c·ln(V_C/V_D)", Qcc, "J"),
      RU("Trabajo neto W = Q_h − |Q_c|", Qh - Qcc, "J"),
      RU("Rendimiento η = W / Q_h", ((Qh - Qcc) / Qh) * 100, "%"),
      RU("Rendimiento de Carnot 1 − T_c/T_h", (1 - Tc / Th) * 100, "%"),
      R("Etapas", "A→B isotermo (T_h) · B→C adiabático · C→D isotermo (T_c) · D→A adiabático"),
      RU("Volúmenes V_A, V_B, V_C, V_D", VA, `; ${fmt(VB)} ; ${fmt(VC)} ; ${fmt(VD)} L`),
    ],
  };
}

/* ============================ BLOQUE 8 ============================ */

const PART = [
  { n: "Protón", q: Q_E, m: 1.6726e-27 },
  { n: "Electrón", q: -Q_E, m: 9.109e-31 },
  { n: "Partícula α", q: 2 * Q_E, m: 6.6447e-27 },
  { n: "Ion Na⁺", q: Q_E, m: 3.8175e-26 },
];

export function lorentz(p: Record<string, number>): BuiltSim {
  const { part, v0, gam, B, Ex, Ey } = p;
  const { q, m, n: pn } = PART[clamp(Math.round(part), 0, 3)];
  const v = v0 * 1e6,
    Bt = B * 1e-3,
    ex = Ex * 1e3,
    ey = Ey * 1e3;
  const gm = gam * RAD;
  const vperp = v * sin(gm),
    vpar = v * cos(gm);
  const wc = (Math.abs(q) * Bt) / m;
  const Tc = (2 * PI) / wc;
  const Rc = (m * vperp) / (Math.abs(q) * Bt);
  const Rref = (m * v) / (Math.abs(q) * Bt);
  const { unit, f } = lengthUnitFor(Rref);
  const tMax = 3 * Tc;
  const qm = q / m;
  const { tables } = integrate(
    (_t, y) => [y[3], y[4], y[5], qm * (ex - y[5] * Bt), qm * ey, qm * (y[3] * Bt)],
    [0, 0, 0, 0, vpar, -vperp],
    tMax,
    1800,
    2,
  );
  const sc = (tb: { dt: number; v: number[] }) => ({ dt: tb.dt, v: tb.v.map((x) => x / f) });
  const [X, Y, Z] = [sc(tables[0]), sc(tables[1]), sc(tables[2])];
  const mm = (a: number[]) => [Math.min(...a), Math.max(...a)];
  const [x0, x1] = mm(X.v),
    [y0, y1] = mm(Y.v),
    [z0, z1] = mm(Z.v);
  const rr = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(z0), Math.abs(z1), (0.5 * Rref) / f);
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2,
    cz = (z0 + z1) / 2;
  const ext = Math.max(rr * 2.2, y1 - y0);
  const F = (c: string) => `${num(q)}*(${c})`;
  const vectors: Record<string, unknown>[] = [
    { fromBody: "c", kind: "vel", label: "v" },
    { fromBody: "c", kind: "force", label: "F_L = q(E + v × B)", expr: E3(F(`${num(ex)}-VZ(t)*${num(Bt)}`), F(num(ey)), F(`VX(t)*${num(Bt)}`)) },
    ...[
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].map(([a, b]) => ({ fromPos: [cx + a * rr * 1.7, cy, cz + b * rr * 1.7], kind: "bfield", label: "B", expr: E3("0", num(Bt), "0") })),
  ];
  if (Math.abs(ex) + Math.abs(ey) > 0) vectors.push({ fromPos: [cx, y1 + ext * 0.1, cz], kind: "field", label: "E", expr: E3(num(ex), num(ey), "0") });
  const sp2 = "(VX(t)^2+VY(t)^2+VZ(t)^2)";
  return {
    scene: {
      title: `${pn} en campos eléctrico y magnético uniformes`,
      domain: "electromagnetismo",
      tMax,
      timeScale: tMax / 10,
      lengthUnit: unit,
      axisLabels: ["X", "Y (dirección de B)", "Z"],
      camera: cam(ext * 1.5, cx, cy, cz),
      tables: { X, Y, Z, VX: tables[3], VY: tables[4], VZ: tables[5] },
      staticObjects: [],
      bodies: [{ id: "c", label: pn, shape: "sphere", radius: rr * 0.09, color: q > 0 ? "#fca5a5" : "#93c5fd", posExpr: E3("X(t)", "Y(t)", "Z(t)"), trail: true }],
      vectors,
      charts: [
        { title: "Proyección en el plano perpendicular a B", xLabel: `x (${unit})`, yLabel: `z (${unit})`, mode: "param", xExpr: "X(t)", series: [S("z(x)", "Z(t)", 0)] },
        { title: "Componentes de la velocidad", xLabel: "t (s)", yLabel: "v (10⁶ m/s)", mode: "time", series: [S("vₓ", "VX(t)/1e6", 0), S("v_y (a lo largo de B)", "VY(t)/1e6", 1), S("v_z", "VZ(t)/1e6", 2)] },
        { title: "Energía cinética", xLabel: "t (s)", yLabel: "K (keV)", mode: "time", series: [S("K = ½·m·v²", `0.5*${num(m)}*${sp2}/${num(Q_E)}/1000`, 3)] },
      ],
    },
    results: [
      RU("Radio ciclotrón R = m·v⊥/(|q|·B)", Rc, "m"),
      RU("Frecuencia angular ω_c = |q|·B/m", wc, "rad/s"),
      RU("Periodo T = 2π/ω_c", Tc, "s"),
      RU("Frecuencia f_c", 1 / Tc, "Hz"),
      RU("Componente v⊥ (circular)", vperp, "m/s"),
      RU("Componente v∥ (paso de hélice)", vpar, "m/s"),
      RU("Paso de la hélice p = v∥·T", vpar * Tc, "m"),
      ...(Math.abs(ex) > 0 ? [RU("Velocidad del selector E/B", Math.abs(ex) / Bt, "m/s"), R("Nota", "Con E ≠ 0 el radio de la fórmula solo describe el giro en el sistema que se mueve con la deriva E×B/B²")] : []),
    ],
  };
}

export function coulomb(p: Record<string, number>): BuiltSim {
  const { q1, q2, d, q0, m0, zs } = p;
  const m = m0 * 1e-3;
  const Kc = K_E * 1e-6;
  const src: [number, number, number][] = [
    [-d / 2, 0, q1],
    [d / 2, 0, q2],
  ];
  const field = (x: number, z: number) => {
    let ex = 0,
      ez = 0,
      V = 0;
    for (const [sx, sz, q] of src) {
      const dx = x - sx,
        dz = z - sz;
      const r2 = dx * dx + dz * dz + 0.0025;
      const r = Math.sqrt(r2);
      ex += (Kc * q * dx) / (r2 * r);
      ez += (Kc * q * dz) / (r2 * r);
      V += (Kc * q) / r;
    }
    return { ex, ez, V };
  };
  const mind = (x: number, z: number) => Math.min(...src.map(([sx, sz]) => Math.hypot(x - sx, z - sz)));
  const tMax0 = 8;
  const { tables, tEnd } = integrate(
    (_t, y) => {
      const e = field(y[0], y[1]);
      return [y[2], y[3], (q0 * 1e-6 * e.ex) / m, (q0 * 1e-6 * e.ez) / m];
    },
    [0, zs, 0, 0],
    tMax0,
    1600,
    4,
    (_t, y) => mind(y[0], y[1]) < 0.3,
  );
  const tMax = Math.max(tEnd, 0.5);
  const len = tables[0].v.length;
  const EX: number[] = [],
    EZ: number[] = [],
    KK: number[] = [],
    UU: number[] = [];
  for (let i = 0; i < len; i++) {
    const e = field(tables[0].v[i], tables[1].v[i]);
    EX.push(e.ex);
    EZ.push(e.ez);
    UU.push(q0 * 1e-6 * e.V);
    KK.push(0.5 * m * (tables[2].v[i] ** 2 + tables[3].v[i] ** 2));
  }
  const dt = tables[0].dt;
  const tb = (v: number[]) => tableFrom(v, dt);
  const e0 = field(0, zs);
  const Vs = (Kc * Math.max(Math.abs(q1), Math.abs(q2), 1)) / 0.9 / 3;
  const Vexp = (xx: string, zz: string) => `${num(Kc)}*(${num(q1)}/sqrt((${xx}+${num(d / 2)})^2+(${zz})^2+0.04)+${num(q2)}/sqrt((${xx}-${num(d / 2)})^2+(${zz})^2+0.04))`;
  const grid: { x: number; z: number; ex: number; ez: number; m: number }[] = [];
  let Emax = 0;
  for (let i = -8; i <= 8; i += 2)
    for (let j = -8; j <= 8; j += 2) {
      if (mind(i, j) < 1) continue;
      const e = field(i, j);
      const mg = Math.hypot(e.ex, e.ez);
      Emax = Math.max(Emax, mg);
      grid.push({ x: i, z: j, ex: e.ex, ez: e.ez, m: mg });
    }
  const arrows = grid.map((a) => {
    const L = clamp(1.6 + 0.55 * Math.log10(a.m / Emax + 1e-12), 0.35, 1.6);
    return { fromPos: [a.x, 0.15, a.z], kind: "field", label: "E (longitud logarítmica)", scale: 1, expr: E3(num((a.ex / a.m) * L), "0", num((a.ez / a.m) * L)) };
  });
  const Fmag = (Kc * Math.abs(q1 * q2)) / (d * d);
  const Ym = (4 * Kc * (Math.abs(q1) + Math.abs(q2))) / (d * d) / 1000;
  const Vm = (3 * Kc * (Math.abs(q1) + Math.abs(q2))) / d / 1000;
  return {
    scene: {
      title: "Ley de Coulomb, campo y potencial eléctrico",
      domain: "electromagnetismo",
      tMax,
      lengthUnit: "m",
      extent: 9,
      camera: { pos: [12, 11, 15], target: [0, 0, 0] },
      tables: { X: tables[0], Z: tables[1], VX: tables[2], VZ: tables[3], EX: tb(EX), EZ: tb(EZ), KK: tb(KK), UU: tb(UU) },
      staticObjects: [
        { type: "surface", expr: `clamp((${Vexp("x", "z")})/${num(Vs)},-4,4)`, range: [-9, 9, -9, 9], n: 70, opacity: 0.45 },
        ...src.map(([sx, sz, q]) => ({ type: "sphere", pos: [sx, 0, sz], radius: 0.25 + 0.04 * Math.abs(q), color: q >= 0 ? "#ef4444" : "#3b82f6" })),
        { type: "label", text: `q₁ = ${fmt(q1)} μC`, pos: [-d / 2, 1.3, 0] },
        { type: "label", text: `q₂ = ${fmt(q2)} μC`, pos: [d / 2, 1.3, 0] },
      ],
      bodies: [{ id: "t", label: `q₀ = ${fmt(q0)} μC`, shape: "sphere", radius: 0.22, color: q0 >= 0 ? "#fca5a5" : "#93c5fd", posExpr: E3("X(t)", "0.15", "Z(t)"), velExpr: E3("VX(t)", "0", "VZ(t)"), trail: true }],
      vectors: [
        { fromBody: "t", kind: "vel", label: "v" },
        { fromBody: "t", kind: "force", label: "F = q₀·E", expr: E3(`${num(q0 * 1e-6)}*EX(t)`, "0", `${num(q0 * 1e-6)}*EZ(t)`) },
        { fromBody: "t", kind: "field", label: "E en la carga de prueba", color: "#fde68a", expr: E3("EX(t)", "0", "EZ(t)"), offset: [0, 0.6, 0] },
        ...arrows,
      ],
      charts: [
        { title: "Energías de la carga de prueba", xLabel: "t (s)", yLabel: "E (mJ)", mode: "time", series: [S("K", "1e3*KK(t)", 0), S("U = q₀·V", "1e3*UU(t)", 1), S("E = K + U", "1e3*(KK(t)+UU(t))", 2)] },
        { title: "Potencial V(x) en el eje x", xLabel: "x (m)", yLabel: "V (kV)", mode: "space", xRange: [-9, 9], yRange: [-Vm, Vm], series: [S("V(x)", `1e-3*${num(Kc)}*(${num(q1)}/abs(x+${num(d / 2)})+${num(q2)}/abs(x-${num(d / 2)}))`, 0)] },
        { title: "Campo Eₓ(x) en el eje x", xLabel: "x (m)", yLabel: "Eₓ (kN/C)", mode: "space", xRange: [-9, 9], yRange: [-Ym, Ym], series: [S("Eₓ(x)", `1e-3*${num(Kc)}*(${num(q1)}*sign(x+${num(d / 2)})/(x+${num(d / 2)})^2+${num(q2)}*sign(x-${num(d / 2)})/(x-${num(d / 2)})^2)`, 1)] },
      ],
    },
    results: [
      RU("Fuerza entre q₁ y q₂ (módulo)", Fmag, "N"),
      R("Tipo de interacción", q1 * q2 > 0 ? "Repulsiva (cargas del mismo signo)" : q1 * q2 < 0 ? "Atractiva (cargas de signo opuesto)" : "Sin interacción"),
      RU("Campo en el punto de partida |E|", Math.hypot(e0.ex, e0.ez), "N/C"),
      RU("Potencial en el punto de partida", e0.V, "V"),
      RU("Energía potencial inicial q₀·V", q0 * 1e-6 * e0.V, "J"),
      RU("Energía cinética final", KK[KK.length - 1], "J"),
    ],
  };
}

export function corriente(p: Record<string, number>): BuiltSim {
  const tipo = Math.round(p.tipo);
  const { I, R: Rr, N } = p;
  const Ls = 20;
  const path = (u: number): [number, number, number] =>
    tipo === 0
      ? [0, -13 + 26 * u, 0]
      : tipo === 1
        ? [Rr * cos(2 * PI * u), 0, -Rr * sin(2 * PI * u)]
        : [Rr * cos(2 * PI * N * u), -Ls / 2 + Ls * u, -Rr * sin(2 * PI * N * u)];
  const pathE = (u: string) =>
    tipo === 0
      ? E3("0", `-13+26*(${u})`, "0")
      : tipo === 1
        ? E3(`${num(Rr)}*cos(2*PI*(${u}))`, "0", `-${num(Rr)}*sin(2*PI*(${u}))`)
        : E3(`${num(Rr)}*cos(2*PI*${num(N)}*(${u}))`, `${num(-Ls / 2)}+${num(Ls)}*(${u})`, `-${num(Rr)}*sin(2*PI*${num(N)}*(${u}))`);
  const M = tipo === 1 ? 120 : 40 * N;
  const seg: { mid: [number, number, number]; dl: [number, number, number] }[] = [];
  if (tipo !== 0)
    for (let k = 0; k < M; k++) {
      const a = path(k / M),
        b = path((k + 1) / M);
      seg.push({ mid: [(a[0] + b[0]) * 0.005, (a[1] + b[1]) * 0.005, (a[2] + b[2]) * 0.005], dl: [(b[0] - a[0]) * 0.01, (b[1] - a[1]) * 0.01, (b[2] - a[2]) * 0.01] });
    }
  const Bfield = (x: number, y: number, z: number): [number, number, number] => {
    if (tipo === 0) {
      const rho2 = Math.max((x * 0.01) ** 2 + (z * 0.01) ** 2, 1e-8);
      const c = (MU0 * I) / (2 * PI * rho2);
      return [c * z * 0.01, 0, -c * x * 0.01];
    }
    let bx = 0,
      by = 0,
      bz = 0;
    const r = [x * 0.01, y * 0.01, z * 0.01];
    for (const s of seg) {
      const dx = r[0] - s.mid[0],
        dy = r[1] - s.mid[1],
        dz = r[2] - s.mid[2];
      const d3 = Math.pow(dx * dx + dy * dy + dz * dz + 1e-8, 1.5);
      bx += (s.dl[1] * dz - s.dl[2] * dy) / d3;
      by += (s.dl[2] * dx - s.dl[0] * dz) / d3;
      bz += (s.dl[0] * dy - s.dl[1] * dx) / d3;
    }
    const k = (MU0 * I) / (4 * PI);
    return [k * bx, k * by, k * bz];
  };
  const grid: { pos: [number, number, number]; b: [number, number, number]; m: number }[] = [];
  let Bmax = 0;
  for (let i = -10; i <= 10; i += 2.5)
    for (let j = -10; j <= 10; j += 2.5) {
      const pos: [number, number, number] = tipo === 0 ? [i, 0, j] : [i, j, 0];
      if (tipo === 0 && Math.hypot(i, j) < 1.2) continue;
      const b = Bfield(pos[0], pos[1], pos[2]);
      const m = Math.hypot(...b);
      Bmax = Math.max(Bmax, m);
      grid.push({ pos, b, m });
    }
  const arrows = grid.map((a) => {
    const L = clamp(1.7 + 0.6 * Math.log10(a.m / Bmax + 1e-12), 0.4, 1.7);
    return { fromPos: a.pos, kind: "bfield", label: "B (longitud logarítmica)", scale: 1, expr: E3(num((a.b[0] / a.m) * L), num((a.b[1] / a.m) * L), num((a.b[2] / a.m) * L)) };
  });
  const dtx = 0.1;
  const BX: number[] = [],
    BY: number[] = [];
  for (let i = 0; i <= 200; i++) {
    const s = -10 + i * dtx;
    BX.push(Math.hypot(...Bfield(Math.abs(s) < 0.2 ? 0.2 : s, 0, 0)) * 1e3);
    BY.push(Math.hypot(...Bfield(0, tipo === 0 ? 0 : s, 0)) * 1e3);
  }
  const Bvis = Math.max(...BX.filter((_, i) => Math.abs(-10 + i * dtx) >= 2));
  const n = N / (Ls / 100);
  const carriers = Array.from({ length: 8 }, (_, i) => ({ id: `e${i}`, label: "e", shape: "sphere", radius: 0.22, color: "#fde68a", posExpr: pathE(`mod(t/6+${i / 8},1)`), trail: false, showLabel: false }));
  const dirI: Record<string, unknown> =
    tipo === 0 ? { fromPos: [0.6, 3, 0], expr: E3("0", "2", "0") } : tipo === 1 ? { fromPos: [Rr, 0, 0], expr: E3("0", "0", "-2") } : { fromPos: [Rr, -Ls / 2, 0], expr: E3("0", "0.3", "-2") };
  const names = ["Hilo recto largo", "Espira circular", "Solenoide"];
  const mu0I = MU0 * I;
  const analytic =
    tipo === 0
      ? `${num(mu0I * 1e3)}/(2*PI*max(abs(x),0.2)*0.01)`
      : tipo === 1
        ? `${num(mu0I * 1e3)}*${num((Rr * 0.01) ** 2)}/(2*(${num((Rr * 0.01) ** 2)}+(x*0.01)^2)^1.5)`
        : "0";
  const charts: Record<string, unknown>[] = [
    { title: "|B| a lo largo del eje x (z = 0, y = 0)", xLabel: "x (cm)", yLabel: "B (mT)", mode: "space", xRange: [-10, 10], yRange: [0, Bvis * 1.2], series: [S("|B| calculado (Biot–Savart)", "Bx(x+10)", 0), ...(tipo === 0 ? [S("μ₀·I/(2π·r)", analytic, 1)] : [])] },
  ];
  if (tipo === 0) charts.push({ title: "|B| frente a la corriente (r = 5 cm)", xLabel: "I (A)", yLabel: "B (mT)", mode: "space", xRange: [0, 50], series: [S("B = μ₀·I/(2π·r)", `${num(MU0 * 1e3)}*x/(2*PI*0.05)`, 2)] });
  else
    charts.push({
      title: "|B| a lo largo del eje de simetría (eje y)",
      xLabel: "y (cm)",
      yLabel: "B (mT)",
      mode: "space",
      xRange: [-10, 10],
      series: [S("|B| calculado (Biot–Savart)", "By(x+10)", 0), S(tipo === 1 ? "μ₀·I·R²/(2(R²+y²)^{3/2})" : "μ₀·n·I (solenoide ideal)", tipo === 1 ? analytic : num(MU0 * n * I * 1e3), 1)],
    });
  const Bc = tipo === 0 ? (MU0 * I) / (2 * PI * 0.05) : tipo === 1 ? (MU0 * I) / (2 * Rr * 0.01) : MU0 * n * I;
  return {
    scene: {
      title: `Campo magnético de una corriente: ${names[tipo].toLowerCase()}`,
      domain: "electromagnetismo",
      tMax: 6,
      lengthUnit: "cm",
      extent: 12,
      camera: { pos: [15, 12, 20], target: [0, 0, 0] },
      tables: { Bx: tableFrom(BX, dtx), By: tableFrom(BY, dtx) },
      staticObjects: [
        tipo === 0 ? { type: "cylinder", pos: [0, 0, 0], size: [0.5, 26, 1], color: "#b45309", opacity: 1 } : { type: "curve", curve: pathE("u"), uRange: [0, 1], color: "#f59e0b" },
        { type: "label", text: names[tipo], pos: [0, 14, 0] },
      ],
      bodies: carriers,
      vectors: [{ ...dirI, kind: "custom", label: "I (sentido convencional)", color: "#f8fafc", scale: 1 }, ...arrows],
      charts,
    },
    results: [
      tipo === 0
        ? RU("B a 5 cm del hilo: μ₀·I/(2π·r)", Bc * 1e3, "mT")
        : tipo === 1
          ? RU("B en el centro de la espira: μ₀·I/(2R)", Bc * 1e3, "mT")
          : RU("B en el interior (ideal): μ₀·n·I", Bc * 1e3, "mT"),
      ...(tipo === 2 ? [RU("Espiras por metro n", n, "m⁻¹")] : []),
      R("Dirección", "Regla de la mano derecha: el pulgar sigue la corriente y los dedos indican el sentido de B"),
      RU("Valor numérico máximo en la malla", Bmax * 1e3, "mT"),
    ],
  };
}

export function faraday(p: Record<string, number>): BuiltSim {
  const { B, a, N, f, Rc } = p;
  const w = 2 * PI * f;
  const tMax = 2 / f;
  const A = a * a;
  const Phi = `${num(B * A)}*cos(${num(w)}*t)`;
  const em = N * B * A * w;
  const bAr = [-0.4, 0, 0.4].flatMap((y) => [-0.4, 0, 0.4].map((z) => ({ fromPos: [-1.7 * a, y * a, z * a], kind: "bfield", label: "B", expr: E3(num(B), "0", "0") })));
  return {
    scene: {
      title: "Ley de Faraday-Lenz: espira que gira en un campo uniforme",
      domain: "electromagnetismo",
      tMax,
      lengthUnit: "m",
      camera: cam(a * 3.2, 0, 0, 0),
      staticObjects: [
        { type: "axis", pos: [0, -a * 0.9, 0], size: [0, a * 1.8, 0], color: "#94a3b8" },
        { type: "label", text: "Eje de giro", pos: [0, a * 1.1, 0] },
      ],
      bodies: [{ id: "e", label: "Espira", shape: "box", size: [a * 0.03, a, a], color: BODY2, opacity: 0.6, posExpr: E3("0"), rotExpr: E3("0", `${num(w)}*t`, "0"), trail: false }],
      vectors: [...bAr, { fromPos: [0, 0, 0], kind: "custom", label: "A (normal a la espira)", color: "#f8fafc", scale: 1, expr: E3(`${num(a)}*cos(${num(w)}*t)`, "0", `-${num(a)}*sin(${num(w)}*t)`) }],
      charts: [
        { title: "Flujo magnético por espira", xLabel: "t (s)", yLabel: "Φ_B (Wb)", mode: "time", series: [S("Φ_B = B·A·cos(ω t)", Phi, 0)] },
        { title: "Fuerza electromotriz inducida", xLabel: "t (s)", yLabel: "ε (V)", mode: "time", series: [S("ε = −N·dΦ/dt", `${num(em)}*sin(${num(w)}*t)`, 1)] },
        { title: "Corriente inducida y potencia disipada", xLabel: "t (s)", yLabel: "I (A), P (W)", mode: "time", series: [S("I = ε/R", `${num(em / Rc)}*sin(${num(w)}*t)`, 2), S("P = ε²/R", `${num(em * em / Rc)}*sin(${num(w)}*t)^2`, 3)] },
      ],
    },
    results: [
      RU("Área de la espira A", A, "m²"),
      RU("Flujo máximo por espira B·A", B * A, "Wb"),
      RU("fem máxima N·B·A·ω", em, "V"),
      RU("Corriente máxima ε/R", em / Rc, "A"),
      RU("Potencia media ε_max²/(2R)", (em * em) / (2 * Rc), "W"),
      R("Ley de Lenz", "La corriente inducida crea un campo que se opone a la variación del flujo"),
    ],
  };
}

/* ============================ DEFINICIONES ============================ */

export const SIMS_2: Record<string, SimDef[]> = {
  gravitacion: [
    {
      id: "orbita",
      title: "Órbitas keplerianas",
      description: "Satélite en una órbita elíptica de semieje mayor a y excentricidad e. Observa la velocidad areolar constante (2.ª ley), la conservación de la energía mecánica y las componentes intrínsecas de la aceleración.",
      params: [P("a", "Semieje mayor a", "Mm", 12, 80, 1, 24), P("e", "Excentricidad e", "", 0, 0.85, 0.01, 0.4), P("Mf", "Masa central M / M_Tierra", "", 0.3, 4, 0.1, 1)],
      build: orbita,
    },
    {
      id: "escape",
      title: "Velocidad de escape y tipo de trayectoria",
      description: "Lanzamiento tangencial desde r₀. Si v₀ < v_circ la órbita es elíptica (puede chocar), v₀ = v_circ circular, v_circ < v₀ < v_esc elíptica, v₀ ≥ v_esc no ligada.",
      params: [P("r0", "Distancia inicial r₀", "Mm", 6.8, 30, 0.1, 8), P("ratio", "Razón v₀ / v_circular", "", 0.4, 1.7, 0.01, 1.1)],
      build: escape_,
    },
  ],
  ondas_fluidos: [
    {
      id: "mas",
      title: "MAS: masa-resorte",
      description: "x(t) = A·cos(ω t + φ₀). La aceleración es siempre proporcional y opuesta al desplazamiento; la energía total es constante y se reparte entre K y U.",
      params: [P("A", "Amplitud A", "m", 0.2, 3, 0.05, 1.5), P("k", "Constante k", "N/m", 1, 100, 1, 20), P("m", "Masa m", "kg", 0.2, 10, 0.1, 2), P("phi", "Fase inicial φ₀", "°", -180, 180, 5, 0)],
      build: mas,
    },
    {
      id: "pendulo",
      title: "Péndulo simple (no lineal)",
      description: "Integración numérica de θ'' = −(g/L)·sen θ comparada con la aproximación armónica. Para amplitudes grandes el periodo aumenta y la aproximación se desfasa.",
      params: [P("L", "Longitud L", "m", 0.5, 5, 0.1, 2), P("th0", "Amplitud θ₀", "°", 5, 120, 1, 40)],
      build: pendulo,
    },
    {
      id: "onda",
      title: "Ondas armónicas y estacionarias",
      description: "Onda viajera y(x, t) = A·sen(k x − ω t) y onda estacionaria como suma de dos ondas que se propagan en sentidos opuestos (nodos y vientres).",
      params: [P("A", "Amplitud A", "m", 0.2, 2, 0.05, 0.8), P("lam", "Longitud de onda λ", "m", 1, 10, 0.1, 4), P("v", "Velocidad de propagación v", "m/s", 1, 10, 0.1, 4), P("modo", "Tipo de onda", "", 0, 1, 1, 0, [{ value: 0, label: "Viajera" }, { value: 1, label: "Estacionaria" }])],
      build: onda,
    },
    {
      id: "interferencia",
      title: "Interferencia de dos fuentes (superficie 3D)",
      description: "Dos fuentes coherentes en una cubeta de ondas. La elevación de la superficie es la superposición de ambas ondas; los máximos se dan donde la diferencia de caminos es un número entero de longitudes de onda.",
      params: [P("A", "Amplitud por fuente", "m", 0.2, 1, 0.05, 0.5), P("lam", "Longitud de onda λ", "m", 1, 6, 0.1, 3), P("d", "Separación entre fuentes", "m", 1, 12, 0.5, 6), P("dphi", "Diferencia de fase Δφ", "°", 0, 180, 5, 0)],
      build: interferencia,
    },
    {
      id: "tuberia",
      title: "Continuidad y Bernoulli",
      description: "Fluido ideal en una tubería con un estrechamiento. Donde la sección disminuye, la velocidad aumenta (A₁v₁ = A₂v₂) y la presión baja (Bernoulli).",
      params: [P("r1", "Radio de la sección ancha r₁", "m", 0.2, 1, 0.05, 0.5), P("r2", "Radio de la garganta r₂", "m", 0.1, 0.5, 0.05, 0.2), P("v1", "Velocidad v₁", "m/s", 0.5, 6, 0.1, 2), P("P1", "Presión P₁", "kPa", 50, 500, 5, 200), P("rho", "Densidad ρ", "kg/m³", 700, 1400, 10, 1000)],
      build: tuberia,
    },
  ],
  termodinamica: [
    {
      id: "gas",
      title: "Procesos de un gas ideal (pistón)",
      description: "Gas en un cilindro con pistón móvil. Elige el proceso y observa el diagrama P–V (el área es el trabajo), la agitación molecular y el balance ΔU = Q − W.",
      params: [P("proc", "Proceso", "", 0, 3, 1, 0, [{ value: 0, label: "Isobárico" }, { value: 1, label: "Isócoro" }, { value: 2, label: "Isotermo" }, { value: 3, label: "Adiabático" }]), P("cvf", "Gas", "", 1.5, 2.5, 1, 1.5, [{ value: 1.5, label: "Monoatómico (C_V = 3R/2)" }, { value: 2.5, label: "Diatómico (C_V = 5R/2)" }]), P("n", "Cantidad n", "mol", 0.2, 3, 0.1, 1), P("T1", "Temperatura inicial T₁", "K", 200, 600, 5, 300), P("V1", "Volumen inicial V₁", "L", 2, 30, 0.5, 10), P("r", "Razón final (V₂/V₁, o P₂/P₁ en isócoro)", "", 0.3, 3, 0.05, 2)],
      build: gas,
    },
    {
      id: "carnot",
      title: "Ciclo de Carnot en la superficie P–V–T",
      description: "Dos isotermas y dos adiabáticas dibujadas sobre la superficie del gas ideal P(V, T). El rendimiento depende solo de las temperaturas: η = 1 − T_c/T_h.",
      params: [P("Th", "Temperatura caliente T_h", "K", 350, 900, 10, 600), P("Tc", "Temperatura fría T_c", "K", 150, 400, 10, 300), P("V1", "Volumen inicial V_A", "L", 2, 10, 0.5, 4), P("rv", "Expansión isoterma V_B/V_A", "", 1.5, 5, 0.1, 2.5), P("cvf", "Gas", "", 1.5, 2.5, 1, 1.5, [{ value: 1.5, label: "Monoatómico" }, { value: 2.5, label: "Diatómico" }])],
      build: carnot,
    },
  ],
  electromagnetismo: [
    {
      id: "lorentz",
      title: "Fuerza de Lorentz: carga en E y B uniformes",
      description: "B apunta en el eje Y. Con E = 0 y v ⟂ B la trayectoria es circular; con componente paralela es helicoidal; con E y v ⟂ B ajustados (E = v·B) actúa como selector de velocidades.",
      params: [P("part", "Partícula", "", 0, 3, 1, 0, PART.map((x, i) => ({ value: i, label: x.n }))), P("v0", "Velocidad v₀", "10⁶ m/s", 0.1, 10, 0.1, 1), P("gam", "Ángulo entre v y B", "°", 5, 90, 1, 60), P("B", "Campo magnético B", "mT", 10, 500, 5, 100), P("Ex", "Campo eléctrico Eₓ", "kV/m", -500, 500, 5, 0), P("Ey", "Campo eléctrico E_y", "kV/m", -500, 500, 5, 0)],
      build: lorentz,
    },
    {
      id: "coulomb",
      title: "Campo y potencial de dos cargas",
      description: "Campo eléctrico (flechas amarillas, longitud logarítmica) y superficie de potencial de dos cargas puntuales. Una carga de prueba se libera desde el reposo y se mueve bajo la fuerza de Coulomb.",
      params: [P("q1", "Carga q₁", "μC", -10, 10, 0.5, 4), P("q2", "Carga q₂", "μC", -10, 10, 0.5, -4), P("d", "Separación d", "m", 2, 10, 0.5, 5), P("q0", "Carga de prueba q₀", "μC", -3, 3, 0.1, 1), P("m0", "Masa de la carga de prueba", "g", 1, 50, 1, 5), P("zs", "Posición inicial z de la carga de prueba", "m", 0.5, 6, 0.1, 2.5)],
      build: coulomb,
    },
    {
      id: "corriente",
      title: "Campo magnético de corrientes",
      description: "Campo B calculado con la ley de Biot–Savart para un hilo, una espira y un solenoide. Las flechas azules muestran el campo (longitud logarítmica); las esferas amarillas representan el sentido de la corriente.",
      params: [P("tipo", "Conductor", "", 0, 2, 1, 1, [{ value: 0, label: "Hilo recto largo" }, { value: 1, label: "Espira circular" }, { value: 2, label: "Solenoide" }]), P("I", "Corriente I", "A", 1, 50, 1, 10), P("R", "Radio R (espira / solenoide)", "cm", 2, 8, 0.5, 5), P("N", "Número de espiras (solenoide)", "", 4, 20, 1, 10)],
      build: corriente,
    },
    {
      id: "faraday",
      title: "Inducción de Faraday-Lenz",
      description: "Una espira gira en un campo magnético uniforme. El flujo Φ_B = B·A·cos(ω t) varía y la fem inducida es ε = N·B·A·ω·sen(ω t) (alterna).",
      params: [P("B", "Campo B", "T", 0.1, 2, 0.05, 0.8), P("a", "Lado de la espira a", "m", 0.1, 1, 0.05, 0.5), P("N", "Número de espiras N", "", 1, 200, 1, 20), P("f", "Frecuencia de giro f", "Hz", 0.2, 3, 0.1, 0.5), P("Rc", "Resistencia del circuito R", "Ω", 1, 100, 1, 10)],
      build: faraday,
    },
  ],
};

void BODY3;
