import { useMemo, useState } from "react";
import Workspace from "../components/Workspace";
import { createRuntime, sanitizeScene } from "../lib/scene";
import { callAI, extractJson, normalizeSolution, type Settings } from "../lib/ai";
import { EXAMPLE_STATEMENTS, SUPPORTED_OFFLINE, parseOverrides, solveOffline, type Solution } from "../lib/offline";

interface Props {
  settings: Settings;
  onOpenSettings: () => void;
}

function SolutionView({ sol }: { sol: Solution }) {
  const [showJson, setShowJson] = useState(false);
  const json = useMemo(() => JSON.stringify(sol.scene, (k, v) => (k === "tables" ? "[tablas numéricas precalculadas]" : v), 2), [sol]);
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-slate-300 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-serif text-2xl font-semibold text-slate-900">{sol.title}</h2>
          <span className={`rounded px-2 py-0.5 text-xs font-medium ${sol.source === "ai" ? "bg-violet-100 text-violet-800" : "bg-emerald-100 text-emerald-800"}`}>
            {sol.source === "ai" ? "Resuelto con IA" : "Motor determinista"}
          </span>
        </div>
        {sol.summary && <p className="mt-2 text-slate-600">{sol.summary}</p>}
        {sol.given.length > 0 && (
          <div className="mt-4">
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Datos</h3>
            <ul className="list-disc space-y-0.5 pl-5 text-sm text-slate-700">
              {sol.given.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {sol.steps.map((s, i) => (
        <div key={i} className="rounded-lg border border-slate-300 bg-white p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-semibold text-white">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold text-slate-900">{s.title}</h3>
              {s.text && <p className="mt-1 text-[15px] leading-relaxed text-slate-700">{s.text}</p>}
              {s.eq && s.eq.length > 0 && (
                <div className="mt-3 space-y-1.5 rounded-md border-l-4 border-blue-600 bg-slate-50 px-4 py-3">
                  {s.eq.map((e, k) => (
                    <div key={k} className="overflow-x-auto font-serif text-[17px] text-slate-900">
                      {e}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ))}

      {sol.result.length > 0 && (
        <div className="rounded-lg border-2 border-blue-600 bg-blue-50 p-5 shadow-sm">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-blue-800">Resultado final</h3>
          <dl className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
            {sol.result.map((r, i) => (
              <div key={i} className="flex items-baseline justify-between gap-3 border-b border-blue-100 py-1.5">
                <dt className="text-sm text-slate-700">{r.label}</dt>
                <dd className="text-right font-serif text-lg font-semibold text-blue-900">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {sol.notes.length > 0 && (
        <div className="rounded-lg border border-slate-300 bg-white p-4 text-sm text-slate-600">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Hipótesis y observaciones</h3>
          <ul className="list-disc space-y-1 pl-5">
            {sol.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-lg border border-slate-300 bg-white">
        <button onClick={() => setShowJson((v) => !v)} className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-medium text-slate-700">
          JSON de escena que alimenta el visor
          <span className="text-slate-400">{showJson ? "Ocultar" : "Mostrar"}</span>
        </button>
        {showJson && (
          <div className="border-t border-slate-200">
            <div className="flex justify-end px-3 pt-2">
              <button onClick={() => navigator.clipboard?.writeText(json)} className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-600 hover:bg-slate-50">
                Copiar
              </button>
            </div>
            <pre className="max-h-96 overflow-auto p-4 font-mono text-xs text-slate-700">{json}</pre>
          </div>
        )}
      </div>
    </div>
  );
}

export default function Solver({ settings, onOpenSettings }: Props) {
  const [statement, setStatement] = useState("");
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sol, setSol] = useState<Solution | null>(null);
  const [n, setN] = useState(0);

  const runtime = useMemo(() => {
    if (!sol) return null;
    try {
      const { spec, warnings } = sanitizeScene(sol.scene);
      return createRuntime(spec, warnings);
    } catch {
      return null;
    }
  }, [sol]);

  const useAI = settings.mode === "auto" && settings.apiKey.trim().length > 0;

  async function solve() {
    if (!statement.trim()) {
      setError("Escribe primero el enunciado del problema.");
      return;
    }
    setBusy(true);
    setError(null);
    let result: Solution | null = null;
    let aiError = "";
    if (useAI) {
      try {
        const txt = await callAI(settings, statement, extra);
        result = normalizeSolution(extractJson(txt));
      } catch (e) {
        aiError = e instanceof Error ? e.message : "error desconocido";
      }
    }
    if (!result) {
      result = solveOffline(statement, parseOverrides(extra));
      if (result && aiError) result.notes.unshift(`La IA no respondió correctamente (${aiError}); se resolvió con el motor determinista.`);
    }
    setBusy(false);
    if (!result) {
      setSol(null);
      setError(aiError ? `La IA falló (${aiError}) y el motor determinista no reconoce este tipo de problema.` : "El motor determinista no ha reconocido este tipo de problema. Configura una API Key en Ajustes para resolver enunciados generales con IA, o usa uno de los tipos soportados.");
      return;
    }
    setSol(result);
    setN((x) => x + 1);
  }

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6 lg:px-6">
      <header className="mb-5">
        <h1 className="font-serif text-3xl font-semibold text-slate-900">Solucionador de problemas</h1>
        <p className="mt-1 max-w-3xl text-slate-600">
          Introduce el enunciado. Obtendrás la resolución paso a paso con unidades del SI, una gráfica 3D rotable y una gráfica 2D de las magnitudes del problema.
        </p>
      </header>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="space-y-4">
          <div className="rounded-lg border border-slate-300 bg-white p-5 shadow-sm">
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm font-semibold text-slate-800" htmlFor="enun">
                Enunciado del problema
              </label>
              <span className={`rounded px-2 py-0.5 text-xs font-medium ${useAI ? "bg-violet-100 text-violet-800" : "bg-emerald-100 text-emerald-800"}`}>
                {useAI ? `IA: ${settings.provider}` : "Modo offline"}
              </span>
            </div>
            <textarea
              id="enun"
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              rows={6}
              placeholder="Escribe aquí el enunciado completo con sus datos y unidades…"
              className="w-full resize-y rounded-md border border-slate-300 px-3 py-2 text-[15px] focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <label className="mb-1 mt-3 block text-sm font-medium text-slate-700" htmlFor="extra">
              Datos iniciales (opcional)
            </label>
            <input
              id="extra"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder="Ejemplo: v0 = 20; theta = 35; y0 = 5"
              className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            <p className="mt-1 text-xs text-slate-500">Pares nombre = valor separados por punto y coma, en unidades del SI. En modo offline sustituyen a los datos extraídos del enunciado.</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                onClick={solve}
                disabled={busy}
                className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {busy ? "Resolviendo…" : "Resolver y graficar"}
              </button>
              <button
                onClick={() => {
                  setStatement("");
                  setExtra("");
                  setSol(null);
                  setError(null);
                }}
                className="rounded-md border border-slate-300 px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
              >
                Limpiar
              </button>
              <button onClick={onOpenSettings} className="ml-auto text-sm font-medium text-blue-700 hover:underline">
                Ajustes / API Key
              </button>
            </div>
            {error && <p className="mt-3 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          </div>

          <details className="rounded-lg border border-slate-300 bg-white p-4 text-sm shadow-sm">
            <summary className="cursor-pointer font-medium text-slate-700">Enunciados tipo y problemas soportados sin API Key</summary>
            <div className="mt-3 flex flex-wrap gap-2">
              {EXAMPLE_STATEMENTS.map((e) => (
                <button key={e.label} onClick={() => setStatement(e.text)} className="rounded border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-500 hover:text-blue-700">
                  {e.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-slate-500">Estos botones solo rellenan el enunciado; la gráfica se genera cuando pulsas «Resolver y graficar».</p>
            <ul className="mt-3 list-disc space-y-0.5 pl-5 text-xs text-slate-600">
              {SUPPORTED_OFFLINE.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </details>

          {sol ? (
            <SolutionView sol={sol} />
          ) : (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-8 text-center text-sm text-slate-500">La resolución paso a paso aparecerá aquí.</div>
          )}
        </div>

        <div className="xl:sticky xl:top-20 xl:max-h-[calc(100vh-6rem)] xl:self-start xl:overflow-y-auto xl:pr-1">
          <Workspace
            runtime={runtime}
            cameraKey={`solve-${n}`}
            layout="stack"
            autoPlay
            empty3D="La gráfica 3D se generará cuando introduzcas un problema y pulses «Resolver y graficar»."
            empty2D="La gráfica 2D se generará a partir del problema resuelto."
          />
        </div>
      </div>
    </div>
  );
}
