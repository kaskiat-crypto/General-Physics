/**
 * Simuladores de los bloques 1 a 4: cinemática, dinámica, energía y sólido rígido.
 * Cada constructor recibe los parámetros del usuario y devuelve la escena JSON (mismo esquema que usa la IA)
 * junto con los resultados numéricos calculados con las ecuaciones del temario.
 */
import type { BuiltSim, SimDef } from "./types";
import { G0, RAD, num, findRoots, makeTable, tableFrom } from "./physics";
import { fmt } from "./format";
import { BODY1, BODY2, BODY3, BODY4, VC, P, E3, cam, S, R, RU, clamp } from "./simutil";

const g = G0;
const sin = Math.sin,
  cos = Math.cos,
  PI = Math.PI;

/* ============================ BLOQUE 1 ============================ */

export function tiro(p: Record<string, number>): BuiltSim {
  const { v0, theta, phi, y0 } = p;
  const gg = p.g ?? g;
  const th = theta * RAD,
    ph = phi * RAD;
  const vh = v0 * cos(th),
    vy0 = v0 * sin(th);
  const vx0 = vh * cos(ph),
    vz0 = vh * sin(ph);
  const T = Math.max((vy0 + Math.sqrt(vy0 * vy0 + 2 * gg * y0)) / gg, 0.2);
  const Rg = vh * T;
  const tap = vy0 > 0 ? vy0 / gg : 0;
  const H = y0 + (vy0 > 0 ? (vy0 * vy0) / (2 * gg) : 0);
  const vimp = Math.hypot(vh, vy0 - gg * T);
  const E = Math.max(Rg, H, 5);
  const Y = `${num(y0)}+${num(vy0)}*t-0.5*${num(gg)}*t^2`;
  const vyE = `${num(vy0)}-${num(gg)}*t`;
  const apex: [number, number, number] = [vx0 * tap, H, vz0 * tap];
  return {
    scene: {
      title: "Tiro parabólico oblicuo en 3D",
      domain: "cinematica",
      tMax: T,
      camera: cam(E * 0.95, Rg * 0.35 * cos(ph), H * 0.3, Rg * 0.35 * sin(ph)),
      staticObjects: [
        { type: "curve", curve: E3(`${num(vx0)}*u`, "0", `${num(vz0)}*u`), uRange: [0, T], color: "#64748b" },
        { type: "polyline", points: [[apex[0], 0, apex[2]], apex], color: "#64748b" },
        { type: "sphere", pos: [vx0 * T, 0, vz0 * T], radius: E * 0.022, color: "#f87171" },
        { type: "label", text: "Impacto", pos: [vx0 * T, E * 0.07, vz0 * T] },
        { type: "label", text: "Altura máxima", pos: [apex[0], apex[1] + E * 0.07, apex[2]] },
      ],
      bodies: [
        {
          id: "m",
          label: "Proyectil",
          shape: "sphere",
          color: BODY1,
          posExpr: E3(`${num(vx0)}*t`, Y, `${num(vz0)}*t`),
          velExpr: E3(num(vx0), vyE, num(vz0)),
          accExpr: E3("0", num(-gg), "0"),
          trail: true,
        },
      ],
      vectors: [
        { fromBody: "m", kind: "vel", label: "v" },
        { fromBody: "m", kind: "acc", label: "a = g" },
        { fromBody: "m", kind: "acc_t", label: "aₜ" },
        { fromBody: "m", kind: "acc_n", label: "aₙ" },
        { fromBody: "m", kind: "pos", label: "r" },
      ],
      charts: [
        {
          title: "Coordenadas x(t), y(t), z(t)",
          xLabel: "t (s)",
          yLabel: "posición (m)",
          mode: "time",
          series: [S("x(t)", `${num(vx0)}*t`, 0), S("y(t)", Y, 1), S("z(t)", `${num(vz0)}*t`, 2)],
        },
        {
          title: "Trayectoria en el plano vertical",
          xLabel: "distancia horizontal (m)",
          yLabel: "y (m)",
          mode: "param",
          xExpr: `${num(vh)}*t`,
          series: [S("y(x)", Y, 0)],
        },
        {
          title: "Velocidad",
          xLabel: "t (s)",
          yLabel: "velocidad (m/s)",
          mode: "time",
          series: [
            S("vₓ (horizontal)", num(vh), 0),
            S("v_y", vyE, 1),
            S("|v|", `sqrt(${num(vh)}^2+(${vyE})^2)`, 2),
          ],
        },
        {
          title: "Aceleración tangencial y normal",
          xLabel: "t (s)",
          yLabel: "aceleración (m/s²)",
          mode: "time",
          series: [
            S("aₜ = dv/dt", `-${num(gg)}*(${vyE})/sqrt(${num(vh)}^2+(${vyE})^2+1e-12)`, 3),
            S("aₙ = v²/ρ", `${num(gg)}*${num(vh)}/sqrt(${num(vh)}^2+(${vyE})^2+1e-12)`, 4),
          ],
        },
      ],
    },
    results: [
      RU("Tiempo de vuelo", T, "s"),
      RU("Alcance horizontal", Rg, "m"),
      RU("Altura máxima", H, "m"),
      RU("Instante de altura máxima", tap, "s"),
      RU("Velocidad de impacto", vimp, "m/s"),
      R("Componentes iniciales", `vₓ = ${fmt(vx0)} ; v_y = ${fmt(vy0)} ; v_z = ${fmt(vz0)} m/s`),
    ],
  };
}

export function encuentro(p: Record<string, number>): BuiltSim {
  const { vA, x0A, xB0, aB, v0B, t0 } = p;
  const xA = (t: number) => x0A + vA * t;
  const xB = (t: number) => {
    const s = Math.max(t - t0, 0);
    return xB0 + v0B * s + 0.5 * aB * s * s;
  };
  const roots = findRoots((t) => xB(t) - xA(t), 0, 120, 12000);
  const tMax = clamp((roots.length ? roots[roots.length - 1] : 12) * 1.35 + 1, 6, 120);
  const xs = [x0A, xB0, xA(tMax), xB(tMax)];
  const xmin = Math.min(...xs) - 4,
    xmax = Math.max(...xs) + 4;
  const cx = (xmin + xmax) / 2,
    span = xmax - xmin;
  const dB = `max(t-${num(t0)},0)`;
  const XB = `${num(xB0)}+${num(v0B)}*${dB}+0.5*${num(aB)}*${dB}^2`;
  const XA = `${num(x0A)}+${num(vA)}*t`;
  const VB = `step(t-${num(t0)})*(${num(v0B)}+${num(aB)}*(t-${num(t0)}))`;
  const statics: Record<string, unknown>[] = [
    { type: "plane", pos: [cx, 0, -1.3], size: [span * 1.1, 0, 2], color: "#334155", opacity: 0.6 },
    { type: "plane", pos: [cx, 0, 1.3], size: [span * 1.1, 0, 2], color: "#334155", opacity: 0.6 },
    { type: "label", text: "Móvil A (MRU)", pos: [xmin + span * 0.12, 1.6, -1.3] },
    { type: "label", text: "Móvil B (MRUA)", pos: [xmin + span * 0.12, 1.6, 1.3] },
  ];
  if (roots.length) {
    const xe = xA(roots[0]);
    statics.push({ type: "box", pos: [xe, 1.2, 0], size: [0.25, 2.4, 3.8], color: "#ef4444", opacity: 0.35 });
    statics.push({ type: "label", text: `Encuentro en x = ${fmt(xe, 4)} m`, pos: [xe, 3.2, 0] });
  }
  return {
    scene: {
      title: "Persecución / encuentro: MRU frente a MRUA",
      domain: "cinematica",
      tMax,
      camera: { pos: [cx + span * 0.12, span * 0.28, span * 0.55], target: [cx, 0, 0] },
      staticObjects: statics,
      bodies: [
        { id: "A", label: "A (MRU)", shape: "box", size: [1.8, 0.8, 1], color: BODY1, posExpr: E3(XA, "0.45", "-1.3"), velExpr: E3(num(vA)), accExpr: E3("0"), trail: false },
        { id: "B", label: "B (MRUA)", shape: "box", size: [1.8, 0.8, 1], color: BODY2, posExpr: E3(XB, "0.45", "1.3"), velExpr: E3(VB), accExpr: E3(`step(t-${num(t0)})*${num(aB)}`), trail: false },
      ],
      vectors: [
        { fromBody: "A", kind: "vel", label: "v_A", color: VC.vel },
        { fromBody: "B", kind: "vel", label: "v_B", color: VC.vel2 },
        { fromBody: "B", kind: "acc", label: "a_B", color: VC.acc },
      ],
      charts: [
        { title: "Posición x(t) de ambos móviles", xLabel: "t (s)", yLabel: "x (m)", mode: "time", series: [S("x_A = x₀A + v·t", XA, 0), S("x_B (MRUA)", XB, 1)] },
        { title: "Velocidades", xLabel: "t (s)", yLabel: "v (m/s)", mode: "time", series: [S("v_A", num(vA), 0), S("v_B", VB, 1)] },
        { title: "Separación x_B − x_A", xLabel: "t (s)", yLabel: "Δx (m)", mode: "time", series: [S("x_B − x_A", `(${XB})-(${XA})`, 2), S("0", "0", 7)] },
      ],
    },
    results: roots.length
      ? [
          ...roots.slice(0, 2).map((r, i) => RU(`Instante de encuentro ${i + 1}`, r, "s")),
          RU("Posición del primer encuentro", xA(roots[0]), "m"),
          RU("Velocidad de B en ese instante", Math.max(roots[0] - t0, 0) > 0 ? v0B + aB * (roots[0] - t0) : 0, "m/s"),
        ]
      : [R("Encuentro", "Con estos datos los móviles no llegan a encontrarse")],
  };
}

