import { useEffect, useMemo, useRef, useState } from "react";
import type { Runtime } from "../lib/scene";
import type { ChartSpec } from "../lib/types";
import type { Vars } from "../lib/expr";
import { niceStep } from "../lib/physics";
import { sup } from "../lib/format";

interface Props {
  runtime: Runtime | null;
  chart: ChartSpec | null;
  t: number;
  className?: string;
  emptyText?: string;
}

const M = { l: 62, r: 16, t: 56, b: 44 };

function niceTicks(min: number, max: number, count = 6) {
  const step = niceStep(max - min || 1, count);
  const out: number[] = [];
  for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return { ticks: out, step };
}

function tickText(v: number, step: number) {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) {
    const [m, e] = v.toExponential(1).split("e");
    return `${parseFloat(m)}×10${sup(String(parseInt(e, 10)))}`;
  }
  const dec = Math.min(Math.max(0, -Math.floor(Math.log10(step) + 1e-9)), 6);
  return v.toFixed(dec).replace(".", ",");
}

const valText = (v: number) => {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) {
    const [m, e] = v.toExponential(3).split("e");
    return `${parseFloat(m)}×10${sup(String(parseInt(e, 10)))}`;
  }
  return parseFloat(v.toPrecision(4)).toString().replace(".", ",");
};

interface Prepared {
  xr: [number, number];
  yr: [number, number];
  pts: [number, number][][]; // para time/param
}

