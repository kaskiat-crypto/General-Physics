/**
 * Cliente de IA (Gemini / OpenAI / Anthropic / endpoint compatible con OpenAI configurable),
 * prompt de sistema con todo el temario y normalización defensiva de la respuesta.
 */
import { equationsForPrompt } from "./syllabus";
import { plainMath } from "./format";
import type { Domain } from "./types";
import type { Solution } from "./offline";

export type Provider = "gemini" | "openai" | "anthropic" | "custom";
export interface Settings {
  provider: Provider;
  apiKey: string;
  model: string;
  endpoint: string;
  mode: "auto" | "offline";
}

export const DEFAULT_MODELS: Record<Provider, string> = {
  gemini: "gemini-2.5-flash",
  openai: "gpt-4o-mini",
  anthropic: "claude-sonnet-4-5",
  custom: "gpt-4o-mini",
};

const KEY = "general-physics-settings";

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    const provider: Provider = ["gemini", "openai", "anthropic", "custom"].includes(raw.provider) ? raw.provider : "gemini";
    return {
      provider,
      apiKey: typeof raw.apiKey === "string" ? raw.apiKey : "",
      model: typeof raw.model === "string" && raw.model ? raw.model : DEFAULT_MODELS[provider],
      endpoint: typeof raw.endpoint === "string" ? raw.endpoint : "",
      mode: raw.mode === "offline" ? "offline" : "auto",
    };
  } catch {
    return { provider: "gemini", apiKey: "", model: DEFAULT_MODELS.gemini, endpoint: "", mode: "auto" };
  }
}
export const saveSettings = (s: Settings) => localStorage.setItem(KEY, JSON.stringify(s));