export function circular(p: Record<string, number>): BuiltSim {
  const { R: Rr, w0, al, tm } = p;
  const TH = `${num(w0)}*t+0.5*${num(al)}*t^2`;
  const wf = w0 + al * tm;
  const thf = w0 * tm + 0.5 * al * tm * tm;
  return {
    scene: {
      title: "Movimiento circular uniformemente acelerado",
      domain: "cinematica",
      tMax: tm,
      camera: cam(Rr * 1.3, 0, 0, 0),
      staticObjects: [
        { type: "curve", curve: E3(`${num(Rr)}*cos(u)`, "0", `-${num(Rr)}*sin(u)`), uRange: [0, 2 * PI], color: "#64748b" },
        { type: "link", from: [0, 0, 0], toBody: "m", style: "line", color: "#94a3b8" },
      ],
      bodies: [{ id: "m", label: "Partícula", shape: "sphere", color: BODY1, posExpr: E3(`${num(Rr)}*cos(${TH})`, "0", `-${num(Rr)}*sin(${TH})`), trail: false }],
      vectors: [
        { fromBody: "m", kind: "vel", label: "v" },
        { fromBody: "m", kind: "acc_t", label: "aₜ = α·R" },
        { fromBody: "m", kind: "acc_n", label: "a_c = ω²·R" },
        { fromBody: "m", kind: "acc", label: "a" },
        { fromPos: [0, 0, 0], kind: "omega", label: "ω", expr: E3("0", `${num(w0)}+${num(al)}*t`, "0") },
        { fromBody: "m", kind: "pos", label: "r" },
      ],
      charts: [
        { title: "Magnitudes angulares", xLabel: "t (s)", yLabel: "θ (rad), ω (rad/s)", mode: "time", series: [S("θ(t)", TH, 0), S("ω(t)", `${num(w0)}+${num(al)}*t`, 1), S("α", num(al), 2)] },
        {
          title: "Magnitudes lineales",
          xLabel: "t (s)",
          yLabel: "v (m/s), a (m/s²)",
          mode: "time",
          series: [
            S("v = ω·R", `(${num(w0)}+${num(al)}*t)*${num(Rr)}`, 0),
            S("a_c = ω²·R", `(${num(w0)}+${num(al)}*t)^2*${num(Rr)}`, 1),
            S("aₜ = α·R", `${num(al)}*${num(Rr)}`, 2),
          ],
        },
      ],
    },
    results: [
      RU("Velocidad angular final ω", wf, "rad/s"),
      RU("Ángulo recorrido θ", thf, "rad"),
      RU("Número de vueltas", thf / (2 * PI), ""),
      RU("Velocidad lineal final v = ω·R", wf * Rr, "m/s"),
      RU("Aceleración centrípeta final", wf * wf * Rr, "m/s²"),
      RU("Aceleración tangencial α·R", al * Rr, "m/s²"),
    ],
  };
}

export function relativa(p: Record<string, number>): BuiltSim {
  const { vb, beta, vr, W } = p;
  const b = beta * RAD;
  const rel = [-vb * sin(b), 0, -vb * cos(b)];
  const tot = [vr + rel[0], 0, rel[2]];
  const T = W / (vb * cos(b));
  const drift = tot[0] * T;
  const L = Math.abs(drift) + 60;
  return {
    scene: {
      title: "Velocidad relativa: bote que cruza un río",
      domain: "cinematica",
      tMax: T,
      camera: { pos: [drift / 2 + W * 0.2, W * 0.9, W * 1.1], target: [drift / 2, 0, 0] },
      staticObjects: [
        { type: "plane", pos: [drift / 2, 0, 0], size: [L, 0, W], color: "#1d4ed8", opacity: 0.28 },
        { type: "box", pos: [drift / 2, 0.3, W / 2 + 0.7], size: [L, 0.6, 1.4], color: "#4d7c0f" },
        { type: "box", pos: [drift / 2, 0.3, -W / 2 - 0.7], size: [L, 0.6, 1.4], color: "#4d7c0f" },
        { type: "label", text: "Orilla de salida", pos: [drift / 2, 1.5, W / 2 + 0.7] },
        { type: "label", text: "Orilla de llegada", pos: [drift / 2, 1.5, -W / 2 - 0.7] },
      ],
      bodies: [{ id: "A", label: "Bote", shape: "box", size: [2.4, 0.7, 1], color: BODY2, posExpr: E3(`${num(tot[0])}*t`, "0.35", `${num(W / 2)}+${num(tot[2])}*t`), trail: true }],
      vectors: [
        { fromBody: "A", kind: "vel", label: "v bote/agua", color: VC.vel, expr: E3(num(rel[0]), "0", num(rel[2])) },
        { fromBody: "A", kind: "vel", label: "v agua/tierra", color: VC.force, expr: E3(num(vr), "0", "0") },
        { fromBody: "A", kind: "vel", label: "v bote/tierra", color: "#f472b6", expr: E3(num(tot[0]), "0", num(tot[2])) },
      ],
      charts: [
        { title: "Trayectoria respecto a tierra (x–z)", xLabel: "x (m)", yLabel: "z (m)", mode: "param", xExpr: `${num(tot[0])}*t`, series: [S("z(x)", `${num(W / 2)}+${num(tot[2])}*t`, 0)] },
        { title: "Posición en cada eje", xLabel: "t (s)", yLabel: "m", mode: "time", series: [S("x(t) deriva", `${num(tot[0])}*t`, 1), S("avance transversal", `-${num(tot[2])}*t`, 2)] },
      ],
    },
    results: [
      RU("Tiempo de cruce", T, "s"),
      RU("Deriva aguas abajo (x final)", drift, "m"),
      RU("Velocidad respecto a tierra |v_A,C|", Math.hypot(tot[0], tot[2]), "m/s"),
      RU("Ángulo de la trayectoria con la perpendicular", (Math.atan2(Math.abs(tot[0]), Math.abs(tot[2]))) / RAD, "°"),
    ],
  };
}

/* ============================ BLOQUE 2 ============================ */

