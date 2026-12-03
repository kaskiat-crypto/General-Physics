import { useEffect, useMemo, useState } from "react";
import { BLOCKS, blockById } from "../lib/syllabus";
import { SIMS, defaultsOf } from "../lib/simulators";
import { createRuntime, sanitizeScene } from "../lib/scene";
import Workspace from "../components/Workspace";
import type { SimDef } from "../lib/types";

interface Props {
  blockId: string;
  onBlock: (id: string) => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="mb-3 border-b border-slate-100 pb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

function ParamPanel({ sim, params, onChange }: { sim: SimDef; params: Record<string, number>; onChange: (k: string, v: number) => void }) {
  return (
    <div className="rounded-lg border border-slate-300 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Parámetros</h4>
        <button
          onClick={() => Object.entries(defaultsOf(sim)).forEach(([k, v]) => onChange(k, v))}
          className="text-xs font-medium text-blue-600 hover:underline"
        >
          Valores por defecto
        </button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {sim.params.map((p) => (
          <div key={p.key}>
            <label className="mb-1 flex items-baseline justify-between gap-2 text-xs font-medium text-slate-700">
              <span>{p.label}</span>
              {!p.options && (
                <span className="font-mono text-slate-900">
                  {Number.isInteger(p.step) ? params[p.key] : (+params[p.key]).toFixed(Math.min(3, Math.max(0, -Math.floor(Math.log10(p.step)))))}{" "}
                  <span className="text-slate-500">{p.unit}</span>
                </span>
              )}
            </label>
            {p.options ? (
              <select
                value={params[p.key]}
                onChange={(e) => onChange(p.key, parseFloat(e.target.value))}
                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
              >
                {p.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="range"
                min={p.min}
                max={p.max}
                step={p.step}
                value={params[p.key]}
                onChange={(e) => onChange(p.key, parseFloat(e.target.value))}
                className="w-full accent-blue-600"
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Simulator({ blockId }: { blockId: string }) {
  const sims = SIMS[blockId] ?? [];
  const [simId, setSimId] = useState(sims[0]?.id);
  const sim = sims.find((s) => s.id === simId) ?? sims[0];
  const [params, setParams] = useState<Record<string, number>>(() => (sim ? defaultsOf(sim) : {}));

  const pick = (s: SimDef) => {
    setSimId(s.id);
    setParams(defaultsOf(s));
  };

  const built = useMemo(() => {
    if (!sim) return null;
    try {
      const b = sim.build(params);
      const { spec, warnings } = sanitizeScene(b.scene);
      return { rt: createRuntime(spec, warnings), results: b.results, error: null as string | null };
    } catch (e) {
      return { rt: null, results: [], error: e instanceof Error ? e.message : "Error desconocido" };
    }
  }, [sim, params]);

  if (!sim) return <p className="text-slate-500">No hay simuladores en este bloque.</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {sims.map((s) => (
          <button
            key={s.id}
            onClick={() => pick(s)}
            className={`rounded-md border px-3 py-2 text-sm font-medium transition ${
              s.id === sim.id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400"
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>
      <p className="rounded-md border-l-4 border-blue-600 bg-blue-50 px-4 py-3 text-sm text-slate-700">{sim.description}</p>
      <ParamPanel sim={sim} params={params} onChange={(k, v) => setParams((p) => ({ ...p, [k]: v }))} />
      {built?.error && <p className="rounded bg-red-50 px-4 py-3 text-sm text-red-700">No se pudo generar la simulación con estos parámetros: {built.error}</p>}
      <Workspace runtime={built?.rt ?? null} cameraKey={`${blockId}/${sim.id}`} layout="side" autoPlay />
      {built && built.results.length > 0 && (
        <div className="rounded-lg border border-slate-300 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Resultados calculados con las ecuaciones del bloque</div>
          <dl className="grid gap-x-8 px-4 py-2 text-sm md:grid-cols-2">
            {built.results.map((r, i) => (
              <div key={i} className="flex items-baseline justify-between gap-4 border-b border-slate-100 py-1.5">
                <dt className="text-slate-600">{r.label}</dt>
                <dd className="text-right font-mono text-slate-900">{r.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}

export default function Theory({ blockId, onBlock }: Props) {
  const block = blockById(blockId);
  const [tab, setTab] = useState<"teoria" | "graficas">("teoria");
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [blockId]);

  return (
    <div className="mx-auto flex max-w-[1500px] gap-6 px-4 py-6 lg:px-6">
      <aside className="hidden w-64 shrink-0 lg:block">
        <nav className="sticky top-20 rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
          <div className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Bloques de contenido</div>
          {BLOCKS.map((b) => (
            <button
              key={b.id}
              onClick={() => onBlock(b.id)}
              className={`flex w-full items-start gap-3 rounded-md px-3 py-2 text-left text-sm transition ${
                b.id === block.id ? "bg-blue-50 font-medium text-blue-800" : "text-slate-700 hover:bg-slate-50"
              }`}
            >
              <span className={`mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs font-semibold ${b.id === block.id ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-600"}`}>{b.n}</span>
              <span>{b.title}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 flex-1">
        <select value={block.id} onChange={(e) => onBlock(e.target.value)} className="mb-4 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm lg:hidden">
          {BLOCKS.map((b) => (
            <option key={b.id} value={b.id}>
              Bloque {b.n}. {b.title}
            </option>
          ))}
        </select>
        <header className="mb-5">
          <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">Bloque {block.n}</div>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-slate-900">{block.title}</h1>
          <p className="mt-2 max-w-3xl text-slate-600">{block.summary}</p>
        </header>

        <div className="mb-5 flex gap-1 border-b border-slate-300">
          {(
            [
              ["teoria", "Teoría y ecuaciones"],
              ["graficas", "Gráficas interactivas 2D y 3D"],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${tab === k ? "border-blue-600 text-blue-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}
            >
              {l}
            </button>
          ))}
        </div>

        {tab === "teoria" ? (
          <div className="grid gap-5 xl:grid-cols-2">
            <Section title="Intuición física">
              <ul className="space-y-3 text-[15px] leading-relaxed text-slate-700">
                {block.intuition.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </Section>
            <Section title="Leyes fundamentales">
              <ul className="list-disc space-y-2 pl-5 text-[15px] text-slate-700">
                {block.laws.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </Section>
            <Section title="Condiciones de validez">
              <ul className="list-disc space-y-2 pl-5 text-[15px] text-slate-700">
                {block.validity.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </Section>
            <Section title="Tipos de ejercicios">
              <ul className="list-disc space-y-2 pl-5 text-[15px] text-slate-700">
                {block.exercises.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </Section>
            <div className="xl:col-span-2">
              <Section title="Ecuaciones clave">
                <div className="divide-y divide-slate-100">
                  {block.equations.map((e, i) => (
                    <div key={i} className="grid gap-1 py-2.5 md:grid-cols-[240px_1fr] md:gap-4">
                      <div className="text-sm font-medium text-slate-600">{e.name}</div>
                      <div className="font-serif text-[17px] text-slate-900">{e.eq}</div>
                    </div>
                  ))}
                </div>
              </Section>
            </div>
            <div className="xl:col-span-2">
              <button onClick={() => setTab("graficas")} className="rounded-md bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700">
                Abrir las gráficas interactivas de este bloque
              </button>
            </div>
          </div>
        ) : (
          <Simulator key={block.id} blockId={block.id} />
        )}
      </div>
    </div>
  );
}