/** Gráfica 2D en canvas: ejes con graduación, rejilla, leyenda, cursor temporal y lectura por hover. */
export default function Chart2D({ runtime, chart, t, className = "", emptyText }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const hover = useRef<number | null>(null);
  const [size, setSize] = useState({ w: 400, h: 300 });
  const [, bump] = useState(0);

  useEffect(() => {
    const ro = new ResizeObserver(() => {
      if (wrap.current) setSize({ w: wrap.current.clientWidth, h: wrap.current.clientHeight });
    });
    if (wrap.current) ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  const prep = useMemo<Prepared | null>(() => {
    if (!runtime || !chart) return null;
    const tMax = runtime.spec.tMax;
    const fns = chart.series.map((s) => runtime.compile(s.expr));
    const v: Vars = { t: 0, x: 0, y: 0, z: 0, u: 0 };
    const N = 420;
    const pts: [number, number][][] = chart.series.map(() => []);
    let xmin = Infinity,
      xmax = -Infinity,
      ymin = Infinity,
      ymax = -Infinity;
    const upd = (x: number, y: number) => {
      if (!Number.isFinite(y) || !Number.isFinite(x)) return;
      xmin = Math.min(xmin, x);
      xmax = Math.max(xmax, x);
      ymin = Math.min(ymin, y);
      ymax = Math.max(ymax, y);
    };
    if (chart.mode === "space") {
      const [a, b] = chart.xRange ?? [0, 1];
      xmin = a;
      xmax = b;
      for (let k = 0; k <= 8; k++) {
        v.t = (tMax * k) / 8;
        for (const f of fns)
          for (let i = 0; i <= 120; i++) {
            const x = a + ((b - a) * i) / 120;
            v.x = x;
            v.y = x;
            v.z = x;
            upd(x, f(v));
          }
      }
    } else {
      const fx = chart.mode === "param" && chart.xExpr ? runtime.compile(chart.xExpr) : null;
      for (let i = 0; i <= N; i++) {
        const tt = (tMax * i) / N;
        v.t = tt;
        const x = fx ? fx(v) : tt;
        fns.forEach((f, k) => {
          const y = f(v);
          pts[k].push([x, y]);
          upd(x, y);
        });
      }
    }
    if (!Number.isFinite(xmin) || xmin === xmax) {
      xmin = (Number.isFinite(xmin) ? xmin : 0) - 1;
      xmax = xmin + 2;
    }
    let yr: [number, number];
    if (chart.yRange) yr = chart.yRange;
    else {
      if (!Number.isFinite(ymin)) {
        ymin = -1;
        ymax = 1;
      }
      if (ymin === ymax) {
        const d = Math.abs(ymin) * 0.2 || 1;
        ymin -= d;
        ymax += d;
      }
      const pad = (ymax - ymin) * 0.08;
      yr = [ymin - pad, ymax + pad];
    }
    const xr: [number, number] = chart.xRange && chart.mode !== "param" ? chart.xRange : [xmin, xmax];
    return { xr, yr, pts };
  }, [runtime, chart]);

  useEffect(() => {
    const c = cv.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = size.w * dpr;
    c.height = size.h * dpr;
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, size.w, size.h);
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, size.w, size.h);
    if (!runtime || !chart || !prep) {
      // estado en blanco: marco y ejes vacíos
      g.strokeStyle = "#cbd5e1";
      g.lineWidth = 1;
      g.strokeRect(M.l, 20, size.w - M.l - M.r, size.h - 20 - M.b);
      g.fillStyle = "#94a3b8";
      g.font = "13px Inter, system-ui, sans-serif";
      g.textAlign = "center";
      g.fillText(emptyText ?? "Gráfica 2D sin datos", size.w / 2, size.h / 2);
      return;
    }
    const W = size.w - M.l - M.r;
    const H = size.h - M.t - M.b;
    const [x0, x1] = prep.xr;
    const [y0, y1] = prep.yr;
    const sx = (x: number) => M.l + ((x - x0) / (x1 - x0)) * W;
    const sy = (y: number) => M.t + H - ((y - y0) / (y1 - y0)) * H;
    const tMax = runtime.spec.tMax;

    // título y leyenda
    g.textAlign = "left";
    g.fillStyle = "#0f172a";
    g.font = "600 13px Inter, system-ui, sans-serif";
    g.fillText(chart.title, M.l, 18);
    g.font = "12px Inter, system-ui, sans-serif";
    let lx = M.l;
    let ly = 38;
    chart.series.forEach((s) => {
      const w = g.measureText(s.label).width + 34;
      if (lx + w > size.w - 8) {
        lx = M.l;
        ly += 14;
      }
      g.strokeStyle = s.color;
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(lx, ly - 4);
      g.lineTo(lx + 20, ly - 4);
      g.stroke();
      g.fillStyle = "#334155";
      g.fillText(s.label, lx + 25, ly);
      lx += w + 6;
    });

    // rejilla y ejes
    const xt = niceTicks(x0, x1, Math.max(3, Math.floor(W / 80)));
    const yt = niceTicks(y0, y1, Math.max(3, Math.floor(H / 45)));
    g.font = "11px Inter, system-ui, sans-serif";
    g.lineWidth = 1;
    g.strokeStyle = "#e2e8f0";
    g.fillStyle = "#64748b";
    g.textAlign = "center";
    xt.ticks.forEach((v) => {
      g.beginPath();
      g.moveTo(sx(v), M.t);
      g.lineTo(sx(v), M.t + H);
      g.stroke();
      g.fillText(tickText(v, xt.step), sx(v), M.t + H + 15);
    });
    g.textAlign = "right";
    yt.ticks.forEach((v) => {
      g.beginPath();
      g.moveTo(M.l, sy(v));
      g.lineTo(M.l + W, sy(v));
      g.stroke();
      g.fillText(tickText(v, yt.step), M.l - 6, sy(v) + 4);
    });
    g.strokeStyle = "#475569";
    g.lineWidth = 1.3;
    if (y0 < 0 && y1 > 0) {
      g.beginPath();
      g.moveTo(M.l, sy(0));
      g.lineTo(M.l + W, sy(0));
      g.stroke();
    }
    if (x0 < 0 && x1 > 0) {
      g.beginPath();
      g.moveTo(sx(0), M.t);
      g.lineTo(sx(0), M.t + H);
      g.stroke();
    }
    g.strokeRect(M.l, M.t, W, H);
    g.fillStyle = "#334155";
    g.font = "12px Inter, system-ui, sans-serif";
    g.textAlign = "center";
    g.fillText(chart.xLabel, M.l + W / 2, size.h - 8);
    g.save();
    g.translate(14, M.t + H / 2);
    g.rotate(-Math.PI / 2);
    g.fillText(chart.yLabel, 0, 0);
    g.restore();

    // curvas
    g.save();
    g.beginPath();
    g.rect(M.l, M.t, W, H);
    g.clip();
    const V: Vars = { t, x: 0, y: 0, z: 0, u: 0 };
    const fns = chart.series.map((s) => runtime.compile(s.expr));
    chart.series.forEach((s, k) => {
      g.strokeStyle = s.color;
      g.lineWidth = 2.2;
      g.beginPath();
      if (chart.mode === "space") {
        for (let i = 0; i <= 240; i++) {
          const x = x0 + ((x1 - x0) * i) / 240;
          V.x = x;
          V.y = x;
          V.z = x;
          const y = fns[k](V);
          if (i === 0) g.moveTo(sx(x), sy(y));
          else g.lineTo(sx(x), sy(y));
        }
      } else {
        prep.pts[k].forEach(([x, y], i) => (i === 0 ? g.moveTo(sx(x), sy(y)) : g.lineTo(sx(x), sy(y))));
      }
      g.stroke();
    });
    // cursor temporal + marcadores
    if (chart.mode === "time") {
      g.setLineDash([5, 4]);
      g.strokeStyle = "#94a3b8";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(sx(t), M.t);
      g.lineTo(sx(t), M.t + H);
      g.stroke();
      g.setLineDash([]);
    }
    if (chart.mode !== "space") {
      const fxm = chart.mode === "param" && chart.xExpr ? runtime.compile(chart.xExpr) : null;
      V.t = t;
      const xm = fxm ? fxm(V) : t;
      chart.series.forEach((s, k) => {
        const ym = fns[k](V);
        g.fillStyle = s.color;
        g.strokeStyle = "#ffffff";
        g.lineWidth = 2;
        g.beginPath();
        g.arc(sx(xm), sy(ym), 5, 0, 2 * Math.PI);
        g.fill();
        g.stroke();
      });
    }
    g.restore();
    if (chart.mode === "space") {
      g.fillStyle = "#64748b";
      g.textAlign = "right";
      g.font = "11px Inter, system-ui, sans-serif";
      g.fillText(`t = ${valText(t)} s`, size.w - M.r, 18);
    }

    // lectura con el ratón
    const hx = hover.current;
    if (hx !== null && hx >= M.l && hx <= M.l + W) {
      const xv = x0 + ((hx - M.l) / W) * (x1 - x0);
      g.strokeStyle = "#0f172a55";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(hx, M.t);
      g.lineTo(hx, M.t + H);
      g.stroke();
      const lines: string[] = [];
      if (chart.mode === "space") {
        V.x = xv;
        V.y = xv;
        V.z = xv;
        lines.push(`x = ${valText(xv)}`);
        chart.series.forEach((s, k) => lines.push(`${s.label}: ${valText(fns[k](V))}`));
      } else if (chart.mode === "time") {
        const tt = Math.min(Math.max(xv, 0), tMax);
        V.t = tt;
        lines.push(`t = ${valText(tt)}`);
        chart.series.forEach((s, k) => lines.push(`${s.label}: ${valText(fns[k](V))}`));
      } else {
        let best = 0,
          bd = Infinity;
        prep.pts[0].forEach(([x], i) => {
          const d = Math.abs(x - xv);
          if (d < bd) {
            bd = d;
            best = i;
          }
        });
        lines.push(`${chart.xLabel.split(" ")[0]} = ${valText(prep.pts[0][best][0])}`);
        chart.series.forEach((s, k) => lines.push(`${s.label}: ${valText(prep.pts[k][best][1])}`));
      }
      g.font = "11px Inter, system-ui, sans-serif";
      const tw = Math.max(...lines.map((l) => g.measureText(l).width)) + 14;
      const bx = hx + 12 + tw > M.l + W ? hx - 12 - tw : hx + 12;
      g.fillStyle = "rgba(15,23,42,0.92)";
      g.fillRect(bx, M.t + 6, tw, lines.length * 15 + 8);
      g.fillStyle = "#f1f5f9";
      g.textAlign = "left";
      lines.forEach((l, i) => g.fillText(l, bx + 7, M.t + 21 + i * 15));
    }
  });

  return (
    <div ref={wrap} className={`relative overflow-hidden rounded-lg border border-slate-300 bg-white ${className}`}>
      <canvas
        ref={cv}
        style={{ width: "100%", height: "100%", display: "block" }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          hover.current = e.clientX - r.left;
          bump((n) => n + 1);
        }}
        onMouseLeave={() => {
          hover.current = null;
          bump((n) => n + 1);
        }}
      />
    </div>
  );
}
