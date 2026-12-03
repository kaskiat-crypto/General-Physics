import { useState } from "react";
import { DEFAULT_MODELS, saveSettings, type Provider, type Settings } from "../lib/ai";

interface Props {
  settings: Settings;
  onClose: () => void;
  onSave: (s: Settings) => void;
}

const PROVIDERS: { id: Provider; label: string; hint: string }[] = [
  { id: "gemini", label: "Google Gemini", hint: "Clave de Google AI Studio. Modelo recomendado: gemini-2.5-flash." },
  { id: "openai", label: "OpenAI", hint: "Clave de la plataforma OpenAI. Modelo recomendado: gpt-4o-mini o superior." },
  { id: "anthropic", label: "Anthropic (Claude)", hint: "Clave de la consola de Anthropic. Se envía la cabecera de acceso directo desde navegador." },
  { id: "custom", label: "Endpoint personalizado (compatible con OpenAI)", hint: "URL completa de /v1/chat/completions de tu servidor o pasarela (Ollama, LM Studio, OpenRouter…)." },
];

export default function SettingsModal({ settings, onClose, onSave }: Props) {
  const [s, setS] = useState<Settings>(settings);
  const prov = PROVIDERS.find((p) => p.id === s.provider)!;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Ajustes y API Key</h2>
            <p className="text-sm text-slate-500">Se guardan únicamente en el almacenamiento local (localStorage) de este navegador.</p>
          </div>
          <button onClick={onClose} className="rounded px-2 py-1 text-slate-500 hover:bg-slate-100" aria-label="Cerrar">
            ✕
          </button>
        </div>
        <div className="space-y-4 text-sm">
          <label className="block">
            <span className="mb-1 block font-medium text-slate-700">Modo de resolución</span>
            <select
              value={s.mode}
              onChange={(e) => setS({ ...s, mode: e.target.value as Settings["mode"] })}
              className="w-full rounded border border-slate-300 px-3 py-2"
            >
              <option value="auto">Automático: IA si hay clave; si no, motor determinista</option>
              <option value="offline">Modo offline: motor determinista y problemas tipo</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block font-medium text-slate-700">Proveedor de IA</span>
            <select
              value={s.provider}
              onChange={(e) => {
                const provider = e.target.value as Provider;
                setS({ ...s, provider, model: DEFAULT_MODELS[provider] });
              }}
              className="w-full rounded border border-slate-300 px-3 py-2"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-slate-500">{prov.hint}</span>
          </label>
          {s.provider === "custom" && (
            <label className="block">
              <span className="mb-1 block font-medium text-slate-700">URL del endpoint</span>
              <input
                value={s.endpoint}
                onChange={(e) => setS({ ...s, endpoint: e.target.value })}
                placeholder="https://mi-servidor/v1/chat/completions"
                className="w-full rounded border border-slate-300 px-3 py-2"
              />
            </label>
          )}
          <label className="block">
            <span className="mb-1 block font-medium text-slate-700">API Key</span>
            <input
              type="password"
              value={s.apiKey}
              onChange={(e) => setS({ ...s, apiKey: e.target.value })}
              placeholder="Pega aquí tu clave"
              autoComplete="off"
              className="w-full rounded border border-slate-300 px-3 py-2 font-mono"
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium text-slate-700">Modelo</span>
            <input value={s.model} onChange={(e) => setS({ ...s, model: e.target.value })} className="w-full rounded border border-slate-300 px-3 py-2 font-mono" />
          </label>
          <p className="rounded bg-amber-50 px-3 py-2 text-xs text-amber-800">
            La clave se envía solo al proveedor que elijas. En un sitio público (GitHub Pages) evita guardar claves en ordenadores compartidos y usa claves con límite de gasto.
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={() => {
              const cleared = { ...s, apiKey: "" };
              setS(cleared);
              saveSettings(cleared);
              onSave(cleared);
            }}
            className="rounded border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Borrar clave
          </button>
          <button
            onClick={() => {
              saveSettings(s);
              onSave(s);
              onClose();
            }}
            className="rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
