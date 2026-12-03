/** Utilidades de formato numérico y de lenguaje matemático "normal" (sin notación de programación). */

const SUP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  "-": "⁻",
  "+": "",
};

export const sup = (s: string) => s.replace(/[0-9+-]/g, (c) => SUP[c] ?? c);

/** Formatea con cifras significativas; notación científica con potencias de 10 en superíndice. */
export function fmt(x: number, sig = 4): string {
  if (!Number.isFinite(x)) return "—";
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e5 || a < 1e-3) {
    const [m, e] = x.toExponential(Math.max(sig - 1, 1)).split("e");
    const mant = parseFloat(m).toString();
    return `${mant}×10${sup(String(parseInt(e, 10)))}`;
  }
  const s = parseFloat(x.toPrecision(sig));
  return s.toString().replace(".", ",");
}

/** Valor con unidad: fmtU(9.81, "m/s²") -> "9,81 m/s²" */
export const fmtU = (x: number, unit: string, sig = 4) => `${fmt(x, sig)} ${unit}`.trim();

/** Convierte restos de notación de programación a notación matemática habitual. */
export function plainMath(input: unknown): string {
  let s = String(input ?? "");
  // sqrt(...) -> √(...)
  s = s.replace(/\bsqrt\s*\(/gi, "√(").replace(/\braíz\s*cuadrada\s*\(/gi, "√(");
  s = s.replace(/\bpi\b/g, "π").replace(/\bPI\b/g, "π");
  s = s.replace(/\*\*\s*2\b/g, "²").replace(/\^\s*2\b/g, "²").replace(/\*\*\s*3\b/g, "³").replace(/\^\s*3\b/g, "³");
  s = s.replace(/\*\*\s*\(?(-?\d+)\)?/g, (_m, d) => sup(d)).replace(/\^\s*\(?(-?\d+)\)?/g, (_m, d) => sup(d));
  s = s.replace(/\bsin\(/g, "sen(").replace(/\batan2?\(/g, "arctan(").replace(/\basin\(/g, "arcsen(").replace(/\bacos\(/g, "arccos(");
  s = s.replace(/(\d)\s*\*\s*(?=\d)/g, "$1 × ").replace(/\s\*\s/g, " · ").replace(/\*/g, "·");
  s = s.replace(/\bDelta\s/g, "Δ").replace(/\btheta\b/g, "θ").replace(/\bomega\b/g, "ω").replace(/\balpha\b/g, "α");
  s = s.replace(/\bmu_?c\b/g, "μc").replace(/\bmu_?e\b/g, "μe").replace(/\bmu\b/g, "μ");
  s = s.replace(/\bphi\b/g, "φ").replace(/\brho\b/g, "ρ").replace(/\blambda\b/g, "λ").replace(/\bepsilon_?0\b/g, "ε₀").replace(/\bmu_?0\b/g, "μ₀");
  s = s.replace(/<=/g, "≤").replace(/>=/g, "≥").replace(/!=/g, "≠").replace(/->/g, "→");
  return s;
}