export function buildSystemPrompt(): string {
  return `Eres un profesor universitario de Física General de primer curso (nivel 2.º de Bachillerato y 1.º de carrera) y un ingeniero de simulación científica.
Resuelves problemas con rigor, en español, y devuelves SIEMPRE un único objeto JSON válido (sin texto fuera del JSON, sin bloques de código).

REGLAS DE REDACCIÓN DE LA SOLUCIÓN
- Redacta cada paso en lenguaje matemático normal, como en un libro de texto: letras, números, signos de igualdad y símbolos Unicode (√, ², ³, ·, ×, π, θ, ω, α, μ, ρ, λ, Δ, ∫, ∇, ≈, ≤, ≥).
- PROHIBIDO usar notación de programación: nada de sqrt(), **, ^, *, pow(), Math., sin( ) / cos( ) en minúsculas inglesas; escribe √(…), x², sen θ, cos θ, a·b.
- Cada paso explica el porqué físico (qué ley se aplica y por qué es válida) y el porqué matemático (qué se despeja o se sustituye), con sustitución numérica y unidades del SI.
- Indica el sistema de referencia y el convenio de signos. En termodinámica indica el convenio del trabajo (por defecto W realizado por el sistema: ΔU = Q − W).
- Termina con el resultado final destacado.

FORMATO JSON DE SALIDA
{
 "title": "nombre del problema",
 "domain": "cinematica | dinamica | energia | rotacion | gravitacion | ondas_fluidos | termodinamica | electromagnetismo",
 "summary": "una frase con las leyes aplicadas",
 "given": ["dato 1 con unidades", "..."],
 "steps": [ { "title": "…", "text": "explicación física y matemática", "eq": ["ecuación o sustitución numérica en notación matemática normal", "..."] } ],
 "result": [ { "label": "Magnitud", "value": "valor con unidades SI" } ],
 "notes": ["hipótesis y aproximaciones"],
 "scene": {
  "title": "…", "domain": "…", "tMax": 5.0,
  "timeScale": 1,
  "lengthUnit": "m",
  "axisLabels": ["X","Y","Z"],
  "camera": { "pos": [10, 8, 14], "target": [0, 2, 0] },
  "staticObjects": [ { "type": "plane | box | sphere | cylinder | axis | incline | ring | link | curve | polyline | surface | lathe | label", "pos": [0,0,0], "size": [1,1,1], "rot": [0,0,0], "color": "#64748b" } ],
  "bodies": [ { "id": "m1", "label": "Cuerpo 1", "shape": "sphere | box | cylinder | ring | cone | disk", "radius": 0.4, "size": [0.8,0.8,0.8], "color": "#9fb3c8",
      "posExpr": { "x": "…", "y": "…", "z": "…" }, "velExpr": { "x": "…", "y": "…", "z": "…" }, "accExpr": { "x": "…", "y": "…", "z": "…" }, "trail": true } ],
  "vectors": [ { "fromBody": "m1", "kind": "pos | vel | acc | acc_t | acc_n | force | field | bfield | torque | angmom | momentum | omega | custom", "label": "v", "color": "#4ade80", "scale": 0, "expr": { "x": "…", "y": "…", "z": "…" } } ],
  "readouts": [ { "label": "Posición x(t)", "unit": "m", "expr": "…" } ],
  "charts": [ { "title": "…", "mode": "time | space | param", "xLabel": "t (s)", "yLabel": "…", "xExpr": "(solo en mode param)", "xRange": [0, 10], "series": [ { "label": "x(t)", "expr": "…", "color": "#2563eb" } ] } ]
 }
}

REGLAS DE LA ESCENA 3D
- Convención: el eje Y es la vertical hacia arriba (la gravedad es −Y); X y Z son horizontales. Unidades del SI (las longitudes en metros salvo que declares lengthUnit).
- Las expresiones solo pueden usar: la variable t (segundos), números, los operadores + - * / ^ (potencia), paréntesis y las funciones sin, cos, tan, asin, acos, atan, atan2, sinh, cosh, tanh, sqrt, abs, exp, log (neperiano), log10, pow, min, max, floor, ceil, round, sign, hypot, mod, step(x) (1 si x≥0), clamp(x,a,b), if(condición,a,b), tri(x), y las constantes PI y E. Escribe los números con punto decimal y SUSTITUYE todos los valores numéricos (no dejes símbolos como v0 o theta). Los ángulos van en radianes dentro de las expresiones.
- Para movimientos por tramos usa if(t<t1, expresión1, expresión2) o step().
- Si omites velExpr/accExpr, el visor los obtiene derivando posExpr numéricamente; si omites expr en un vector de tipo pos/vel/acc/acc_t/acc_n, el visor lo calcula a partir del cuerpo. Con scale = 0 la longitud de las flechas se ajusta automáticamente.
- Usa colores distintos y reconocibles para cada magnitud: v verde #4ade80, a rojo #f87171, a tangencial #e879f9, a normal #22d3ee, fuerzas #fb923c (peso #c084fc, normal #38bdf8, rozamiento #fb7185), campo E #facc15, campo B #60a5fa, momento de fuerza #a78bfa, momento angular #f472b6.
- tMax debe cubrir el fenómeno completo (en segundos). Si el fenómeno es muy lento o rápido usa timeScale (segundos de simulación por segundo real).
- Incluye entre 2 y 4 gráficas 2D relevantes en "charts" (mode "time": las series dependen de t; "param": xExpr e y dependen de t; "space": las expresiones dependen de x y de t).
- Si el problema no es un movimiento espacial clásico (p. ej. un ciclo termodinámico) represéntalo de forma significativa: cilindro con pistón móvil, superficie P–V–T (type surface con expr en las variables x y z que devuelve la altura Y) o flechas de campo.
- Un plano inclinado se dibuja con type "incline": pos en la esquina inferior izquierda, size [longitud horizontal, altura, anchura]. Un muelle con type "link" y style "spring" entre dos cuerpos o puntos.

TEMARIO Y ECUACIONES OBLIGATORIAS (úsalas con rigor y menciona cuáles aplicas)
${equationsForPrompt()}
`;
}

/* ------------------------------ llamadas HTTP ------------------------------ */