export function plano(p: Record<string, number>): BuiltSim {
  const { m, alpha, mus, v0, s0 } = p;
  const muk = Math.min(p.muk, mus);
  const a = alpha * RAD;
  const L = 14,
    Lh = L * cos(a),
    H = L * sin(a),
    h = 0.8;
  const N = m * g * cos(a),
    Pp = m * g * sin(a),
    fk = muk * N;
  const slide = Math.tan(a) > mus;
  const a1 = g * (sin(a) + muk * cos(a));
  const a2 = g * (sin(a) - muk * cos(a));
  const t1 = v0 > 0 ? v0 / a1 : 0;
  const s1 = v0 > 0 ? (v0 * v0) / (2 * a1) : 0;
  let tMax = 4 + t1;
  if (slide) tMax = t1 + Math.sqrt((2 * Math.max(s0 + s1 - 0.5, 0.5)) / a2) + 0.4;
  tMax = clamp(tMax, 3, 25);
  const sl = slide ? 1 : 0;
  const SR = `if(t<${num(t1)},${num(v0)}*t-0.5*${num(a1)}*t^2,${num(s1)}-${sl}*0.5*${num(a2)}*(t-${num(t1)})^2)`;
  const SS = `min(max(${num(s0)}+${SR},0.5),${num(L - 0.5)})`;
  const VS = `if(t<${num(t1)},${num(v0)}-${num(a1)}*t,-${sl}*${num(a2)}*(t-${num(t1)}))`;
  const AS = `if(t<${num(t1)},-${num(a1)},-${sl}*${num(a2)})`;
  const FF = `if(t<${num(t1)},-${num(fk)},${slide ? num(fk) : num(Pp)})`;
  const ca = num(cos(a)),
    sa = num(sin(a));
  return {
    scene: {
      title: "Bloque en plano inclinado con rozamiento",
      domain: "dinamica",
      tMax,
      camera: cam(L * 0.85, Lh * 0.45, H * 0.35, 0),
      staticObjects: [
        { type: "incline", pos: [0, 0, 0], size: [Lh, H, 3.2], color: "#334155" },
        { type: "label", text: `α = ${fmt(alpha, 3)}°`, pos: [Lh * 0.82, 0.5, 1.9] },
      ],
      bodies: [
        {
          id: "b",
          label: "Bloque",
          shape: "box",
          size: [1.4, h, 1.2],
          color: BODY2,
          posExpr: E3(`(${SS})*${ca}-${num(h / 2)}*${sa}`, `(${SS})*${sa}+${num(h / 2)}*${ca}`, "0"),
          velExpr: E3(`(${VS})*${ca}`, `(${VS})*${sa}`, "0"),
          accExpr: E3(`(${AS})*${ca}`, `(${AS})*${sa}`, "0"),
          rotExpr: E3("0", "0", num(a)),
          trail: false,
        },
      ],
      vectors: [
        { fromBody: "b", kind: "vel", label: "v" },
        { fromBody: "b", kind: "acc", label: "a" },
        { fromBody: "b", kind: "force", label: "P = m·g", color: VC.weight, expr: E3("0", num(-m * g), "0") },
        { fromBody: "b", kind: "force", label: "N", color: VC.normal, expr: E3(num(-N * sin(a)), num(N * cos(a)), "0") },
        { fromBody: "b", kind: "force", label: "f_roz", color: VC.friction, expr: E3(`(${FF})*${ca}`, `(${FF})*${sa}`, "0") },
        { fromBody: "b", kind: "force", label: "ΣF = m·a", color: VC.net, expr: E3(`${num(m)}*(${AS})*${ca}`, `${num(m)}*(${AS})*${sa}`, "0") },
      ],
      charts: [
        { title: "Posición y velocidad a lo largo del plano", xLabel: "t (s)", yLabel: "s (m), v (m/s)", mode: "time", series: [S("s(t) desde la base", SS, 0), S("v_s(t)", VS, 1)] },
        {
          title: "Fuerzas paralelas al plano (+ hacia arriba)",
          xLabel: "t (s)",
          yLabel: "F (N)",
          mode: "time",
          series: [S("P paralela", num(-Pp), 0), S("Rozamiento", FF, 1), S("Fuerza neta", `${num(m)}*(${AS})`, 2)],
        },
      ],
    },
    results: [
      RU("P paralela = m·g·sen α", Pp, "N"),
      RU("P perpendicular = m·g·cos α = N", N, "N"),
      RU("Rozamiento cinético μ_c·N", fk, "N"),
      RU("Rozamiento estático máx. μ_e·N", mus * N, "N"),
      R("Condición de deslizamiento", `tan α = ${fmt(Math.tan(a), 3)} ${slide ? ">" : "≤"} μ_e = ${fmt(mus, 3)} → ${slide ? "el bloque desliza hacia abajo" : "el bloque permanece en reposo (tras detenerse)"}`),
      RU("Aceleración de bajada", slide ? a2 : 0, "m/s²"),
      ...(v0 > 0 ? [RU("Aceleración de subida", a1, "m/s²"), RU("Distancia de subida", s1, "m")] : []),
    ],
  };
}

export function atwood(p: Record<string, number>): BuiltSim {
  const { m1, m2 } = p;
  const a = ((m2 - m1) * g) / (m1 + m2);
  const T = (2 * m1 * m2 * g) / (m1 + m2);
  const tMax = Math.abs(a) < 1e-6 ? 4 : clamp(Math.sqrt(8 / Math.abs(a)), 1, 10);
  const sz = (m: number) => clamp(0.6 + 0.1 * m, 0.7, 1.7);
  const y1 = `5+0.5*${num(a)}*t^2`,
    y2 = `5-0.5*${num(a)}*t^2`;
  const mk = (id: string, label: string, x: number, y: string, mm: number, col: string, sgn: number) => ({
    id,
    label,
    shape: "box",
    size: [sz(mm), sz(mm), sz(mm)],
    color: col,
    posExpr: E3(num(x), y, "0"),
    velExpr: E3("0", `${num(sgn * a)}*t`, "0"),
    accExpr: E3("0", num(sgn * a), "0"),
    trail: false,
  });
  return {
    scene: {
      title: "Máquina de Atwood",
      domain: "dinamica",
      tMax,
      camera: cam(11, 0, 5.5, 0),
      staticObjects: [
        { type: "cylinder", pos: [0, 10, 0], size: [1.8, 0.4, 1], rot: [PI / 2, 0, 0], color: "#94a3b8", opacity: 1 },
        { type: "box", pos: [0, 11, 0], size: [5, 0.3, 1.2], color: "#475569" },
        { type: "polyline", points: [[0, 10, 0], [0, 10.9, 0]], color: "#94a3b8" },
        { type: "link", from: [-0.9, 10, 0], toBody: "m1", style: "line", color: "#e2e8f0" },
        { type: "link", from: [0.9, 10, 0], toBody: "m2", style: "line", color: "#e2e8f0" },
      ],
      bodies: [mk("m1", `m₁ = ${fmt(m1)} kg`, -0.9, y1, m1, BODY1, 1), mk("m2", `m₂ = ${fmt(m2)} kg`, 0.9, y2, m2, BODY2, -1)],
      vectors: [
        { fromBody: "m1", kind: "force", label: "T", color: VC.tension, expr: E3("0", num(T), "0") },
        { fromBody: "m1", kind: "force", label: "P₁", color: VC.weight, expr: E3("0", num(-m1 * g), "0") },
        { fromBody: "m1", kind: "acc", label: "a", offset: [0.8, 0, 0] },
        { fromBody: "m1", kind: "vel", label: "v", offset: [-0.8, 0, 0] },
        { fromBody: "m2", kind: "force", label: "T", color: VC.tension, expr: E3("0", num(T), "0") },
        { fromBody: "m2", kind: "force", label: "P₂", color: VC.weight, expr: E3("0", num(-m2 * g), "0") },
        { fromBody: "m2", kind: "acc", label: "a", offset: [0.8, 0, 0] },
        { fromBody: "m2", kind: "vel", label: "v", offset: [-0.8, 0, 0] },
      ],
      charts: [
        { title: "Altura de cada masa", xLabel: "t (s)", yLabel: "y (m)", mode: "time", series: [S("y₁(t)", y1, 0), S("y₂(t)", y2, 1)] },
        { title: "Velocidad (+ hacia arriba)", xLabel: "t (s)", yLabel: "v (m/s)", mode: "time", series: [S("v₁", `${num(a)}*t`, 0), S("v₂", `${num(-a)}*t`, 1)] },
        { title: "Fuerzas sobre cada masa", xLabel: "t (s)", yLabel: "F (N)", mode: "time", series: [S("T", num(T), 0), S("P₁", num(m1 * g), 1), S("P₂", num(m2 * g), 2)] },
      ],
    },
    results: [
      RU("Aceleración a = (m₂ − m₁)·g/(m₁ + m₂)", a, "m/s²"),
      RU("Tensión T = 2·m₁·m₂·g/(m₁ + m₂)", T, "N"),
      R("Comprobación m₁", `T − m₁·g = ${fmt(T - m1 * g)} N = m₁·a = ${fmt(m1 * a)} N`),
      R("Comprobación m₂", `m₂·g − T = ${fmt(m2 * g - T)} N = m₂·a = ${fmt(m2 * a)} N`),
    ],
  };
}

