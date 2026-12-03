import { useEffect, useMemo, useRef, useState } from "react";
import Viewer3D from "./Viewer3D";
import Chart2D from "./Chart2D";
import type { Runtime } from "../lib/scene";
import { fmt } from "../lib/format";

interface Props {
  runtime: Runtime | null;
  cameraKey: string;
  layout: "side" | "stack";
  autoPlay?: boolean;
  empty3D?: string;
  empty2D?: string;
}

const SPEEDS = [0.1, 0.5, 1, 2];

/** Espacio de trabajo común: visor 3D + gráfica 2D + controles temporales + lecturas en tiempo real. */
export default function Workspace({ runtime, cameraKey, layout, autoPlay = false, empty3D, empty2D }: Props) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [chartIdx, setChartIdx] = useState(0);
  const tRef = useRef(0);
  const keyRef = useRef("");
  const tMax = runtime?.spec.tMax ?? 1;

  // nueva escena / nuevo simulador: reinicio del tiempo
  useEffect(() => {
    if (keyRef.current !== cameraKey) {
      keyRef.current = cameraKey;
      tRef.current = 0;
      setT(0);
      setChartIdx(0);
      setPlaying(autoPlay && !!runtime);
    } else if (runtime && tRef.current > runtime.spec.tMax) {
      tRef.current = runtime.spec.tMax;
      setT(runtime.spec.tMax);
    }
  }, [cameraKey, runtime, autoPlay]);

  useEffect(() => {
    if (!playing || !runtime) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      let nt = tRef.current + dt * speed * runtime.spec.timeScale;
      if (nt >= runtime.spec.tMax) {
        if (loop) nt = 0;
        else {
          nt = runtime.spec.tMax;
          setPlaying(false);
        }
      }
      tRef.current = nt;
      setT(nt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, loop, runtime]);

  const setTime = (v: number) => {
    tRef.current = v;
    setT(v);
  };
  const togglePlay = () => {
    if (!runtime) return;
    if (!playing && tRef.current >= tMax - 1e-9) setTime(0);
    setPlaying((p) => !p);
  };

  const charts = runtime?.spec.charts ?? [];
  const chart = charts[Math.min(chartIdx, Math.max(charts.length - 1, 0))] ?? null;
  const sample = useMemo(() => (runtime ? runtime.sample(t) : null), [runtime, t]);
  const unit = runtime?.spec.lengthUnit ?? "m";
  const v3 = (a: number[]) => `(${fmt(a[0], 3)}; ${fmt(a[1], 3)}; ${fmt(a[2], 3)})`;
  const mag = (a: number[]) => Math.hypot(a[0], a[1], a[2]);

  const viewer = (
    <Viewer3D
      runtime={runtime}
      t={t}
      cameraKey={cameraKey}
      emptyText={empty3D}
      className={layout === "side" ? "h-[440px] lg:h-[500px]" : "h-[420px]"}
    />
  );

  const chartPanel = (
    <div>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {charts.length === 0 ? (
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Gráfica 2D</span>
        ) : (
          charts.map((c, i) => (
            <button
              key={c.title + i}
              onClick={() => setChartIdx(i)}
              className={`rounded border px-2.5 py-1 text-xs font-medium transition ${
                i === chartIdx ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {c.title.length > 34 ? c.title.slice(0, 32) + "…" : c.title}
            </button>
          ))
        )}
      </div>
      <Chart2D
        runtime={runtime}
        chart={chart}
        t={t}
        emptyText={empty2D}
        className={layout === "side" ? "h-[400px] lg:h-[458px]" : "h-[360px]"}
      />
    </div>
  );

  const playbar = (
    <div className="rounded-lg border border-slate-300 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={togglePlay}
          disabled={!runtime}
          className="w-24 rounded bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-40"
        >
          {playing ? "Pausa" : "Reproducir"}
        </button>
        <button
          onClick={() => {
            setPlaying(false);
            setTime(0);
          }}
          disabled={!runtime}
          className="rounded border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
        >
          Reiniciar
        </button>
        <div className="flex items-center gap-1 text-xs text-slate-500">
          <span className="mr-1">Velocidad</span>
          {SPEEDS.map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`rounded border px-2 py-1 font-medium ${
                s === speed ? "border-blue-600 bg-blue-50 text-blue-700" : "border-slate-300 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {s}×
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-xs text-slate-600">
          <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> Bucle
        </label>
        <div className="ml-auto font-mono text-sm text-slate-800">
          t = {fmt(t, 4)} s <span className="text-slate-400">/ {fmt(tMax, 4)} s</span>
        </div>
      </div>
      <input
        type="range"
        min={0}
        max={tMax}
        step={tMax / 1000}
        value={Math.min(t, tMax)}
        disabled={!runtime}
        onChange={(e) => {
          setPlaying(false);
          setTime(parseFloat(e.target.value));
        }}
        className="mt-2 w-full accent-blue-600"
      />
    </div>
  );

  const readouts = (
    <div className="rounded-lg border border-slate-300 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Lecturas en tiempo real
      </div>
      {!sample ? (
        <p className="px-4 py-4 text-sm text-slate-400">Sin datos: las magnitudes aparecerán al resolver el problema.</p>
      ) : (
        <div className="grid gap-x-6 gap-y-0 px-4 py-2 text-sm md:grid-cols-2">
          {sample.bodies.slice(0, 3).map((b) => (
            <div key={b.id} className="border-b border-slate-100 py-2 md:col-span-1">
              <div className="mb-1 flex items-center gap-2 font-medium text-slate-800">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />
                {b.label}
              </div>
              <table className="w-full font-mono text-xs text-slate-700">
                <tbody>
                  <tr>
                    <td className="pr-2 text-slate-500">r(t)</td>
                    <td>
                      {v3(b.pos)} {unit}
                    </td>
                  </tr>
                  <tr>
                    <td className="pr-2 text-slate-500">v(t)</td>
                    <td>
                      {v3(b.vel)} · |v| = {fmt(mag(b.vel), 4)}
                    </td>
                  </tr>
                  <tr>
                    <td className="pr-2 text-slate-500">a(t)</td>
                    <td>
                      {v3(b.acc)} · |a| = {fmt(mag(b.acc), 4)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))}
          {sample.readouts.length > 0 && (
            <div className="py-2 md:col-span-2">
              <table className="w-full text-xs">
                <tbody>
                  {sample.readouts.map((r, i) => (
                    <tr key={i} className="border-t border-slate-100 first:border-0">
                      <td className="py-1 pr-3 text-slate-600">{r.label}</td>
                      <td className="py-1 text-right font-mono text-slate-900">
                        {fmt(r.value, 4)} <span className="text-slate-500">{r.unit}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {runtime && runtime.warnings.length > 0 && (
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          Se aplicaron valores seguros por defecto ({runtime.warnings.length} aviso{runtime.warnings.length > 1 ? "s" : ""}):{" "}
          {runtime.warnings.slice(0, 3).join(" · ")}
        </div>
      )}
    </div>
  );

  if (layout === "side") {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 xl:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Visualización 3D</div>
            {viewer}
          </div>
          {chartPanel}
        </div>
        {playbar}
        {readouts}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div>
        <div className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Gráfica 3D</div>
        {viewer}
      </div>
      {playbar}
      {chartPanel}
      {readouts}
    </div>
  );
}