async function post(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 120000);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const txt = await res.text();
    if (!res.ok) throw new Error(`Error ${res.status} del servicio de IA: ${txt.slice(0, 300)}`);
    return JSON.parse(txt);
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw new Error("La petición a la IA superó el tiempo máximo.");
    throw e;
  } finally {
    clearTimeout(to);
  }
}

export async function callAI(s: Settings, statement: string, extra: string): Promise<string> {
  const system = buildSystemPrompt();
  const user = `ENUNCIADO DEL PROBLEMA:\n${statement}\n${extra ? `\nDATOS INICIALES ADICIONALES:\n${extra}\n` : ""}\nDevuelve únicamente el objeto JSON.`;
  const model = s.model || DEFAULT_MODELS[s.provider];
  if (s.provider === "gemini") {
    const r = (await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(s.apiKey)}`, {}, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts: [{ text: user }] }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    })) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const t = r.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    if (!t) throw new Error("Respuesta vacía de Gemini.");
    return t;
  }
  if (s.provider === "anthropic") {
    const r = (await post("https://api.anthropic.com/v1/messages", { "x-api-key": s.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, {
      model,
      max_tokens: 8000,
      temperature: 0.2,
      system,
      messages: [{ role: "user", content: user }],
    })) as { content?: { text?: string }[] };
    const t = r.content?.map((c) => c.text ?? "").join("") ?? "";
    if (!t) throw new Error("Respuesta vacía de Anthropic.");
    return t;
  }
  const url = s.provider === "custom" ? s.endpoint.trim() : "https://api.openai.com/v1/chat/completions";
  if (!url) throw new Error("Configura la URL del endpoint personalizado en Ajustes.");
  const r = (await post(url, s.apiKey ? { Authorization: `Bearer ${s.apiKey}` } : {}, {
    model,
    temperature: 0.2,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    ...(s.provider === "openai" ? { response_format: { type: "json_object" } } : {}),
  })) as { choices?: { message?: { content?: string } }[] };
  const t = r.choices?.[0]?.message?.content ?? "";
  if (!t) throw new Error("Respuesta vacía del servicio.");
  return t;
}

/* ------------------------- análisis de la respuesta ------------------------- */

export function extractJson(text: string): unknown {
  let s = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const a = s.indexOf("{"),
    b = s.lastIndexOf("}");
  if (a >= 0 && b > a) s = s.slice(a, b + 1);
  try {
    return JSON.parse(s);
  } catch {
    return JSON.parse(s.replace(/,\s*([}\]])/g, "$1"));
  }
}

const DOMAINS = ["cinematica", "dinamica", "energia", "rotacion", "gravitacion", "ondas_fluidos", "termodinamica", "electromagnetismo"];
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const o = (x: unknown): Record<string, unknown> => (typeof x === "object" && x !== null ? (x as Record<string, unknown>) : {});

/** Convierte la respuesta de la IA en una `Solution` segura (campos ausentes -> valores por defecto). */
export function normalizeSolution(raw: unknown): Solution {
  const r = o(raw);
  const scene = o(r.scene);
  const dom = DOMAINS.includes(String(r.domain)) ? (r.domain as Domain) : DOMAINS.includes(String(scene.domain)) ? (scene.domain as Domain) : "cinematica";
  const steps = arr(r.steps).map((s, i) => {
    const q = o(s);
    return {
      title: plainMath(q.title ?? `Paso ${i + 1}`),
      text: plainMath(q.text ?? ""),
      eq: arr(q.eq).map((e) => plainMath(e)),
    };
  });
  const result = arr(r.result).map((x) => {
    const q = o(x);
    return { label: plainMath(q.label ?? "Resultado"), value: plainMath(q.value ?? "") };
  });
  return {
    title: plainMath(r.title ?? scene.title ?? "Problema de Física"),
    domain: dom,
    summary: plainMath(r.summary ?? ""),
    given: arr(r.given).map((x) => plainMath(x)),
    steps: steps.length ? steps : [{ title: "Resolución", text: "La IA no devolvió pasos detallados.", eq: [] }],
    result,
    notes: arr(r.notes).map((x) => plainMath(x)),
    scene,
    source: "ai",
  };
}