export function colision(p: Record<string, number>): BuiltSim {
  const { m1, m2, v1, v2, e } = p;
  const r1 = 0.3 + 0.2 * Math.cbrt(m1),
    r2 = 0.3 + 0.2 * Math.cbrt(m2);
  const x10 = -6,
    x20 = 6;
  const closing = v1 - v2;
  let tc = closing > 1e-9 ? (x20 - x10 - r1 - r2) / closing : Infinity;
  if (tc > 60) tc = Infinity;
  const has = Number.isFinite(tc);
  const M = m1 + m2;
  const v1f = has ? (m1 * v1 + m2 * v2 + m2 * e * (v2 - v1)) / M : v1;
  const v2f = has ? (m1 * v1 + m2 * v2 + m1 * e * (v1 - v2)) / M : v2;
  const tcn = has ? tc : 1e9;
  const tMax = has ? tc + 4 : 8;
  const vcm = (m1 * v1 + m2 * v2) / M;
  const xcm0 = (m1 * x10 + m2 * x20) / M;
  const X = (x0: number, va: number, vf: number) => `if(t<${num(tcn)},${num(x0)}+${num(va)}*t,${num(x0 + va * (has ? tc : 0))}+${num(vf)}*(t-${num(tcn)}))`;
  const V1 = `if(t<${num(tcn)},${num(v1)},${num(v1f)})`;
  const V2 = `if(t<${num(tcn)},${num(v2)},${num(v2f)})`;
  const K0 = 0.5 * m1 * v1 * v1 + 0.5 * m2 * v2 * v2;
  const Kf = 0.5 * m1 * v1f * v1f + 0.5 * m2 * v2f * v2f;
  return {
    scene: {
      title: "Colisión unidimensional y centro de masas",
      domain: "dinamica",
      tMax,
      camera: { pos: [0, 7, 17], target: [0, 0.5, 0] },
      staticObjects: [{ type: "plane", pos: [0, 0, 0], size: [40, 0, 4], color: "#334155", opacity: 0.55 }],
      bodies: [
        { id: "c1", label: `m₁ = ${fmt(m1)} kg`, shape: "sphere", radius: r1, color: BODY1, posExpr: E3(X(x10, v1, v1f), num(r1), "0"), velExpr: E3(V1), trail: false },
        { id: "c2", label: `m₂ = ${fmt(m2)} kg`, shape: "sphere", radius: r2, color: BODY2, posExpr: E3(X(x20, v2, v2f), num(r2), "0"), velExpr: E3(V2), trail: false },
        { id: "cm", label: "Centro de masas", shape: "sphere", radius: 0.16, color: "#fde047", posExpr: E3(`${num(xcm0)}+${num(vcm)}*t`, "0.2", "0"), velExpr: E3(num(vcm)), trail: false },
      ],
      vectors: [
        { fromBody: "c1", kind: "vel", label: "v₁", color: VC.vel },
        { fromBody: "c2", kind: "vel", label: "v₂", color: VC.vel2 },
        { fromBody: "cm", kind: "vel", label: "v_CM", color: VC.white, offset: [0, -0.1, 1.2] },
        { fromBody: "cm", kind: "momentum", label: "p total", color: "#2dd4bf", offset: [0, 1.6, 0], expr: E3(num(M * vcm), "0", "0") },
      ],
      charts: [
        { title: "Velocidades", xLabel: "t (s)", yLabel: "v (m/s)", mode: "time", series: [S("v₁", V1, 0), S("v₂", V2, 1), S("v_CM", num(vcm), 2)] },
        { title: "Momento lineal", xLabel: "t (s)", yLabel: "p (kg·m/s)", mode: "time", series: [S("p₁", `${num(m1)}*(${V1})`, 0), S("p₂", `${num(m2)}*(${V2})`, 1), S("p total", num(M * vcm), 2)] },
        { title: "Energía cinética", xLabel: "t (s)", yLabel: "K (J)", mode: "time", series: [S("K₁", `0.5*${num(m1)}*(${V1})^2`, 0), S("K₂", `0.5*${num(m2)}*(${V2})^2`, 1), S("K total", `0.5*${num(m1)}*(${V1})^2+0.5*${num(m2)}*(${V2})^2`, 2)] },
      ],
    },
    results: has
      ? [
          RU("Instante del choque", tc, "s"),
          RU("v₁ después", v1f, "m/s"),
          RU("v₂ después", v2f, "m/s"),
          RU("Momento total (antes = después)", M * vcm, "kg·m/s"),
          RU("K antes", K0, "J"),
          RU("K después", Kf, "J"),
          RU("Energía disipada", K0 - Kf, "J"),
          RU("Velocidad del centro de masas", vcm, "m/s"),
        ]
      : [R("Aviso", "Con v₁ ≤ v₂ la partícula 1 no alcanza a la 2: no hay choque (se muestran dos MRU)."), RU("Velocidad del centro de masas", vcm, "m/s")],
  };
}

