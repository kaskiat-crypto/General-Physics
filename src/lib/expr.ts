/**
 * Evaluador seguro de expresiones matemáticas (sin eval ni new Function).
 *
 * Gramática (de menor a mayor precedencia):
 *   o  := y ( "||" y )*
 *   y  := cmp ( "&&" cmp )*
 *   cmp:= suma ( ("<"|">"|"<="|">="|"=="|"!=") suma )?
 *   suma := prod ( ("+"|"-") prod )*
 *   prod := unario ( ("*"|"/"|"%"|implícito) unario )*
 *   unario := ("-"|"+"|"!") unario | pot
 *   pot := primario ( ("^"|"**") unario )?        (asociativa por la derecha)
 *   primario := número | identificador | f(args) | ( o )
 *
 * Los identificadores permitidos son: variables del ámbito (t, x, y, z, u),
 * constantes (PI, E) y las funciones de la lista blanca más las tablas de la escena.
 */

export type Vars = Record<string, number>;
export type Fn = (v: Vars) => number;
export type FuncMap = Record<string, (...a: number[]) => number>;

const frac = (x: number) => x - Math.floor(x);

export const BASE_FUNCS: FuncMap = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  atan2: Math.atan2,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: (a) => Math.sqrt(a),
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  log10: Math.log10,
  log2: Math.log2,
  pow: Math.pow,
  min: Math.min,
  max: Math.max,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
  hypot: Math.hypot,
  mod: (a, b) => (b === 0 ? 0 : a - b * Math.floor(a / b)),
  step: (a) => (a >= 0 ? 1 : 0),
  clamp: (a, lo, hi) => Math.min(Math.max(a, lo), hi),
  if: (c, a, b) => (c ? a : b),
  tri: (a) => 4 * Math.abs(frac(a) - 0.5) - 1, // onda triangular, periodo 1, rango [-1, 1]
  deg: (a) => (a * 180) / Math.PI,
  rad: (a) => (a * Math.PI) / 180,
};

const CONSTS: Record<string, number> = { PI: Math.PI, pi: Math.PI, E: Math.E, TAU: 2 * Math.PI };

type Tok = { k: "num" | "id" | "op"; s: string; n?: number };

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const s = src.replace(/Math\./g, "").replace(/\bmath\./g, "");
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m) throw new Error("Número mal formado");
      out.push({ k: "num", s: m[0], n: parseFloat(m[0]) });
      i += m[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i))!;
      out.push({ k: "id", s: m[0] });
      i += m[0].length;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (["**", "<=", ">=", "==", "!=", "&&", "||"].includes(two)) {
      out.push({ k: "op", s: two === "**" ? "^" : two });
      i += 2;
      continue;
    }
    if ("+-*/%^(),<>!".includes(c)) {
      out.push({ k: "op", s: c });
      i++;
      continue;
    }
    throw new Error(`Carácter no permitido: ${c}`);
  }
  return out;
}

