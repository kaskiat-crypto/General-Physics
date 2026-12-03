# General Physics

Aplicación web (SPA) de **Física General** de 2.º de Bachillerato y 1.º de carrera:

- **Teoría y gráficas**: 8 bloques (cinemática, dinámica, energía, sólido rígido, gravitación, oscilaciones/ondas/fluidos, termodinámica y electromagnetismo) con teoría, leyes, condiciones de validez, ecuaciones clave y 25 simuladores 2D + 3D con parámetros modificables en tiempo real.
- **Solucionador de problemas**: enunciado → resolución paso a paso (lenguaje matemático normal, unidades del SI) + gráfica 3D rotable + gráfica 2D. Funciona con IA (Gemini, OpenAI, Anthropic o endpoint compatible con OpenAI) o sin clave con el motor determinista.

## Estructura

```
src/
  App.tsx                    navegación (hash) y ajustes
  pages/                     Home, Theory (temario + simuladores), Solver
  components/
    SceneEngine.ts           visor 3D universal (Three.js + OrbitControls)
    Viewer3D.tsx             contenedor React: leyenda, escala, ayuda
    Chart2D.tsx              gráficas 2D en canvas (ejes, hover, cursor temporal)
    Workspace.tsx            controles Play/Pausa/Reiniciar, t, 0.1x-2x y lecturas en tiempo real
    SettingsModal.tsx        ajustes / API Key (localStorage)
  lib/
    expr.ts                  intérprete de expresiones seguro (sin eval)
    scene.ts                 validación del JSON de escena + valores por defecto + runtime
    physics.ts               RK4, tablas, raíces, constantes
    syllabus.ts              teoría y ecuaciones (también alimenta el prompt de la IA)
    sims1.ts, sims2.ts       simuladores de los 8 bloques
    offline.ts               motor determinista (modo offline)
    ai.ts                    clientes de IA, prompt de sistema y normalización de la respuesta
```

## JSON de escena

```json
{
  "title": "...", "domain": "cinematica | dinamica | energia | rotacion | gravitacion | ondas_fluidos | termodinamica | electromagnetismo",
  "tMax": 5.0, "camera": { "pos": [10, 8, 14], "target": [0, 2, 0] },
  "staticObjects": [{ "type": "plane|box|sphere|cylinder|axis|incline|ring|link|curve|polyline|surface|lathe|label", "pos": [0,0,0], "size": [1,1,1], "rot": [0,0,0], "color": "#..." }],
  "bodies": [{ "id": "m1", "label": "Cuerpo 1", "shape": "sphere|box|cylinder|ring|cone|disk", "posExpr": {"x":"...","y":"...","z":"..."}, "trail": true }],
  "vectors": [{ "fromBody": "m1", "kind": "vel|acc|acc_t|acc_n|force|field|bfield|torque|angmom|momentum|omega|pos|custom", "scale": 0, "expr": {"x":"...","y":"...","z":"..."} }],
  "readouts": [{ "label": "x(t)", "unit": "m", "expr": "..." }],
  "charts": [{ "title": "...", "mode": "time|space|param", "series": [{ "label": "...", "expr": "..." }] }]
}
```

Las expresiones admiten `t`, `sin, cos, tan, sqrt, abs, exp, log, pow, min, max, if, step, ...`, `PI`, `E` y `^` (potencia). Cualquier campo ausente o inválido se sustituye por un valor seguro.

## Desarrollo

```bash
npm install
npm run dev      # servidor de desarrollo
npm run build    # genera dist/index.html (un único archivo autocontenido)
```

## Publicar en GitHub Pages

1. Crea un repositorio en GitHub, por ejemplo `fisica-general`, y sube el proyecto:
   ```bash
   git init
   git add .
   git commit -m "General Physics"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/fisica-general.git
   git push -u origin main
   ```
2. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. El flujo `.github/workflows/deploy.yml` compila el proyecto y publica `dist/` en cada `push` a `main`.
   La web quedará en `https://TU_USUARIO.github.io/fisica-general/`.

Alternativa sin Actions: ejecuta `npm run build` y publica el contenido de `dist/` (un único `index.html`) en la rama `gh-pages` o en la carpeta `/docs`.

## API Key

Pulsa **Ajustes / API Key**, elige proveedor, pega la clave y guarda. Se almacena solo en `localStorage` del navegador y se envía únicamente al proveedor elegido. Sin clave (o en «Modo offline») se usa el motor determinista.