export function conico(p: Record<string, number>): BuiltSim {
  const { L, th, m } = p;
  const t0 = th * RAD;
  const w = Math.sqrt(g / (L * cos(t0)));
  const r = L * sin(t0);
  const Tper = (2 * PI) / w;
  const Y0 = L + 0.6;
  const yb = Y0 - L * cos(t0);
  const Tm = (m * g) / cos(t0);
  const wt = `${num(w)}*t`;
  const xs = `${num(r)}*cos(${wt})`,
    zs = `-${num(r)}*sin(${wt})`;
  return {
    scene: {
      title: "Péndulo cónico",
      domain: "dinamica",
      tMax: 2 * Tper,
      camera: cam(L * 1.6, 0, Y0 * 0.55, 0),
      staticObjects: [
        { type: "sphere", pos: [0, Y0, 0], radius: 0.12, color: "#94a3b8" },
        { type: "curve", curve: E3(`${num(r)}*cos(u)`, num(yb), `-${num(r)}*sin(u)`), uRange: [0, 2 * PI], color: "#64748b" },
        { type: "polyline", points: [[0, Y0, 0], [0, yb, 0]], color: "#64748b" },
        { type: "link", from: [0, Y0, 0], toBody: "b", style: "line", color: "#e2e8f0" },
      ],
      bodies: [{ id: "b", label: "Masa", shape: "sphere", radius: 0.25, color: BODY1, posExpr: E3(xs, num(yb), zs), trail: false }],
      vectors: [
        { fromBody: "b", kind: "vel", label: "v" },
        { fromBody: "b", kind: "force", label: "T", color: VC.tension, expr: E3(`-${num(Tm / L)}*(${xs})`, num(Tm * cos(t0)), `-${num(Tm / L)}*(${zs})`) },
        { fromBody: "b", kind: "force", label: "P = m·g", color: VC.weight, expr: E3("0", num(-m * g), "0") },
        { fromBody: "b", kind: "force", label: "ΣF centrípeta", color: VC.net, expr: E3(`-${num(m * w * w * r)}*cos(${wt})`, "0", `${num(m * w * w * r)}*sin(${wt})`) },
      ],
      charts: [
        { title: "Posición horizontal", xLabel: "t (s)", yLabel: "m", mode: "time", series: [S("x(t)", xs, 0), S("z(t)", zs, 1)] },
        { title: "Periodo según el ángulo", xLabel: "θ (°)", yLabel: "T (s)", mode: "space", xRange: [5, 75], series: [S("T = 2π·√(L·cos θ / g)", `2*PI*sqrt(${num(L)}*cos(x*PI/180)/${num(g)})`, 0)] },
        { title: "Tensión según el ángulo", xLabel: "θ (°)", yLabel: "T (N)", mode: "space", xRange: [5, 75], series: [S("T = m·g / cos θ", `${num(m * g)}/cos(x*PI/180)`, 1)] },
      ],
    },
    results: [
      RU("Velocidad angular ω = √(g/(L·cos θ))", w, "rad/s"),
      RU("Periodo T", Tper, "s"),
      RU("Radio de giro r = L·sen θ", r, "m"),
      RU("Velocidad v = ω·r", w * r, "m/s"),
      RU("Tensión T = m·g/cos θ", Tm, "N"),
      RU("Fuerza centrípeta m·ω²·r = m·g·tan θ", m * w * w * r, "N"),
    ],
  };
}

/* ============================ BLOQUE 3 ============================ */

export function trabajo(p: Record<string, number>): BuiltSim {
  const { m, F, phi, mu, tm } = p;
  const f = phi * RAD;
  const N = Math.max(m * g - F * sin(f), 0);
  const fnet = F * cos(f) - mu * N;
  const a = Math.max(fnet, 0) / m;
  const fr = a > 0 ? mu * N : Math.min(F * cos(f), mu * N);
  const xf = 0.5 * a * tm * tm;
  const X = `0.5*${num(a)}*t^2`,
    Vv = `${num(a)}*t`;
  const WF = `${num(F * cos(f))}*(${X})`,
    Wf = `-${num(fr)}*(${X})`;
  return {
    scene: {
      title: "Trabajo, energía y potencia de una fuerza oblicua",
      domain: "energia",
      tMax: tm,
      camera: cam(Math.max(xf, 6) * 0.9, xf / 2, 1, 0),
      staticObjects: [{ type: "box", pos: [xf / 2, -0.05, 0], size: [xf + 10, 0.1, 3], color: "#334155" }],
      bodies: [{ id: "b", label: `m = ${fmt(m)} kg`, shape: "box", size: [1.4, 0.8, 1], color: BODY2, posExpr: E3(X, "0.45", "0"), velExpr: E3(Vv), accExpr: E3(num(a)), trail: false }],
      vectors: [
        { fromBody: "b", kind: "force", label: "F", color: VC.force, expr: E3(num(F * cos(f)), num(F * sin(f)), "0") },
        { fromBody: "b", kind: "force", label: "P", color: VC.weight, expr: E3("0", num(-m * g), "0") },
        { fromBody: "b", kind: "force", label: "N", color: VC.normal, expr: E3("0", num(N), "0") },
        { fromBody: "b", kind: "force", label: "f_roz", color: VC.friction, expr: E3(num(-fr), "0", "0") },
        { fromBody: "b", kind: "vel", label: "v", offset: [0, 1.2, 0] },
      ],
      charts: [
        { title: "Trabajo de cada fuerza", xLabel: "t (s)", yLabel: "W (J)", mode: "time", series: [S("W_F", WF, 0), S("W_rozamiento", Wf, 1), S("W_total = ΔK", `(${WF})+(${Wf})`, 2), S("K = ½·m·v²", `0.5*${num(m)}*(${Vv})^2`, 3)] },
        { title: "Potencia", xLabel: "t (s)", yLabel: "P (W)", mode: "time", series: [S("P_F = F·v", `${num(F * cos(f))}*(${Vv})`, 0), S("P_roz", `-${num(fr)}*(${Vv})`, 1), S("P_total", `${num(F * cos(f) - fr)}*(${Vv})`, 2), S("P_media = W/t", `if(t>0,((${WF})+(${Wf}))/t,0)`, 3)] },
      ],
    },
    results: [
      RU("Normal N = m·g − F·sen φ", N, "N"),
      RU("Rozamiento", fr, "N"),
      RU("Aceleración", a, "m/s²"),
      RU("Desplazamiento", xf, "m"),
      RU("W de F = F·Δx·cos φ", F * cos(f) * xf, "J"),
      RU("W del rozamiento", -fr * xf, "J"),
      RU("W total = ΔK", (F * cos(f) - fr) * xf, "J"),
      RU("Velocidad final", a * tm, "m/s"),
      RU("Potencia media", ((F * cos(f) - fr) * xf) / tm, "W"),
      RU("Potencia instantánea final F·v", F * cos(f) * a * tm, "W"),
    ],
  };
}

export function resorte(p: Record<string, number>): BuiltSim {
  const { m, k, v0, mu, d } = p;
  const dt = 0.002;
  const X: number[] = [],
    V: number[] = [],
    W: number[] = [];
  let x = -d,
    v = v0,
    wf = 0,
    still = 0,
    xmax = -d;
  const fr = mu * m * g;
  for (let i = 0; i < 15000; i++) {
    X.push(x);
    V.push(v);
    W.push(wf);
    const Fs = x > 0 ? -k * x : 0;
    let a: number;
    if (Math.abs(v) < 1e-9) {
      if (Math.abs(Fs) <= fr) {
        a = 0;
        v = 0;
      } else a = (Fs - Math.sign(Fs) * fr) / m;
    } else a = (Fs - Math.sign(v) * fr) / m;
    let vn = v + a * dt;
    if (v !== 0 && vn * v < 0 && Math.abs(Fs) <= fr) vn = 0;
    const dx = vn * dt;
    if (vn !== 0) wf += -Math.sign(vn) * fr * dx;
    x += dx;
    v = vn;
    xmax = Math.max(xmax, x);
    still = v === 0 ? still + 1 : 0;
    if (still > 400) break;
  }
  const tMax = Math.max((X.length - 1) * dt, 2);
  const E0 = 0.5 * m * v0 * v0;
  const vc2 = v0 * v0 - 2 * mu * g * d;
  const xm = vc2 > 0 ? (-fr + Math.sqrt(fr * fr + k * m * vc2)) / k : 0;
  return {
    scene: {
      title: "Bloque, resorte y rozamiento: balance de energía",
      domain: "energia",
      tMax,
      timeScale: 1,
      camera: { pos: [-1, 5, 11], target: [0, 0.5, 0] },
      tables: { X: tableFrom(X, dt), V: tableFrom(V, dt), WF: tableFrom(W, dt) },
      staticObjects: [
        { type: "box", pos: [-d / 2 + 1, -0.05, 0], size: [d + 8, 0.1, 2.6], color: "#334155" },
        { type: "box", pos: [3.75, 1, 0], size: [0.5, 2, 2.6], color: "#64748b" },
        { type: "link", from: [3.5, 0.5, 0], toBody: "pl", style: "spring", coils: 9, radius: 0.35, color: "#e2e8f0" },
        { type: "label", text: "x = 0 (longitud natural)", pos: [0, 2.2, 0] },
      ],
      bodies: [
        { id: "b", label: `m = ${fmt(m)} kg`, shape: "box", size: [1, 1, 1], color: BODY2, posExpr: E3("X(t)", "0.5", "0"), velExpr: E3("V(t)"), trail: false },
        { id: "pl", label: "", shape: "box", size: [0.1, 0.8, 0.8], color: "#94a3b8", posExpr: E3("max(X(t),0)+0.55", "0.5", "0"), trail: false, showLabel: false },
      ],
      vectors: [
        { fromBody: "b", kind: "vel", label: "v", offset: [0, 1.1, 0] },
        { fromBody: "b", kind: "force", label: "F elástica", color: VC.force, expr: E3(`-${num(k)}*max(X(t),0)`), offset: [0, 0.2, 0.7] },
        { fromBody: "b", kind: "force", label: "f_roz", color: VC.friction, expr: E3(`-${num(fr)}*sign(V(t))*step(abs(V(t))-0.000001)`), offset: [0, 0.2, -0.7] },
      ],
      charts: [
        {
          title: "Energías (teorema W_nc = ΔE)",
          xLabel: "t (s)",
          yLabel: "E (J)",
          mode: "time",
          series: [S("K", `0.5*${num(m)}*V(t)^2`, 0), S("U elástica", `0.5*${num(k)}*max(X(t),0)^2`, 1), S("E = K + U", `0.5*${num(m)}*V(t)^2+0.5*${num(k)}*max(X(t),0)^2`, 2), S("E₀ + W_roz", `${num(E0)}+WF(t)`, 3)],
        },
        { title: "Posición y velocidad", xLabel: "t (s)", yLabel: "x (m), v (m/s)", mode: "time", series: [S("x(t)", "X(t)", 0), S("v(t)", "V(t)", 1)] },
        { title: "Trabajo acumulado del rozamiento", xLabel: "t (s)", yLabel: "W (J)", mode: "time", series: [S("W_roz", "WF(t)", 1)] },
      ],
    },
    results: [
      RU("Energía inicial K₀", E0, "J"),
      RU("Velocidad al llegar al resorte", Math.sqrt(Math.max(vc2, 0)), "m/s"),
      RU("Compresión máxima (½·k·x² + μ·m·g·x = ½·m·v²)", xm, "m"),
      RU("Energía disipada por rozamiento", -W[W.length - 1], "J"),
      RU("Posición final", X[X.length - 1], "m"),
    ],
  };
}

