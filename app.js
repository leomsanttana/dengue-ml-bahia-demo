/* Dengue ML · Bahia — demonstração offline da validação histórica t+4.
   Consome window.DENGUE_DATA (data.js). Sem dependências e sem requisições. */
(function () {
  'use strict';

  var DAY_MS = 86400000;
  var HORIZON_DAYS = 28;
  var HALF_WEEK_MS = 3.5 * DAY_MS;
  var PAGE_STEP = 4;
  var EXPECTED_CITIES = 15;
  var EXPECTED_WEEKS = 244;
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  var DEFAULT_CITY_KEY = 'vitoria da conquista';
  var DEFAULT_CITY_CODE_PREFIX = '293330';
  var DEFAULT_YEAR = 2024;

  var nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var nfAxis = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

  var state = {
    data: null,
    cityIdx: 0,
    year: 'all',
    rows: [],
    sel: 0,
    scale: null,
    dragging: false
  };
  var els = {};
  var announceTimer = 0;
  var drawFrame = 0;

  /* ---------- utilitários ---------- */

  function byId(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  function toNum(v) {
    return isNum(v) ? v : NaN;
  }

  // Interpreta "YYYY-MM-DD" como meia-noite UTC (nunca no fuso local).
  function parseIsoUtc(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s == null ? '' : s).trim());
    if (!m) return NaN;
    var y = +m[1], mo = +m[2] - 1, d = +m[3];
    var t = Date.UTC(y, mo, d);
    var chk = new Date(t);
    if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo || chk.getUTCDate() !== d) return NaN;
    return t;
  }

  function fmtDate(t) {
    if (!isFinite(t)) return '—';
    var d = new Date(t);
    return pad2(d.getUTCDate()) + '/' + pad2(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear();
  }

  function utcYear(t) { return new Date(t).getUTCFullYear(); }
  function fmtNum(v) { return isNum(v) ? nf2.format(v) : '—'; }
  function normKey(s) {
    var str = String(s == null ? '' : s);
    if (str.normalize) str = str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return str.toLowerCase().replace(/\s+/g, ' ').trim();
  }

  function addOption(select, value, label) {
    var option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  }

  function svgEl(name, attrs, parent) {
    var n = document.createElementNS(SVG_NS, name);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    }
    if (parent) parent.appendChild(n);
    return n;
  }

  function svgText(parent, x, y, str, cls, anchor) {
    var t = svgEl('text', { x: x, y: y, 'class': cls, 'text-anchor': anchor || 'start' }, parent);
    t.textContent = str;
    return t;
  }

  /* ---------- dados ---------- */

  function normalizeData(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.cities) || raw.cities.length === 0) {
      throw new Error('window.DENGUE_DATA ausente ou sem municípios. Verifique se data.js está na mesma pasta e é carregado antes de app.js.');
    }

    if (raw.cities.length !== EXPECTED_CITIES) {
      throw new Error('O arquivo da demonstração deve conter dados dos 15 municípios.');
    }

    var codes = new Set();
    var cities = raw.cities.map(function (c) {
      var code = c && String(c.code);
      if (!c || typeof c.name !== 'string' || !c.name.trim() || !/^\d{7}$/.test(code) || codes.has(code)) {
        throw new Error('Município ausente, inválido ou duplicado em data.js.');
      }
      codes.add(code);

      var rows = [];
      (Array.isArray(c.rows) ? c.rows : []).forEach(function (r) {
        if (!Array.isArray(r)) return;
        var origin = parseIsoUtc(r[0]);
        if (!isFinite(origin)) return;
        var target = origin + HORIZON_DAYS * DAY_MS; // soma exata em UTC
        rows.push({
          origin: origin,
          target: target,
          year: utcYear(target),
          obs: toNum(r[1]),
          pers: toNum(r[2]),
          pred: toNum(r[3])
        });
      });
      rows.sort(function (a, b) { return a.origin - b.origin; });
      var invalidRows = rows.some(function (r, i) {
        return ![r.obs, r.pers, r.pred].every(function (v) { return isNum(v) && v >= 0; }) ||
          new Date(r.origin).getUTCDay() !== 0 || (i > 0 && r.origin - rows[i - 1].origin !== 7 * DAY_MS);
      });
      if (!Array.isArray(c.rows) || c.rows.length !== EXPECTED_WEEKS || rows.length !== EXPECTED_WEEKS || invalidRows) {
        throw new Error('A série de ' + c.name + ' deve conter 244 semanas consecutivas com as três incidências.');
      }
      var years = [];
      rows.forEach(function (r) { if (years.indexOf(r.year) < 0) years.push(r.year); });
      years.sort(function (a, b) { return a - b; });

      return {
        name: String(c.name || 'Município sem nome'),
        code: c.code === null || c.code === undefined ? '' : String(c.code),
        key: normKey(c.name),
        rows: rows,
        years: years
      };
    });

    cities.sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); });

    return cities;
  }

  function currentCity() { return state.data[state.cityIdx]; }

  function currentTarget() {
    var r = state.rows[state.sel];
    return r ? r.target : NaN;
  }

  function computeRows() {
    var c = currentCity();
    state.rows = state.year === 'all'
      ? c.rows
      : c.rows.filter(function (r) { return r.year === state.year; });
  }

  function nearestIndex(rows, t) {
    if (!rows.length || !isFinite(t)) return 0;
    var best = 0, bestD = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var d = Math.abs(rows[i].target - t);
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  function peakIndex(rows) {
    var best = -1, bestV = -Infinity;
    for (var i = 0; i < rows.length; i++) {
      if (isNum(rows[i].obs) && rows[i].obs > bestV) { bestV = rows[i].obs; best = i; }
    }
    return best < 0 ? Math.max(0, rows.length - 1) : best;
  }

  function scopeLabel() {
    return state.year === 'all' ? 'todos os anos' : String(state.year);
  }

  /* ---------- inicialização ---------- */

  function cacheEls() {
    [
      ['city', 'city-select'], ['year', 'year-select'], ['range', 'week-range'],
      ['prev', 'week-prev'], ['next', 'week-next'], ['weekOut', 'week-output'],
      ['chart', 'chart'], ['chartTitle', 'chart-title'], ['live', 'live'],
      ['dOrigin', 'd-origin'], ['dTarget', 'd-target'],
      ['dObs', 'd-obs'], ['dPred', 'd-pred'], ['dPers', 'd-pers'],
      ['error', 'data-error'], ['errorMsg', 'data-error-msg']
    ].forEach(function (p) { els[p[0]] = byId(p[1]); });
  }

  function showError(msg) {
    if (els.errorMsg) els.errorMsg.textContent = msg;
    if (els.error) els.error.hidden = false;
    document.body.classList.add('no-data');
  }

  function findDefaultCity() {
    var cs = state.data;
    for (var i = 0; i < cs.length; i++) {
      if (cs[i].key === DEFAULT_CITY_KEY || cs[i].code.indexOf(DEFAULT_CITY_CODE_PREFIX) === 0) return i;
    }
    return 0;
  }

  function buildCitySelect() {
    state.data.forEach(function (c, i) {
      addOption(els.city, String(i), c.name);
    });
  }

  function buildYearSelect() {
    var c = currentCity();
    var sel = els.year;
    sel.textContent = '';
    addOption(sel, 'all', 'Todos os anos');
    c.years.forEach(function (year) {
      addOption(sel, String(year), String(year));
    });
    sel.value = String(state.year);
  }

  /* ---------- ações (mantêm filtro, gráfico e valores coerentes) ---------- */

  function setCity(idx) {
    if (!state.data[idx] || idx === state.cityIdx) { syncFilters(); return; }
    var t = currentTarget();
    state.cityIdx = idx;
    var c = currentCity();
    if (state.year !== 'all' && c.years.indexOf(state.year) < 0) state.year = 'all';
    buildYearSelect();
    computeRows();
    state.sel = nearestIndex(state.rows, t);
    renderAll();
  }

  function setYear(y) {
    var c = currentCity();
    if (y !== 'all' && c.years.indexOf(y) < 0) y = 'all';
    if (y === state.year) { syncFilters(); return; }
    var t = currentTarget();
    state.year = y;
    computeRows();
    state.sel = nearestIndex(state.rows, t);
    renderAll();
  }

  function selectIndex(i) {
    var n = state.rows.length;
    if (!n) return;
    i = Math.max(0, Math.min(n - 1, Math.round(i)));
    if (i === state.sel) { syncWeekControls(); return; }
    state.sel = i;
    renderSelection();
  }

  /* ---------- renderização ---------- */

  function syncFilters() {
    els.city.value = String(state.cityIdx);
    els.year.value = String(state.year);
  }

  function renderAll() {
    syncFilters();
    els.chartTitle.textContent = currentCity().name + ' · ' + scopeLabel();
    renderSelection();
  }

  function renderSelection() {
    syncWeekControls();
    drawChart();
    renderDetail();
    announce();
  }

  function syncWeekControls() {
    var n = state.rows.length;
    var r = state.rows[state.sel];
    els.range.max = String(Math.max(0, n - 1));
    els.range.value = String(state.sel);
    els.range.disabled = n <= 1;
    if (r) {
      els.weekOut.textContent = fmtDate(r.target) + ' · ' + (state.sel + 1) + ' de ' + n;
      els.range.setAttribute('aria-valuetext', 'Semana-alvo ' + fmtDate(r.target) + ', origem ' + fmtDate(r.origin) + ', ' + (state.sel + 1) + ' de ' + n);
    } else {
      els.weekOut.textContent = 'Sem semanas neste recorte';
      els.range.removeAttribute('aria-valuetext');
    }
    // aria-disabled em vez de disabled: o foco do teclado não se perde no fim da série.
    els.prev.setAttribute('aria-disabled', String(state.sel <= 0));
    els.next.setAttribute('aria-disabled', String(state.sel >= n - 1));
  }

  function renderDetail() {
    var r = state.rows[state.sel];
    els.dOrigin.textContent = r ? fmtDate(r.origin) : '—';
    els.dTarget.textContent = r ? fmtDate(r.target) : '—';
    els.dObs.textContent = r ? fmtNum(r.obs) : '—';
    els.dPred.textContent = r ? fmtNum(r.pred) : '—';
    els.dPers.textContent = r ? fmtNum(r.pers) : '—';
  }

  function announce() {
    var a = document.activeElement;
    if (a !== els.chart && a !== els.prev && a !== els.next) return; // o range já anuncia aria-valuetext
    clearTimeout(announceTimer);
    announceTimer = setTimeout(function () {
      var r = state.rows[state.sel];
      if (!r) return;
      els.live.textContent = currentCity().name + ', alvo ' + fmtDate(r.target) + ', origem ' + fmtDate(r.origin) +
        ': observado ' + fmtNum(r.obs) + '; XGBoost ' + fmtNum(r.pred) + '; persistência ' + fmtNum(r.pers) +
        ' casos por 100 mil habitantes.';
    }, 300);
  }

  /* ---------- gráfico ---------- */

  function niceStep(span, count) {
    var raw = span / Math.max(1, count);
    var p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var f = raw / p;
    var nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return nice * p;
  }

  function niceTicks(min, max, count) {
    if (!(max > min)) max = min + 1; // série toda zerada: eixo 0–1
    var step = niceStep(max - min, count);
    var lo = Math.floor(min / step) * step;
    var hi = Math.ceil(max / step) * step;
    var out = [];
    for (var k = Math.round(lo / step); k <= Math.round(hi / step); k++) out.push(k * step);
    return out;
  }

  function linePath(rows, key, X, Y) {
    var d = '', pen = false;
    for (var i = 0; i < rows.length; i++) {
      var v = rows[i][key];
      if (!isNum(v)) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + X(rows[i].target).toFixed(1) + ',' + Y(v).toFixed(1);
      pen = true;
    }
    return d;
  }

  function triangle(parent, cx, cy, r, cls) {
    var pts = [
      cx + ',' + (cy - r),
      (cx + r * 0.95) + ',' + (cy + r * 0.75),
      (cx - r * 0.95) + ',' + (cy + r * 0.75)
    ].join(' ');
    return svgEl('polygon', { points: pts, 'class': cls }, parent);
  }

  function xTicks(x0, x1, iw, narrow) {
    var ticks = [];
    var y0 = utcYear(x0), y1 = utcYear(x1);
    var spanDays = (x1 - x0) / DAY_MS;
    var y, mo, t;
    if (spanDays > 500) {
      for (y = y0; y <= y1; y++) {
        t = Date.UTC(y, 0, 1);
        if (t >= x0 && t <= x1) ticks.push({ t: t, label: String(y), major: true });
        t = Date.UTC(y, 6, 1);
        if (t >= x0 && t <= x1) ticks.push({ t: t, label: narrow ? '' : 'jul', major: false });
      }
    } else {
      var step = iw < 420 ? 3 : iw < 720 ? 2 : 1;
      for (y = y0; y <= y1; y++) {
        for (mo = 0; mo < 12; mo++) {
          t = Date.UTC(y, mo, 1);
          if (t < x0 || t > x1) continue;
          var show = mo % step === 0;
          ticks.push({ t: t, label: show ? MONTHS[mo] + (mo === 0 ? ' ' + y : '') : '', major: mo === 0 });
        }
      }
    }
    return ticks;
  }

  function drawChart() {
    var host = els.chart;
    var rows = state.rows;
    var city = currentCity();
    var W = Math.max(260, Math.floor(host.clientWidth));
    var H = Math.max(240, Math.floor(host.clientHeight));
    var narrow = W < 560;
    var m = { top: 42, right: narrow ? 12 : 24, bottom: 34, left: narrow ? 46 : 64 };
    var iw = Math.max(10, W - m.left - m.right);
    var ih = Math.max(10, H - m.top - m.bottom);

    var svg = svgEl('svg', {
      width: W, height: H, viewBox: '0 0 ' + W + ' ' + H,
      role: 'img', 'aria-labelledby': 'chart-svg-title chart-svg-desc', focusable: 'false'
    });
    var titleEl = svgEl('title', { id: 'chart-svg-title' }, svg);
    var descEl = svgEl('desc', { id: 'chart-svg-desc' }, svg);
    titleEl.textContent = 'Incidência de dengue na semana-alvo: ' + city.name + ', ' + scopeLabel();

    if (!rows.length) {
      descEl.textContent = 'Sem semanas neste recorte.';
      svgText(svg, W / 2, H / 2, 'Sem semanas neste recorte', 'empty-label', 'middle');
      state.scale = null;
      host.textContent = '';
      host.appendChild(svg);
      return;
    }

    var first = rows[0], last = rows[rows.length - 1];
    // O eixo começa antes da ORIGEM da primeira semana do recorte:
    // a faixa de 28 dias (origem → alvo) nunca é cortada, nem na primeira semana.
    var x0 = first.origin - HALF_WEEK_MS;
    var x1 = last.target + HALF_WEEK_MS;

    var vmin = 0, vmax = 0;
    rows.forEach(function (r) {
      [r.obs, r.pred, r.pers].forEach(function (v) {
        if (isNum(v)) { if (v > vmax) vmax = v; if (v < vmin) vmin = v; }
      });
    });
    var yt = niceTicks(vmin, vmax * 1.04, narrow ? 4 : 6);
    var yLo = yt[0], yHi = yt[yt.length - 1];

    function X(t) { return m.left + (t - x0) / (x1 - x0) * iw; }
    function Y(v) { return m.top + ih - (v - yLo) / (yHi - yLo) * ih; }
    state.scale = { x0: x0, x1: x1, left: m.left, iw: iw };

    // grade e eixos
    var gGrid = svgEl('g', { 'class': 'grid-layer' }, svg);
    xTicks(x0, x1, iw, narrow).forEach(function (tk) {
      var x = X(tk.t);
      svgEl('line', { x1: x, x2: x, y1: m.top, y2: m.top + ih, 'class': tk.major ? 'vgrid vgrid-major' : 'vgrid' }, gGrid);
      if (tk.label) {
        var anchor = x < m.left + 24 ? 'start' : x > m.left + iw - 24 ? 'end' : 'middle';
        svgText(gGrid, x, m.top + ih + 22, tk.label, 'tick-label', anchor);
      }
    });
    yt.forEach(function (v) {
      var y = Y(v);
      svgEl('line', { x1: m.left, x2: m.left + iw, y1: y, y2: y, 'class': Math.abs(v) < 1e-9 ? 'grid grid-zero' : 'grid' }, gGrid);
      svgText(gGrid, m.left - 8, y + 4, nfAxis.format(Math.abs(v) < 1e-9 ? 0 : v), 'tick-label', 'end');
    });

    // faixa da semana selecionada (origem → alvo)
    var s = rows[state.sel] || last;
    var bx0 = X(s.origin), bx1 = X(s.target);
    var gBand = svgEl('g', { 'class': 'band-layer' }, svg);
    svgEl('rect', { x: bx0, y: m.top, width: Math.max(1, bx1 - bx0), height: ih, 'class': 'band' }, gBand);
    svgEl('line', { x1: bx0, x2: bx0, y1: m.top, y2: m.top + ih, 'class': 'band-edge' }, gBand);
    if (bx1 - bx0 >= 58) svgText(gBand, (bx0 + bx1) / 2, m.top + 16, '28 dias', 'band-label', 'middle');

    // séries (observado por cima)
    var gLines = svgEl('g', { 'class': 'line-layer' }, svg);
    svgEl('path', { d: linePath(rows, 'pers', X, Y), 'class': 's-pers' }, gLines);
    svgEl('path', { d: linePath(rows, 'pred', X, Y), 'class': 's-xgb' }, gLines);
    svgEl('path', { d: linePath(rows, 'obs', X, Y), 'class': 's-obs' }, gLines);

    // pico observado do recorte
    var gAnn = svgEl('g', { 'class': 'annot-layer' }, svg);
    var pi = peakIndex(rows);
    var pk = rows[pi];
    if (pk && isNum(pk.obs) && pk.obs > 0) {
      var px = X(pk.target), py = Y(pk.obs);
      svgEl('circle', { cx: px, cy: py, r: 10, 'class': 'peak-ring' }, gAnn);
      var toLeft = px > m.left + iw * 0.6;
      svgText(gAnn, toLeft ? px - 15 : px + 15, Math.max(m.top + 14, py + 5),
        'pico observado ' + fmtNum(pk.obs), 'annot', toLeft ? 'end' : 'start');
    }

    // seleção: linha do alvo, persistência levada da origem ao alvo e marcadores
    var gSel = svgEl('g', { 'class': 'sel-layer' }, svg);
    svgEl('line', { x1: bx1, x2: bx1, y1: m.top, y2: m.top + ih, 'class': 'sel-line' }, gSel);
    if (isNum(s.pers)) {
      var yp = Y(s.pers);
      svgEl('line', { x1: bx0, x2: bx1, y1: yp, y2: yp, 'class': 'carry' }, gSel);
      triangle(gSel, bx0, yp, 6, 'm-origin');
      triangle(gSel, bx1, yp, 7.5, 'm-pers');
    }
    if (isNum(s.pred)) {
      var yx = Y(s.pred);
      svgEl('rect', { x: bx1 - 6, y: yx - 6, width: 12, height: 12, 'class': 'm-xgb' }, gSel);
    }
    if (isNum(s.obs)) {
      svgEl('circle', { cx: bx1, cy: Y(s.obs), r: 6.5, 'class': 'm-obs' }, gSel);
    }
    var lx = Math.min(Math.max(bx1, m.left + 58), m.left + iw - 58);
    svgText(gSel, lx, m.top - 10, 'alvo ' + fmtDate(s.target), 'sel-label', 'middle');

    descEl.textContent = rows.length + ' semanas-alvo de ' + fmtDate(first.target) + ' a ' + fmtDate(last.target) +
      ', em casos por 100 mil habitantes. Linha contínua: observado/estimado InfoDengue; tracejada: XGBoost; pontilhada: persistência. ' +
      (pk && isNum(pk.obs) ? 'Pico observado de ' + fmtNum(pk.obs) + ' em ' + fmtDate(pk.target) + '. ' : '') +
      'Semana selecionada: origem ' + fmtDate(s.origin) + ', alvo ' + fmtDate(s.target) +
      '; observado ' + fmtNum(s.obs) + ', XGBoost ' + fmtNum(s.pred) + ', persistência ' + fmtNum(s.pers) + '.';

    host.textContent = '';
    host.appendChild(svg);
  }

  function scheduleDraw() {
    if (drawFrame) return;
    drawFrame = window.requestAnimationFrame(function () {
      drawFrame = 0;
      if (state.data) drawChart();
    });
  }

  function observeResize() {
    if ('ResizeObserver' in window) {
      var lastW = -1, lastH = -1;
      new ResizeObserver(function (entries) {
        var r = entries[0].contentRect;
        var w = Math.round(r.width), hh = Math.round(r.height);
        if (w !== lastW || hh !== lastH) { lastW = w; lastH = hh; scheduleDraw(); }
      }).observe(els.chart);
    } else {
      window.addEventListener('resize', scheduleDraw);
    }
  }

  /* ---------- eventos ---------- */

  function pickAt(clientX) {
    var sc = state.scale;
    if (!sc || !state.rows.length) return;
    var rect = els.chart.getBoundingClientRect();
    var px = clientX - rect.left - els.chart.clientLeft;
    var t = sc.x0 + (px - sc.left) / sc.iw * (sc.x1 - sc.x0);
    selectIndex(nearestIndex(state.rows, t));
  }

  function onChartKey(e) {
    var n = state.rows.length;
    if (!n) return;
    var i = state.sel;
    switch (e.key) {
      case 'ArrowLeft': case 'ArrowDown': i -= 1; break;
      case 'ArrowRight': case 'ArrowUp': i += 1; break;
      case 'PageDown': i -= PAGE_STEP; break;
      case 'PageUp': i += PAGE_STEP; break;
      case 'Home': i = 0; break;
      case 'End': i = n - 1; break;
      default: return;
    }
    e.preventDefault();
    selectIndex(i);
  }

  function bindEvents() {
    els.city.addEventListener('change', function () { setCity(+els.city.value); });
    els.year.addEventListener('change', function () {
      var v = els.year.value;
      setYear(v === 'all' ? 'all' : +v);
    });
    els.range.addEventListener('input', function () { selectIndex(+els.range.value); });
    els.prev.addEventListener('click', function () {
      if (els.prev.getAttribute('aria-disabled') === 'true') return;
      selectIndex(state.sel - 1);
    });
    els.next.addEventListener('click', function () {
      if (els.next.getAttribute('aria-disabled') === 'true') return;
      selectIndex(state.sel + 1);
    });

    els.chart.addEventListener('keydown', onChartKey);
    els.chart.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      state.dragging = true;
      if (els.chart.setPointerCapture) {
        try { els.chart.setPointerCapture(e.pointerId); } catch (err) { /* sem captura */ }
      }
      if (document.activeElement !== els.chart) {
        try { els.chart.focus({ preventScroll: true }); } catch (err2) { els.chart.focus(); }
      }
      pickAt(e.clientX);
    });
    els.chart.addEventListener('pointermove', function (e) {
      if (state.dragging) pickAt(e.clientX);
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (type) {
      els.chart.addEventListener(type, function () { state.dragging = false; });
    });
  }

  function init() {
    cacheEls();
    var data;
    try {
      data = normalizeData(window.DENGUE_DATA);
    } catch (err) {
      showError(err && err.message ? err.message : 'Falha ao ler DENGUE_DATA.');
      return;
    }
    state.data = data;

    buildCitySelect();
    state.cityIdx = findDefaultCity();
    state.year = currentCity().years.indexOf(DEFAULT_YEAR) >= 0 ? DEFAULT_YEAR : 'all';
    buildYearSelect();
    computeRows();
    state.sel = peakIndex(state.rows);

    bindEvents();
    renderAll();
    observeResize();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
