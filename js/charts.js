// Hafif SVG grafikler (kütüphane yok).
import { esc } from './ui.js';

export function ring({ value, max, size = 180, stroke = 16, color = 'var(--coral)', track = 'var(--track)', over = 'var(--bad)' }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? value / max : 0;
  const shown = Math.min(pct, 1);
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${pct > 1 ? over : color}" stroke-width="${stroke}"
      stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - shown)}"
      transform="rotate(-90 ${size / 2} ${size / 2})" class="ring-bar"/>
  </svg>`;
}

const niceMax = (v) => {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
};

// series: [{ values:[...], color, name }]; target: sayı (kesikli çizgi)
export function barChart({ labels, series, target = null, height = 170, unit = '', highlight = -1, showValues = false }) {
  const W = 340, H = height, top = 14, bottom = 22, left = 6, right = 6;
  const n = labels.length;
  const all = series.flatMap((s) => s.values.map((v) => v || 0));
  const max = niceMax(Math.max(target || 0, ...all) * 1.08);
  const plotH = H - top - bottom;
  const slot = (W - left - right) / n;
  const groupW = Math.min(slot * 0.72, 34);
  const barW = groupW / series.length;
  const y = (v) => top + plotH - (v / max) * plotH;
  let bars = '';
  labels.forEach((lab, i) => {
    const gx = left + slot * i + (slot - groupW) / 2;
    series.forEach((s, si) => {
      const v = s.values[i] || 0;
      if (v <= 0) return;
      const h = Math.max(2, (v / max) * plotH);
      const x = gx + si * barW + (series.length > 1 ? 1 : 0);
      const w = Math.max(2, barW - (series.length > 1 ? 2 : 0));
      const rr = Math.min(6, w / 2);
      bars += `<rect x="${x.toFixed(1)}" y="${(top + plotH - h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${rr}" fill="${s.color}" opacity="${highlight >= 0 && i !== highlight ? 0.55 : 1}"><title>${esc(lab)}: ${Math.round(v)} ${unit}</title></rect>`;
      if (showValues && n <= 8) bars += `<text x="${(x + w / 2).toFixed(1)}" y="${(top + plotH - h - 4).toFixed(1)}" class="ch-val">${Math.round(v)}</text>`;
    });
    if (n <= 10 || i % Math.ceil(n / 8) === 0 || i === n - 1) {
      bars += `<text x="${(left + slot * i + slot / 2).toFixed(1)}" y="${H - 6}" class="ch-lab${i === highlight ? ' ch-strong' : ''}">${esc(lab)}</text>`;
    }
  });
  let tline = '';
  if (target) {
    const ty = y(target).toFixed(1);
    tline = `<line x1="${left}" x2="${W - right}" y1="${ty}" y2="${ty}" class="ch-target"/>
      <text x="${W - right}" y="${Number(ty) - 4}" class="ch-tlab">hedef ${Math.round(target)}</text>`;
  }
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">
    <line x1="${left}" x2="${W - right}" y1="${top + plotH}" y2="${top + plotH}" class="ch-axis"/>
    ${bars}${tline}</svg>`;
}

// values: null olabilir (o gün kayıt yok); çizgi kayıtlı noktaları birleştirir.
export function lineChart({ labels, values, color = 'var(--lilac)', target = null, height = 170, unit = '' }) {
  const W = 340, H = height, top = 16, bottom = 22, left = 30, right = 10;
  const pts = values.map((v, i) => ({ v, i })).filter((p) => p.v != null);
  if (!pts.length) return `<div class="empty-chart">Henüz kayıt yok</div>`;
  const vals = pts.map((p) => p.v).concat(target != null ? [target] : []);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (max - min < 2) { min -= 1; max += 1; }
  const pad = (max - min) * 0.15;
  min -= pad; max += pad;
  const n = labels.length;
  const x = (i) => left + (n === 1 ? (W - left - right) / 2 : (i / (n - 1)) * (W - left - right));
  const y = (v) => top + (1 - (v - min) / (max - min)) * (H - top - bottom);
  const path = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = `${path} L${x(pts[pts.length - 1].i).toFixed(1)},${H - bottom} L${x(pts[0].i).toFixed(1)},${H - bottom} Z`;
  const gid = 'g' + Math.random().toString(36).slice(2, 7);
  let labs = '';
  labels.forEach((lab, i) => {
    if (n <= 8 || i % Math.ceil(n / 6) === 0 || i === n - 1) labs += `<text x="${x(i).toFixed(1)}" y="${H - 6}" class="ch-lab">${esc(lab)}</text>`;
  });
  const ticks = [max - pad, min + pad].map((v) => `<text x="${left - 4}" y="${y(v).toFixed(1)}" class="ch-ytick">${v.toFixed(1)}</text>`).join('');
  const dots = pts.map((p) => `<circle cx="${x(p.i).toFixed(1)}" cy="${y(p.v).toFixed(1)}" r="3.5" fill="#fff" stroke="${color}" stroke-width="2.5"><title>${esc(labels[p.i])}: ${p.v} ${unit}</title></circle>`).join('');
  const t = target != null ? `<line x1="${left}" x2="${W - right}" y1="${y(target).toFixed(1)}" y2="${y(target).toFixed(1)}" class="ch-target"/><text x="${W - right}" y="${(y(target) - 4).toFixed(1)}" class="ch-tlab">hedef ${target}</text>` : '';
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img">
    <defs><linearGradient id="${gid}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${ticks}${t}<path d="${area}" fill="url(#${gid})"/><path d="${path}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${dots}${labs}</svg>`;
}

// Su bardağı (dalgalı dolum animasyonu)
export function waterGlass(pct) {
  const p = Math.max(0, Math.min(1, pct));
  const fillTop = 30 + (1 - p) * 230;
  return `<svg class="glass" viewBox="0 0 220 280" aria-hidden="true">
    <defs>
      <clipPath id="glassClip"><path d="M30 20 L190 20 L172 262 Q170 272 160 272 L60 272 Q50 272 48 262 Z"/></clipPath>
      <linearGradient id="waterGrad" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#7cc4ff"/><stop offset="1" stop-color="#3d8bfd"/></linearGradient>
    </defs>
    <g clip-path="url(#glassClip)">
      <rect x="0" y="0" width="220" height="280" fill="#eef6ff"/>
      <g class="water" style="transform: translateY(${fillTop}px)">
        <path class="wave wave-back" d="M0 10 Q 27.5 0 55 10 T 110 10 T 165 10 T 220 10 T 275 10 T 330 10 T 385 10 T 440 10 V 300 H 0 Z" fill="#a9d6ff"/>
        <path class="wave wave-front" d="M0 12 Q 27.5 2 55 12 T 110 12 T 165 12 T 220 12 T 275 12 T 330 12 T 385 12 T 440 12 V 300 H 0 Z" fill="url(#waterGrad)"/>
        <circle class="bubble b1" cx="80" cy="200" r="4" fill="#ffffff88"/>
        <circle class="bubble b2" cx="130" cy="230" r="3" fill="#ffffff88"/>
        <circle class="bubble b3" cx="150" cy="190" r="5" fill="#ffffff66"/>
      </g>
    </g>
    <path d="M30 20 L190 20 L172 262 Q170 272 160 272 L60 272 Q50 272 48 262 Z" fill="none" stroke="#bcd8f5" stroke-width="5" stroke-linejoin="round"/>
    <path d="M52 40 L64 240" stroke="#ffffffaa" stroke-width="8" stroke-linecap="round"/>
  </svg>`;
}