/* ============================ BLOQUE 4 ============================ */

const ROLL = [
  { n: "Aro", c: 1, shape: "ring", col: "#fda4af", I: "M·R²" },
  { n: "Disco", c: 0.5, shape: "cylinder", col: BODY1, I: "½·M·R²" },
  { n: "Esfera maciza", c: 0.4, shape: "sphere", col: BODY2, I: "⅖·M·R²" },
  { n: "Esfera hueca", c: 2 / 3, shape: "sphere", col: BODY3, I: "⅔·M·R²" },
];

export function rodadura(p: Record<string, number>): BuiltSim {
  const { alpha, m, cuerpo } = p;
  const a = alpha * RAD;
  const Lr = 14,
    Lh = Lr * cos(a),
    H = Lr * sin(a),
    Rd = 0.6;
  const smax = Lr - 1.6;
  const A = ROLL.map((r) => (g * sin(a)) / (1 + r.c));
  const tend = A.map((x) => Math.sqrt((2 * smax) / x));
  const tMax = Math.max(...tend) + 0.4;
  const z = [-2.7, -0.9, 0.9, 2.7];
  const S_ = (i: number) => `min(0.5*${num(A[i])}*t^2,${num(smax)})`;
  const sel = clamp(Math.round(cuerpo), 0, 3);
  const c = ROLL[sel].c;
  const tt = `min(t,${num(tend[sel])})`;
  return {
    scene: {
      title: "Rodadura sin deslizamiento por un plano inclinado",
      domain: "rotacion",
      tMax,
      camera: cam(Lr * 0.85, Lh * 0.5, H * 0.45, 0),
      staticObjects: [
        { type: "incline", pos: [0, 0, 0], size: [Lh, H, 6.6], color: "#334155" },
        { type: "label", text: `α = ${fmt(alpha, 3)}°`, pos: [Lh * 0.15, 0.6, 3.8] },
      ],
      bodies: ROLL.map((r, i) => ({
        id: `r${i}`,
        label: r.n,
        shape: r.shape,
        radius: Rd,
        size: [0, 0.5, 0],
        color: r.col,
        posExpr: E3(`${num(Lh)}-(0.8+${S_(i)})*${num(cos(a))}-${num(Rd * sin(a))}`, `${num(H)}-(0.8+${S_(i)})*${num(sin(a))}+${num(Rd * cos(a))}`, num(z[i])),
        rotExpr: E3("0", "0", `(${S_(i)})/${num(Rd)}`),
        trail: false,
      })),
      vectors: ROLL.map((_, i) => ({ fromBody: `r${i}`, kind: "vel", label: "v", offset: [0, Rd * 1.3, 0] })),
      charts: [
        { title: "Velocidad del centro de masas", xLabel: "t (s)", yLabel: "v (m/s)", mode: "time", series: ROLL.map((r, i) => S(`${r.n}  (I = ${r.I})`, `${num(A[i])}*min(t,${num(tend[i])})`, i)) },
        {
          title: `Reparto de energía: ${ROLL[sel].n}`,
          xLabel: "t (s)",
          yLabel: "E (J)",
          mode: "time",
          series: [
            S("K traslación", `0.5*${num(m)}*(${num(A[sel])}*${tt})^2`, 0),
            S("K rotación", `0.5*${num(c * m)}*(${num(A[sel])}*${tt})^2`, 1),
            S("K total", `0.5*${num((1 + c) * m)}*(${num(A[sel])}*${tt})^2`, 2),
            S("U perdida = m·g·Δh", `${num(m * g * sin(a))}*0.5*${num(A[sel])}*${tt}^2`, 3),
          ],
        },
      ],
    },
    results: ROLL.map((r, i) => ({
      label: `${r.n} (I = ${r.I})`,
      value: `a = ${fmt(A[i])} m/s² ; v al final = ${fmt(Math.sqrt(2 * A[i] * smax))} m/s ; t = ${fmt(tend[i])} s`,
    })),
  };
}