export function compileExpr(src: string, extra: FuncMap = {}): Fn {
  const funcs: FuncMap = { ...BASE_FUNCS, ...extra };
  const toks = tokenize(String(src));
  let p = 0;
  const peek = () => toks[p];
  const isOp = (s: string) => toks[p] && toks[p].k === "op" && toks[p].s === s;

  function parseOr(): Fn {
    let l = parseAnd();
    while (isOp("||")) {
      p++;
      const a = l,
        b = parseAnd();
      l = (v) => (a(v) || b(v) ? 1 : 0);
    }
    return l;
  }
  function parseAnd(): Fn {
    let l = parseCmp();
    while (isOp("&&")) {
      p++;
      const a = l,
        b = parseCmp();
      l = (v) => (a(v) && b(v) ? 1 : 0);
    }
    return l;
  }
  function parseCmp(): Fn {
    const l = parseAdd();
    const t = peek();
    if (t && t.k === "op" && ["<", ">", "<=", ">=", "==", "!="].includes(t.s)) {
      p++;
      const r = parseAdd();
      switch (t.s) {
        case "<":
          return (v) => (l(v) < r(v) ? 1 : 0);
        case ">":
          return (v) => (l(v) > r(v) ? 1 : 0);
        case "<=":
          return (v) => (l(v) <= r(v) ? 1 : 0);
        case ">=":
          return (v) => (l(v) >= r(v) ? 1 : 0);
        case "==":
          return (v) => (Math.abs(l(v) - r(v)) < 1e-12 ? 1 : 0);
        default:
          return (v) => (Math.abs(l(v) - r(v)) >= 1e-12 ? 1 : 0);
      }
    }
    return l;
  }
  function parseAdd(): Fn {
    let l = parseMul();
    while (isOp("+") || isOp("-")) {
      const op = toks[p++].s;
      const a = l,
        b = parseMul();
      l = op === "+" ? (v) => a(v) + b(v) : (v) => a(v) - b(v);
    }
    return l;
  }
  function parseMul(): Fn {
    let l = parseUnary();
    for (;;) {
      const t = peek();
      if (!t) break;
      if (t.k === "op" && (t.s === "*" || t.s === "/" || t.s === "%")) {
        p++;
        const a = l,
          b = parseUnary();
        if (t.s === "*") l = (v) => a(v) * b(v);
        else if (t.s === "/") l = (v) => a(v) / b(v);
        else l = (v) => a(v) % b(v);
      } else if (t.k === "num" || t.k === "id" || (t.k === "op" && t.s === "(")) {
        // multiplicación implícita: 2t, 3(x+1)
        const a = l,
          b = parseUnary();
        l = (v) => a(v) * b(v);
      } else break;
    }
    return l;
  }
  function parseUnary(): Fn {
    if (isOp("-")) {
      p++;
      const a = parseUnary();
      return (v) => -a(v);
    }
    if (isOp("+")) {
      p++;
      return parseUnary();
    }
    if (isOp("!")) {
      p++;
      const a = parseUnary();
      return (v) => (a(v) ? 0 : 1);
    }
    return parsePow();
  }
  function parsePow(): Fn {
    const base = parsePrimary();
    if (isOp("^")) {
      p++;
      const e = parseUnary();
      return (v) => Math.pow(base(v), e(v));
    }
    return base;
  }
  function parsePrimary(): Fn {
    const t = toks[p++];
    if (!t) throw new Error("Expresión incompleta");
    if (t.k === "num") {
      const n = t.n as number;
      return () => n;
    }
    if (t.k === "id") {
      if (isOp("(")) {
        p++;
        const args: Fn[] = [];
        if (!isOp(")")) {
          args.push(parseOr());
          while (isOp(",")) {
            p++;
            args.push(parseOr());
          }
        }
        if (!isOp(")")) throw new Error("Falta )");
        p++;
        const f = funcs[t.s];
        if (!f) throw new Error(`Función no permitida: ${t.s}`);
        if (args.length === 1) {
          const a0 = args[0];
          return (v) => f(a0(v));
        }
        if (args.length === 2) {
          const [a0, a1] = args;
          return (v) => f(a0(v), a1(v));
        }
        return (v) => f(...args.map((a) => a(v)));
      }
      const name = t.s;
      if (name in CONSTS) {
        const c = CONSTS[name];
        return (v) => (name in v ? v[name] : c);
      }
      return (v) => {
        const val = v[name];
        if (val === undefined) throw new Error(`Variable desconocida: ${name}`);
        return val;
      };
    }
    if (t.s === "(") {
      const e = parseOr();
      if (!isOp(")")) throw new Error("Falta )");
      p++;
      return e;
    }
    throw new Error(`Símbolo inesperado: ${t.s}`);
  }

  const root = parseOr();
  if (p < toks.length) throw new Error(`Sobran símbolos: ${toks[p].s}`);
  return root;
}

/** Comprueba la sintaxis; devuelve mensaje de error o null. */
export function checkExpr(src: string, extra: FuncMap = {}): string | null {
  try {
    compileExpr(src, extra);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
