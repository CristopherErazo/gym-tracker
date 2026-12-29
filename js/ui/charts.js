// Small SVG charts in one colour. Touching a point or a bar shows its value in the line above the plot.
// Every chart has the same numbers as a list on its screen, so nothing is only in the picture.
import { ticksFor } from '../logic/insights.js';
import { fmtNum } from '../logic/units.js';
import { esc, fmtDate } from './common.js';

const W = 340;
const r1 = (n) => Math.round(n * 10) / 10;
const readout = (value, text) => `<div class="ch-read" aria-live="polite"><b>${esc(value)}</b> <span>${esc(text)}</span></div>`;
const day = (ms) => fmtDate(ms, { day: 'numeric', month: 'short' });

// points: [{ at (ms), y, value: '50 kg', text: '22 Dec · 40 × 10' }], oldest first.
// line: other y values to connect (an average); the points are then shown as small grey dots, with a legend.
export function lineChart(points, { label, line = null, legend = null, height = 170 } = {}) {
  const ticks = ticksFor(Math.min(...points.map((p) => p.y), ...(line || [])), Math.max(...points.map((p) => p.y), ...(line || [])));
  const [lo, hi] = [ticks[0], ticks[ticks.length - 1]];
  const left = 14 + 8 * Math.max(...ticks.map((t) => fmtNum(t).length));
  const [t0, t1] = [points[0].at, points[points.length - 1].at];
  const x = (at) => r1(t1 > t0 ? left + 6 + ((at - t0) / (t1 - t0)) * (W - left - 18) : (left + W) / 2);
  const y = (v) => r1(12 + ((hi - v) / (hi - lo)) * (height - 42));
  const path = (line || points.map((p) => p.y)).map((v, i) => `${i ? 'L' : 'M'}${x(points[i].at)} ${y(v)}`).join('');
  const last = points.length - 1;
  const mid = (i) => (x(points[i].at) + x(points[i + 1].at)) / 2;
  return `<figure class="chart">${readout(points[last].value, points[last].text)}
    <svg viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(`${label}: ${points.length} values, from ${points[0].value} on ${day(t0)} to ${points[last].value} on ${day(t1)}`)}">
      ${ticks.map((t) => `<path class="grid" d="M${left} ${y(t)}H${W - 4}"/><text x="${left - 6}" y="${y(t)}" dy=".35em" text-anchor="end">${fmtNum(t)}</text>`).join('')}
      <text x="${left}" y="${height - 6}">${day(t0)}</text>${day(t1) === day(t0) ? '' : `<text x="${W - 4}" y="${height - 6}" text-anchor="end">${day(t1)}</text>`}
      <path class="line" d="${path}"/>
      ${points.map((p, i) => (line || points.length <= 20 || i === last ? `<circle class="dot${line ? ' raw' : ''}" cx="${x(p.at)}" cy="${y(p.y)}" r="${line ? 3 : 4.5}"/>` : '')).join('')}
      <path class="cross" d="M${x(t1)} 8V${height - 28}"/><circle class="sel" cx="${x(t1)}" cy="${y(points[last].y)}" r="6"/>
      ${points.map((p, i) => { const a = i ? mid(i - 1) : 0; const b = i < last ? mid(i) : W; return `<rect class="hit" x="${r1(a)}" y="0" width="${r1(Math.max(0, b - a))}" height="${height}" data-cx="${x(p.at)}" data-cy="${y(p.y)}" data-value="${esc(p.value)}" data-text="${esc(p.text)}"/>`; }).join('')}
    </svg>${legend ? `<div class="ch-legend"><span><i class="raw"></i>${esc(legend[0])}</span><span><i class="avg"></i>${esc(legend[1])}</span></div>` : ''}</figure>`;
}

// bars: [{ y, name: '22 Dec', value: '12 sets', text: 'week of 22 Dec' }]; the number stands on every bar, so there is no scale.
export function barChart(bars, { label, height = 150 } = {}) {
  const max = Math.max(1, ...bars.map((b) => b.y));
  const slot = Math.min(64, (W - 8) / bars.length);
  const start = (W - slot * bars.length) / 2;
  const w = Math.min(24, slot - 6);
  const base = height - 24;
  const last = bars.length - 1;
  return `<figure class="chart">${readout(bars[last].value, bars[last].text)}
    <svg viewBox="0 0 ${W} ${height}" role="img" aria-label="${esc(`${label}: ${bars.map((b) => `${b.name} ${fmtNum(b.y)}`).join(', ')}`)}">
      ${bars.map((b, i) => {
        const cx = r1(start + slot * (i + 0.5));
        const h = (b.y / max) * (base - 24);
        const top = r1(base - h);
        const r = Math.min(4, h);
        return `<g>${h ? `<path class="bar-mark${i === last ? ' on' : ''}" d="M${r1(cx - w / 2)} ${base}V${r1(top + r)}q0 ${-r} ${r} ${-r}h${r1(w - 2 * r)}q${r} 0 ${r} ${r}V${base}Z"/>` : ''}
          <text class="num" x="${cx}" y="${top - 6}" text-anchor="middle">${fmtNum(b.y)}</text><text x="${cx}" y="${height - 6}" text-anchor="middle">${esc(b.name)}</text>
          <rect class="hit" x="${r1(cx - slot / 2)}" y="0" width="${r1(slot)}" height="${height}" data-value="${esc(b.value)}" data-text="${esc(b.text)}"/></g>`;
      }).join('')}
      <path class="grid" d="M4 ${base}H${W - 4}"/></svg></figure>`;
}

// Trend in a list row, without numbers (they stand next to it).
export function sparkline(points) {
  if (points.length < 2) return '';
  const ys = points.slice(-12).map((p) => p.y);
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  const at = (v, i) => [r1(4 + (i / (ys.length - 1)) * 52), r1(hi > lo ? 20 - ((v - lo) / (hi - lo)) * 16 : 12)];
  const end = at(ys[ys.length - 1], ys.length - 1);
  return `<svg class="spark" viewBox="0 0 60 24" aria-hidden="true"><path d="${ys.map((v, i) => `${i ? 'L' : 'M'}${at(v, i).join(' ')}`).join('')}"/><circle cx="${end[0]}" cy="${end[1]}" r="3"/></svg>`;
}

// One listener for all charts: finger or mouse over a point or bar.
document.addEventListener('pointerover', (e) => {
  const hit = e.target.closest?.('.chart .hit');
  if (!hit) return;
  const chart = hit.closest('.chart');
  const { cx, cy, value, text } = hit.dataset;
  chart.querySelector('.ch-read b').textContent = value;
  chart.querySelector('.ch-read span').textContent = text;
  if (cx) {
    chart.querySelector('.cross').setAttribute('d', chart.querySelector('.cross').getAttribute('d').replace(/^M[\d.]+/, `M${cx}`));
    const sel = chart.querySelector('.sel');
    sel.setAttribute('cx', cx);
    sel.setAttribute('cy', cy);
  } else {
    chart.querySelectorAll('.bar-mark').forEach((b) => b.classList.toggle('on', b.parentNode === hit.parentNode));
  }
});