export function puerta(p: Record<string, number>): BuiltSim {
  const { L, M } = p;
  const d = Math.min(p.d, L);
  const { F, phi } = p;
  const ph = phi * RAD;
  const I = (M * L * L) / 3;
  const tau = F * d * sin(ph);
  const al = tau / I;
  const tMax = al > 1e-6 ? clamp(Math.sqrt((4 * PI) / al), 1, 6) : 6;
  const psi = `0.5*${num(al)}*t^2`;
  const u = (e: string) => `cos(${e})`;
  const Icm = (M * L * L) / 12;
  const wf = al * tMax;
  return {
    scene: {
      title: "Momento de una fuerza y rotación de una varilla (puerta)",
      domain: "rotacion",
      tMax,
      camera: { pos: [L * 0.7, L * 1.5, L * 1.7], target: [L * 0.35, 0, 0] },
      staticObjects: [
        { type: "cylinder", pos: [0, 0.1, 0], size: [0.22, 1.2, 1], color: "#94a3b8", opacity: 1 },
        { type: "label", text: "Eje de giro (pivote)", pos: [0, 1.1, 0] },
      ],
      bodies: [
        { id: "rod", label: `Varilla M = ${fmt(M)} kg`, shape: "box", size: [L, 0.18, 0.4], color: BODY2, posExpr: E3(`${num(L / 2)}*${u(psi)}`, "0.1", `-${num(L / 2)}*sin(${psi})`), rotExpr: E3("0", psi, "0"), trail: false },
        { id: "P", label: "Punto de aplicación", shape: "sphere", radius: 0.1, color: "#fda4af", posExpr: E3(`${num(d)}*${u(psi)}`, "0.1", `-${num(d)}*sin(${psi})`), trail: false, showLabel: false },
      ],
      vectors: [
        { fromPos: [0, 0.1, 0], kind: "pos", label: "r", expr: E3(`${num(d)}*cos(${psi})`, "0", `-${num(d)}*sin(${psi})`), color: "#cbd5e1", scale: 1 },
        { fromBody: "P", kind: "force", label: "F", expr: E3(`${num(F)}*cos(${psi}+${num(ph)})`, "0", `-${num(F)}*sin(${psi}+${num(ph)})`) },
        { fromPos: [0, 0.1, 0], kind: "torque", label: "τ = r × F", expr: E3("0", num(tau), "0") },
        { fromPos: [-0.45, 0.1, 0], kind: "omega", label: "ω", expr: E3("0", `${num(al)}*t`, "0") },
        { fromPos: [0.45, 0.1, 0.0], offset: [0, 0, 0.45], kind: "angmom", label: "L = I·ω", expr: E3("0", `${num(I * al)}*t`, "0") },
      ],
      charts: [
        { title: "Giro de la varilla", xLabel: "t (s)", yLabel: "ψ (rad), ω (rad/s)", mode: "time", series: [S("ψ(t)", psi, 0), S("ω(t) = α·t", `${num(al)}*t`, 1)] },
        { title: "Momento angular y energía", xLabel: "t (s)", yLabel: "L (kg·m²/s), K (J)", mode: "time", series: [S("L = I·ω", `${num(I * al)}*t`, 0), S("K_rot = ½·I·ω²", `0.5*${num(I)}*(${num(al)}*t)^2`, 1)] },
        { title: "Torque según el ángulo de la fuerza", xLabel: "φ (°)", yLabel: "τ (N·m)", mode: "space", xRange: [0, 180], series: [S("τ = F·d·sen φ", `${num(F * d)}*sin(x*PI/180)`, 2)] },
      ],
    },
    results: [
      RU("Brazo de la fuerza d·sen φ", d * sin(ph), "m"),
      RU("Torque τ = F·d·sen φ", tau, "N·m"),
      RU("Momento de inercia en el extremo I = M·L²/3", I, "kg·m²"),
      R("Teorema de Steiner", `I = I_CM + M·(L/2)² = ${fmt(Icm)} + ${fmt((M * L * L) / 4)} = ${fmt(Icm + (M * L * L) / 4)} kg·m²`),
      RU("Aceleración angular α = τ/I", al, "rad/s²"),
      RU("Velocidad angular final", wf, "rad/s"),
      RU("Momento angular final", I * wf, "kg·m²/s"),
      RU("Energía cinética de rotación final", 0.5 * I * wf * wf, "J"),
    ],
  };
}

export function patinadora(p: Record<string, number>): BuiltSim {
  const { m, ri, rf, w0, I0 } = p;
  const t1 = 2,
    t2 = 5,
    tMax = 10;
  const n = 2000,
    dt = tMax / n;
  const rr = (t: number) => {
    const s = clamp((t - t1) / (t2 - t1), 0, 1);
    return ri + (rf - ri) * s * s * (3 - 2 * s);
  };
  const Ii = (t: number) => I0 + 2 * m * rr(t) ** 2;
  const L0 = Ii(0) * w0;
  const TH: number[] = [0];
  for (let i = 1; i <= n; i++) TH.push(TH[i - 1] + 0.5 * (L0 / Ii((i - 1) * dt) + L0 / Ii(i * dt)) * dt);
  const Rt = makeTable(rr, tMax, n);
  const Om = makeTable((t) => L0 / Ii(t), tMax, n);
  const It = makeTable(Ii, tMax, n);
  const rad = Math.max(ri, rf) + 0.5;
  const wfin = L0 / Ii(tMax);
  const mass = (id: string, sgn: number, col: string) => ({
    id,
    label: id === "m1" ? "m₁" : "m₂",
    shape: "sphere",
    radius: 0.2 + 0.07 * m,
    color: col,
    posExpr: E3(`${sgn}*RT(t)*cos(TH(t))`, "0.3", `${-sgn}*RT(t)*sin(TH(t))`),
    trail: true,
  });
  return {
    scene: {
      title: "Conservación del momento angular (patinadora / plataforma)",
      domain: "rotacion",
      tMax,
      camera: cam(rad * 2.4, 0, 0.4, 0),
      tables: { RT: Rt, OM: Om, IT: It, TH: tableFrom(TH, dt) },
      staticObjects: [
        { type: "link", from: [0, 0.3, 0], toBody: "m1", style: "line", color: "#e2e8f0" },
        { type: "link", from: [0, 0.3, 0], toBody: "m2", style: "line", color: "#e2e8f0" },
        { type: "label", text: "Las masas se acercan al eje entre t = 2 s y t = 5 s", pos: [0, 2.6, 0] },
      ],
      bodies: [
        { id: "pl", label: "Plataforma", shape: "disk", radius: rad, size: [0, 0.12, 0], color: "#475569", posExpr: E3("0"), rotExpr: E3("0", "TH(t)", "0"), trail: false, showLabel: false },
        mass("m1", 1, BODY2),
        mass("m2", -1, BODY1),
      ],
      vectors: [
        { fromPos: [0, 0.3, 0], offset: [-0.5, 0, 0], kind: "omega", label: "ω", expr: E3("0", "OM(t)", "0") },
        { fromPos: [0, 0.3, 0], offset: [0.5, 0, 0], kind: "angmom", label: "L (constante)", expr: E3("0", num(L0), "0") },
        { fromBody: "m1", kind: "vel", label: "v" },
      ],
      charts: [
        { title: "Momento de inercia I(t)", xLabel: "t (s)", yLabel: "I (kg·m²)", mode: "time", series: [S("I = I_plat + 2·m·r²", "IT(t)", 0)] },
        { title: "Velocidad angular ω(t)", xLabel: "t (s)", yLabel: "ω (rad/s)", mode: "time", series: [S("ω = L / I", "OM(t)", 1)] },
        { title: "Momento angular y energía cinética", xLabel: "t (s)", yLabel: "L (kg·m²/s), K (J)", mode: "time", series: [S("L = I·ω", "IT(t)*OM(t)", 0), S("K = ½·I·ω²", "0.5*IT(t)*OM(t)^2", 3)] },
      ],
    },
    results: [
      RU("I inicial", Ii(0), "kg·m²"),
      RU("I final", Ii(tMax), "kg·m²"),
      RU("L conservado = I·ω", L0, "kg·m²/s"),
      RU("ω final", wfin, "rad/s"),
      RU("K inicial", 0.5 * Ii(0) * w0 * w0, "J"),
      RU("K final", 0.5 * Ii(tMax) * wfin * wfin, "J"),
      RU("Trabajo de las fuerzas internas (ΔK)", 0.5 * Ii(tMax) * wfin * wfin - 0.5 * Ii(0) * w0 * w0, "J"),
    ],
  };
}

/* ============================ DEFINICIONES ============================ */

