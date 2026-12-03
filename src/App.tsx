import { useEffect, useState } from "react";
import Home from "./pages/Home";
import Theory from "./pages/Theory";
import Solver from "./pages/Solver";
import SettingsModal from "./components/SettingsModal";
import { loadSettings, type Settings } from "./lib/ai";
import { BLOCKS } from "./lib/syllabus";

type View = "inicio" | "teoria" | "solucionador";

/** Enrutado mínimo por hash (#/teoria/dinamica) compatible con GitHub Pages. */
function parseHash(): { view: View; block: string } {
  const [, v, b] = window.location.hash.split("/");
  const view: View = v === "teoria" || v === "solucionador" ? v : "inicio";
  const block = BLOCKS.some((x) => x.id === b) ? b : BLOCKS[0].id;
  return { view, block };
}

function Logo() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" fill="none" aria-hidden>
      <circle cx="16" cy="16" r="3" fill="#60a5fa" />
      <ellipse cx="16" cy="16" rx="13" ry="5.5" stroke="#e2e8f0" strokeWidth="1.5" />
      <ellipse cx="16" cy="16" rx="13" ry="5.5" stroke="#e2e8f0" strokeWidth="1.5" transform="rotate(60 16 16)" />
      <ellipse cx="16" cy="16" rx="13" ry="5.5" stroke="#e2e8f0" strokeWidth="1.5" transform="rotate(120 16 16)" />
    </svg>
  );
}

export default function App() {
  const [{ view, block }, setRoute] = useState(parseHash);
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    const h = () => setRoute(parseHash());
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);

  const go = (v: View, b?: string) => {
    window.location.hash = v === "teoria" ? `/teoria/${b ?? block}` : v === "solucionador" ? "/solucionador" : "/";
  };

  const nav: [View, string][] = [
    ["inicio", "Inicio"],
    ["teoria", "Teoría y gráficas"],
    ["solucionador", "Solucionador de problemas"],
  ];

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-700 bg-slate-900 text-white">
        <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-6 px-4 lg:px-6">
          <button onClick={() => go("inicio")} className="flex items-center gap-2.5">
            <Logo />
            <span className="font-serif text-lg font-semibold tracking-tight">General Physics</span>
          </button>
          <nav className="ml-4 flex gap-1">
            {nav.map(([v, l]) => (
              <button
                key={v}
                onClick={() => go(v)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${view === v ? "bg-slate-700 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}
              >
                {l}
              </button>
            ))}
          </nav>
          <button
            onClick={() => setShowSettings(true)}
            className="ml-auto rounded-md border border-slate-600 px-3 py-1.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
          >
            Ajustes / API Key
            <span className={`ml-2 inline-block h-2 w-2 rounded-full ${settings.apiKey && settings.mode === "auto" ? "bg-violet-400" : "bg-emerald-400"}`} title={settings.apiKey && settings.mode === "auto" ? "IA activa" : "Modo offline"} />
          </button>
        </div>
      </header>

      <main>
        {view === "inicio" && <Home onTheory={(id) => go("teoria", id)} onSolver={() => go("solucionador")} />}
        {view === "teoria" && <Theory blockId={block} onBlock={(id) => go("teoria", id)} />}
        {view === "solucionador" && <Solver settings={settings} onOpenSettings={() => setShowSettings(true)} />}
      </main>

      <footer className="mt-12 border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        General Physics · Física general para 2.º de Bachillerato y 1.º de carrera · Visualización con Three.js
      </footer>

      {showSettings && <SettingsModal settings={settings} onClose={() => setShowSettings(false)} onSave={setSettings} />}
    </div>
  );
}
