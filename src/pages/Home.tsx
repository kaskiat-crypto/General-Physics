import { BLOCKS } from "../lib/syllabus";
import { SIMS } from "../lib/simulators";

interface Props {
  onTheory: (id?: string) => void;
  onSolver: () => void;
}

export default function Home({ onTheory, onSolver }: Props) {
  const nEq = BLOCKS.reduce((a, b) => a + b.equations.length, 0);
  const nSim = Object.values(SIMS).reduce((a, s) => a + s.length, 0);
  return (
    <div>
      <section className="border-b border-slate-200 bg-gradient-to-b from-slate-900 to-slate-800 text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-16 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <div className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-blue-300">Física general · 1.º de carrera y 2.º de Bachillerato</div>
            <h1 className="font-serif text-5xl font-semibold leading-tight">General Physics</h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-slate-300">
              Un entorno de estudio con teoría rigurosa, gráficas interactivas en 2D y 3D de cada fenómeno y un solucionador de problemas que representa cada enunciado en el espacio.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button onClick={() => onTheory()} className="rounded-md bg-blue-500 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-400">
                Teoría y gráficas interactivas
              </button>
              <button onClick={onSolver} className="rounded-md border border-slate-500 px-6 py-3 text-sm font-semibold text-white hover:bg-slate-700">
                Solucionador de problemas
              </button>
            </div>
          </div>
          <dl className="grid grid-cols-3 gap-4 text-center">
            {[
              [String(BLOCKS.length), "bloques temáticos"],
              [String(nEq), "ecuaciones clave"],
              [String(nSim), "simuladores 2D y 3D"],
            ].map(([v, l]) => (
              <div key={l} className="rounded-lg border border-slate-600 bg-slate-800/60 px-3 py-6">
                <dt className="font-serif text-4xl font-semibold text-white">{v}</dt>
                <dd className="mt-1 text-xs uppercase tracking-wide text-slate-400">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-12">
        <h2 className="font-serif text-2xl font-semibold text-slate-900">Temario</h2>
        <p className="mt-1 max-w-2xl text-slate-600">Cada bloque incluye teoría detallada, leyes, condiciones de validez, ecuaciones clave y simuladores con parámetros modificables en tiempo real.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BLOCKS.map((b) => (
            <button
              key={b.id}
              onClick={() => onTheory(b.id)}
              className="group flex flex-col rounded-lg border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-500 hover:shadow-md"
            >
              <span className="mb-3 flex h-8 w-8 items-center justify-center rounded bg-slate-900 text-sm font-semibold text-white group-hover:bg-blue-600">{b.n}</span>
              <span className="font-semibold text-slate-900">{b.title}</span>
              <span className="mt-1 line-clamp-3 text-sm text-slate-600">{b.summary}</span>
              <span className="mt-3 text-xs font-medium text-slate-500">
                {b.equations.length} ecuaciones · {SIMS[b.id]?.length ?? 0} simuladores
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-6 py-12 md:grid-cols-3">
          {[
            ["Teoría y gráficas", "Cada simulador combina una escena 3D con ejes graduados, vectores de colores diferenciados y una gráfica 2D sincronizada con el tiempo. Los controles permiten pausar, reiniciar, arrastrar el instante t y cambiar la velocidad de reproducción."],
            ["Solucionador", "Escribe el enunciado y obtén la resolución razonada con unidades del SI, el resultado final destacado, una gráfica 3D rotable y una gráfica 2D. Con una API Key usa IA; sin ella, funciona el motor determinista."],
            ["Rigor y seguridad", "Las expresiones matemáticas de las escenas se evalúan con un intérprete propio y seguro. Si la IA devuelve un JSON incompleto, se aplican valores por defecto y la interfaz no se rompe."],
          ].map(([t, d]) => (
            <div key={t}>
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-blue-700">{t}</h3>
              <p className="text-[15px] leading-relaxed text-slate-600">{d}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
