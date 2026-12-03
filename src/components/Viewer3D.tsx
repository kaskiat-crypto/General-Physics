import { useEffect, useRef, useState } from "react";
import { SceneEngine, type LoadInfo } from "./SceneEngine";
import type { Runtime } from "../lib/scene";
import { fmt } from "../lib/format";

interface Props {
  runtime: Runtime | null;
  t: number;
  cameraKey: string;
  emptyText?: string;
  className?: string;
}

/** Contenedor React del visor Three.js: leyenda de vectores, escala y ayuda de interacción. */
export default function Viewer3D({ runtime, t, cameraKey, emptyText, className = "" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const eng = useRef<SceneEngine | null>(null);
  const lastKey = useRef("");
  const tRef = useRef(t);
  tRef.current = t;
  const [info, setInfo] = useState<LoadInfo | null>(null);

  useEffect(() => {
    const e = new SceneEngine(ref.current!);
    eng.current = e;
    return () => {
      e.dispose();
      eng.current = null;
    };
  }, []);

  useEffect(() => {
    const e = eng.current;
    if (!e) return;
    if (!runtime) {
      e.empty();
      setInfo(null);
      lastKey.current = "";
      return;
    }
    const reset = lastKey.current !== cameraKey;
    lastKey.current = cameraKey;
    setInfo(e.load(runtime, reset));
    e.setTime(tRef.current);
  }, [runtime, cameraKey]);

  useEffect(() => {
    eng.current?.setTime(t);
  }, [t, runtime]);

  return (
    <div className={`relative overflow-hidden rounded-lg border border-slate-700 bg-[#0b1220] ${className}`}>
      <div ref={ref} className="absolute inset-0" />
      {!runtime && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
          <div>
            <div className="mx-auto mb-3 h-10 w-10 rounded border border-slate-600" />
            <p className="max-w-xs text-sm text-slate-400">{emptyText ?? "Visor 3D sin datos."}</p>
          </div>
        </div>
      )}
      {runtime && info && (
        <>
          <div className="pointer-events-none absolute left-3 top-3 rounded bg-slate-900/80 px-2.5 py-1.5 text-[11px] leading-snug text-slate-300">
            <div className="font-semibold text-slate-100">Vista 3D</div>
            <div>
              Cuadrícula: 1 div = {fmt(info.gridStep, 3)} {info.unit}
            </div>
            <div className="text-slate-500">Arrastrar: rotar · Rueda: zoom · Clic dcho.: desplazar</div>
          </div>
          {info.legend.length > 0 && (
            <div className="pointer-events-none absolute bottom-3 left-3 max-h-[45%] overflow-hidden rounded bg-slate-900/85 px-3 py-2 text-[11px] text-slate-200">
              <div className="mb-1 font-semibold uppercase tracking-wide text-slate-400">Leyenda de vectores</div>
              {info.legend.slice(0, 10).map((l) => (
                <div key={l.label + l.color} className="flex items-center gap-2 py-[1px]">
                  <span className="inline-block h-[3px] w-6 rounded" style={{ background: l.color }} />
                  <span className="font-medium">{l.label}</span>
                  <span className="text-slate-400">{l.kind}</span>
                  <span className="text-slate-500">· {l.scaleText}</span>
                </div>
              ))}
            </div>
          )}
          <button
            onClick={() => eng.current?.resetCamera()}
            className="absolute right-3 top-3 rounded border border-slate-600 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
          >
            Restablecer vista
          </button>
        </>
      )}
    </div>
  );
}