export const SIMS_1: Record<string, SimDef[]> = {
  cinematica: [
    {
      id: "tiro",
      title: "Tiro parabólico en 3D",
      description: "Lanzamiento oblicuo con ángulo de elevación θ y rumbo horizontal φ. Observa cómo la aceleración g es siempre vertical, mientras que sus componentes tangencial y normal cambian a lo largo de la trayectoria.",
      params: [P("v0", "Velocidad inicial v₀", "m/s", 1, 60, 0.5, 25), P("theta", "Ángulo de elevación θ", "°", -80, 85, 1, 45), P("phi", "Rumbo horizontal φ", "°", 0, 90, 1, 30), P("y0", "Altura inicial y₀", "m", 0, 50, 0.5, 5), P("g", "Gravedad g", "m/s²", 1, 25, 0.01, 9.81)],
      build: tiro,
    },
    {
      id: "encuentro",
      title: "Persecución y encuentro (MRU + MRUA)",
      description: "El móvil A circula con velocidad constante y el B sale en un instante t₀ con aceleración constante. El encuentro es la solución de x_A(t) = x_B(t).",
      params: [P("vA", "Velocidad de A", "m/s", 0, 40, 0.5, 15), P("x0A", "Posición inicial de A", "m", -50, 200, 1, 40), P("xB0", "Posición inicial de B", "m", -50, 200, 1, 0), P("v0B", "Velocidad inicial de B", "m/s", 0, 30, 0.5, 0), P("aB", "Aceleración de B", "m/s²", -5, 8, 0.1, 3), P("t0", "Instante de salida de B (t₀)", "s", 0, 10, 0.5, 0)],
      build: encuentro,
    },
    {
      id: "circular",
      title: "Movimiento circular (MCU / MCUA)",
      description: "Con α = 0 el movimiento es uniforme: solo hay aceleración normal. Con α ≠ 0 aparece la aceleración tangencial α·R y el módulo de la velocidad cambia.",
      params: [P("R", "Radio R", "m", 1, 10, 0.1, 5), P("w0", "Velocidad angular inicial ω₀", "rad/s", -4, 6, 0.1, 1), P("al", "Aceleración angular α", "rad/s²", -1, 1.5, 0.05, 0.3), P("tm", "Duración", "s", 2, 20, 0.5, 10)],
      build: circular,
    },
    {
      id: "relativa",
      title: "Velocidad relativa (bote y río)",
      description: "Composición de velocidades v_A,C = v_A,B + v_B,C. El vector suma (rosa) es la velocidad real respecto a tierra.",
      params: [P("vb", "Velocidad del bote respecto al agua", "m/s", 1, 10, 0.1, 4), P("beta", "Rumbo respecto a la perpendicular", "°", -60, 60, 1, 20), P("vr", "Velocidad de la corriente", "m/s", 0, 6, 0.1, 2), P("W", "Anchura del río", "m", 10, 100, 1, 40)],
      build: relativa,
    },
  ],
  dinamica: [
    {
      id: "plano",
      title: "Plano inclinado con rozamiento",
      description: "Diagrama de cuerpo libre completo: peso, normal, rozamiento y fuerza neta. Ajusta α y los coeficientes para pasar de equilibrio estático a deslizamiento; con v₀ > 0 el bloque sube y luego baja (o se detiene).",
      params: [P("m", "Masa m", "kg", 0.5, 20, 0.5, 5), P("alpha", "Ángulo α", "°", 5, 60, 1, 30), P("mus", "Coeficiente estático μ_e", "", 0, 1, 0.01, 0.35), P("muk", "Coeficiente cinético μ_c", "", 0, 1, 0.01, 0.25), P("v0", "Velocidad inicial hacia arriba", "m/s", 0, 9, 0.5, 0), P("s0", "Posición inicial sobre el plano", "m", 1, 11, 0.5, 8)],
      build: plano,
    },
    {
      id: "atwood",
      title: "Máquina de Atwood",
      description: "Dos masas unidas por una cuerda ideal sobre una polea sin masa. La tensión es la misma a ambos lados y el sistema acelera hacia la masa mayor.",
      params: [P("m1", "Masa m₁", "kg", 0.5, 15, 0.5, 3), P("m2", "Masa m₂", "kg", 0.5, 15, 0.5, 5)],
      build: atwood,
    },
    {
      id: "colision",
      title: "Colisiones y centro de masas",
      description: "Choque unidimensional con coeficiente de restitución e: 1 elástico, 0 plástico. El momento total y la velocidad del centro de masas no cambian.",
      params: [P("m1", "Masa m₁", "kg", 0.5, 10, 0.5, 2), P("m2", "Masa m₂", "kg", 0.5, 10, 0.5, 3), P("v1", "Velocidad inicial v₁", "m/s", -6, 10, 0.5, 4), P("v2", "Velocidad inicial v₂", "m/s", -8, 8, 0.5, -1), P("e", "Coeficiente de restitución e", "", 0, 1, 0.05, 1)],
      build: colision,
    },
    {
      id: "conico",
      title: "Péndulo cónico (dinámica circular)",
      description: "La componente vertical de la tensión equilibra el peso y la horizontal es la fuerza centrípeta: T·cos θ = m·g ; T·sen θ = m·ω²·r.",
      params: [P("L", "Longitud L", "m", 1, 6, 0.1, 3), P("th", "Ángulo θ con la vertical", "°", 5, 75, 1, 30), P("m", "Masa m", "kg", 0.2, 5, 0.1, 1)],
      build: conico,
    },
  ],
  energia: [
    {
      id: "trabajo",
      title: "Trabajo y potencia de una fuerza oblicua",
      description: "Una fuerza F con ángulo φ arrastra un bloque con rozamiento. Compara el trabajo de cada fuerza y comprueba que W_total = ΔK en cada instante.",
      params: [P("m", "Masa m", "kg", 1, 50, 0.5, 10), P("F", "Fuerza F", "N", 5, 200, 1, 60), P("phi", "Ángulo φ", "°", 0, 80, 1, 30), P("mu", "Coeficiente de rozamiento μ", "", 0, 0.6, 0.01, 0.2), P("tm", "Duración", "s", 2, 12, 0.5, 6)],
      build: trabajo,
    },
    {
      id: "resorte",
      title: "Resorte con rozamiento",
      description: "El bloque recorre una zona rugosa, comprime el resorte y rebota. La energía mecánica disminuye exactamente el trabajo del rozamiento: W_nc = ΔE.",
      params: [P("m", "Masa m", "kg", 0.5, 10, 0.5, 2), P("k", "Constante k", "N/m", 20, 800, 5, 200), P("v0", "Velocidad inicial", "m/s", 1, 15, 0.5, 6), P("mu", "Coeficiente μ", "", 0, 0.6, 0.01, 0.15), P("d", "Distancia hasta el resorte", "m", 1, 10, 0.5, 4)],
      build: resorte,
    },
  ],
  rotacion: [
    {
      id: "rodadura",
      title: "Rodadura por un plano inclinado",
      description: "Aro, disco, esfera maciza y esfera hueca descienden desde el reposo. La aceleración depende solo de I/(m·R²): gana la esfera maciza, pierde el aro. La rotación de cada cuerpo se ve en la malla.",
      params: [P("alpha", "Ángulo α", "°", 5, 45, 1, 25), P("m", "Masa del cuerpo analizado", "kg", 0.5, 5, 0.5, 1), P("cuerpo", "Cuerpo para el balance de energía", "", 0, 3, 1, 1, ROLL.map((r, i) => ({ value: i, label: r.n })))],
      build: rodadura,
    },
    {
      id: "puerta",
      title: "Torque, momento angular y Steiner",
      description: "Una fuerza F aplicada a distancia d del pivote con ángulo φ respecto a la varilla. El torque τ = r × F (violeta) apunta a lo largo del eje de giro, igual que ω y L (regla de la mano derecha).",
      params: [P("L", "Longitud L", "m", 0.5, 4, 0.1, 2), P("M", "Masa M", "kg", 1, 30, 1, 10), P("d", "Punto de aplicación d", "m", 0.2, 4, 0.1, 1.5), P("F", "Fuerza F", "N", 1, 100, 1, 20), P("phi", "Ángulo φ de F con la varilla", "°", 0, 180, 1, 90)],
      build: puerta,
    },
    {
      id: "patinadora",
      title: "Conservación del momento angular",
      description: "Al acercar las masas al eje disminuye I y, como L = I·ω se conserva, aumenta ω. La energía cinética aumenta porque las fuerzas internas realizan trabajo.",
      params: [P("m", "Masa de cada pesa", "kg", 0.5, 5, 0.5, 2), P("ri", "Radio inicial", "m", 1, 2.5, 0.1, 1.8), P("rf", "Radio final", "m", 0.3, 1.5, 0.1, 0.5), P("w0", "Velocidad angular inicial", "rad/s", 0.5, 6, 0.1, 2), P("I0", "Inercia de la plataforma", "kg·m²", 1, 10, 0.5, 3)],
      build: patinadora,
    },
  ],
};

void BODY4;
