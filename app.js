"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const theme = getComputedStyle(document.documentElement);
  const color = (name, fallback) => theme.getPropertyValue(`--chart-${name}`).trim() || fallback;
  const C = {
    obs: color("obs", "#075f79"),
    xgb: color("xgb", "#5948ba"),
    per: color("per", "#5b6986"),
    grid: color("grid", "#dce4f2"),
    zero: color("zero", "#9baac4"),
    tx: color("text", "#435776"),
    sel: color("select", "#3968ad"),
    bg: color("bg", "#f1f6ff"),
    horizon: color("horizon", "rgba(69, 115, 203, 0.12)")
  };
  const num = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const tk = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
  const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" });
  const diaCurto = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "short" });
  const mes = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "short" });
  const inicio = { municipio: "Vitória da Conquista", ano: 2024, alvo: Date.UTC(2024, 2, 31) };
  const fmt = v => Number.isFinite(v) ? num.format(v) : "—";
  const dif = v => Number.isFinite(v) ? (v > 0 ? "+" : "") + num.format(v) : "—";
  const ts = iso => Date.parse(String(iso).slice(0, 10)); // "AAAA-MM-DD" é interpretado em UTC
  const fData = iso => dia.format(ts(iso));
  const n = v => typeof v === "number" ? v : NaN; // null/ausente vira "—", nunca 0

  observarExemplo();

  const D = globalThis.DENGUE_DATA;
  const cities = (D && Array.isArray(D.cities) ? D.cities : [])
    .map(c => ({
      name: String((c && c.name) || ""),
      rows: (c && Array.isArray(c.rows) ? c.rows : [])
        .filter(r => Array.isArray(r) && r.length >= 5 && !isNaN(ts(r[0])) && !isNaN(ts(r[1])))
        .map(r => ({ base: String(r[0]), alvo: String(r[1]), t: ts(r[1]), ano: new Date(ts(r[1])).getUTCFullYear(), obs: n(r[2]), xgb: n(r[3]), per: n(r[4]) }))
        .sort((a, b) => a.t - b.t)
    }))
    .filter(c => c.name && c.rows.length);

  if (!cities.length) {
    $("erro").textContent = "Dados não carregados: o arquivo data.js está ausente ou não contém registros válidos no formato esperado. Coloque data.js na mesma pasta de index.html e recarregue a página.";
    $("erro").hidden = false;
    return;
  }

  const plot = $("plot"), fCidade = $("fCidade"), fAno = $("fAno"), fSemana = $("fSemana");
  const semanaAtual = $("semanaAtual"), semanaAnterior = $("semanaAnterior"), semanaProxima = $("semanaProxima");
  const st = { c: 0, ano: 0, i: 0 };
  let xOf = () => 0, optKey = "";
  const anos = c => [...new Set(cities[c].rows.map(r => r.ano))];
  const serie = () => cities[st.c].rows.filter(r => r.ano === st.ano);
  const opts = (sel, items) => sel.replaceChildren(...items.map(([v, txt]) => new Option(txt, v)));

  const todosAnos = cities.flatMap(c => anos(cities.indexOf(c)));
  $("marca").textContent = `Dados históricos · semanas-alvo ${Math.min(...todosAnos)}–${Math.max(...todosAnos)}`;
  opts(fCidade, cities.map((c, k) => [k, c.name]));

  function setSel(c, ano, alvoT) {
    st.c = c;
    const as = anos(c);
    st.ano = as.includes(ano) ? ano : as[as.length - 1];
    const s = serie();
    st.i = s.reduce((b, r, k) => Math.abs(r.t - alvoT) < Math.abs(s[b].t - alvoT) ? k : b, 0);
    render();
  }

  function render() {
    const s = serie(), r = s[st.i];
    const key = st.c + "|" + st.ano;
    if (key !== optKey) { // só reconstrói opções quando cidade/ano mudam (não atrapalha navegação por teclado)
      opts(fAno, anos(st.c).map(a => [a, a]));
      fSemana.max = s.length;
      fSemana.disabled = s.length < 2;
      $("primeiraSemana").textContent = diaCurto.format(s[0].t);
      $("ultimaSemana").textContent = s.length > 1 ? diaCurto.format(s.at(-1).t) : "";
      optKey = key;
    }
    fCidade.value = st.c;
    fAno.value = st.ano;
    fSemana.value = st.i + 1;
    fSemana.setAttribute("aria-valuetext", `${fData(r.alvo)}, semana ${st.i + 1} de ${s.length}`);
    semanaAtual.textContent = fData(r.alvo);
    semanaAtual.dateTime = r.alvo.slice(0, 10);
    semanaAnterior.disabled = st.i === 0;
    semanaProxima.disabled = st.i === s.length - 1;

    $("dBase").textContent = fData(r.base); $("dBase").dateTime = r.base.slice(0, 10);
    $("dAlvo").textContent = fData(r.alvo); $("dAlvo").dateTime = r.alvo.slice(0, 10);
    $("dPasso").textContent = `+${Math.round((r.t - ts(r.base)) / 6048e5)} semanas`;
    $("vObs").textContent = fmt(r.obs);
    $("vXgb").textContent = fmt(r.xgb);
    $("vPer").textContent = fmt(r.per);
    $("eXgb").textContent = "diferença para o observado: " + dif(r.xgb - r.obs);
    $("ePer").textContent = `repete ${fData(r.base)} · diferença: ${dif(r.per - r.obs)}`;
    $("titulo").textContent = `${cities[st.c].name} · ${st.ano}`;

    plot.setAttribute("aria-valuemin", 1);
    plot.setAttribute("aria-valuemax", s.length);
    plot.setAttribute("aria-valuenow", st.i + 1);
    plot.setAttribute("aria-valuetext", `Alvo ${fData(r.alvo)}, base ${fData(r.base)}: observado ${fmt(r.obs)}, XGBoost ${fmt(r.xgb)}, persistência ${fmt(r.per)}`);
    draw();
  }

  function nice(x) {
    const p = 10 ** Math.floor(Math.log10(x)), m = x / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
  }

  function observarExemplo() {
    const canvas = $("heroPlot");
    const ctx = canvas?.getContext("2d");
    if (!ctx) return;

    const antecedencia = 4;
    const selecionada = 5;
    const observado = [7, 8, 11, 16, 24, 33, 29, 22, 18, 14, 10, 8];
    const persistencia = [4, 6, 8, 5, ...observado.slice(0, -antecedencia)];
    const previsto = [6, 9, 12, 16, 20, 25, 28, 25, 20, 16, 12, 9];
    const series = [
      { valores: persistencia, cor: C.per, traco: [5, 4] },
      { valores: previsto, cor: C.xgb, traco: [] },
      { valores: observado, cor: C.obs, traco: [] }
    ];
    const max = Math.max(...series.flatMap(serie => serie.valores));

    function desenharExemplo() {
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      if (!W || !H) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const L = 12, R = W - 12, T = 13, B = H - 28;
      const x = i => L + i * (R - L) / (observado.length - 1);
      const y = valor => B - (valor / max) * (B - T);
      const baseX = x(selecionada - antecedencia), alvoX = x(selecionada);

      ctx.fillStyle = C.horizon;
      ctx.fillRect(baseX, T, alvoX - baseX, B - T);

      ctx.lineWidth = 1;
      ctx.strokeStyle = C.grid;
      for (const linha of [T, (T + B) / 2, B]) {
        ctx.beginPath();
        ctx.moveTo(L, linha);
        ctx.lineTo(R, linha);
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.moveTo(alvoX, T);
      ctx.lineTo(alvoX, B);
      ctx.strokeStyle = C.sel;
      ctx.stroke();

      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      for (const { valores, cor, traco } of series) {
        ctx.beginPath();
        ctx.moveTo(x(0), y(valores[0]));
        for (let i = 1; i < valores.length; i++) ctx.lineTo(x(i), y(valores[i]));
        ctx.strokeStyle = cor;
        ctx.setLineDash(traco);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      for (const { valores, cor } of series) {
        ctx.beginPath();
        ctx.arc(alvoX, y(valores[selecionada]), 4, 0, 2 * Math.PI);
        ctx.fillStyle = cor;
        ctx.strokeStyle = "#fff";
        ctx.fill();
        ctx.stroke();
      }

      ctx.font = "12px system-ui, sans-serif";
      ctx.fillStyle = C.tx;
      ctx.textBaseline = "top";
      ctx.textAlign = "center";
      ctx.fillText("Semana selecionada", alvoX, B + 8);
    }

    desenharExemplo();
    new ResizeObserver(desenharExemplo).observe(canvas);
  }

  function draw() {
    const s = serie(), dpr = window.devicePixelRatio || 1;
    const W = plot.clientWidth, H = plot.clientHeight;
    if (!W || !H) return;
    const largura = Math.round(W * dpr), altura = Math.round(H * dpr);
    if (plot.width !== largura) plot.width = largura;
    if (plot.height !== altura) plot.height = altura;
    const g = plot.getContext("2d");
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    g.font = "12px system-ui, sans-serif";
    const seg = (x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };

    // domínio Y inclui o zero e qualquer previsão negativa
    const vals = s.flatMap(r => [r.obs, r.xgb, r.per]).filter(Number.isFinite);
    const lo = Math.min(0, ...vals), hi = Math.max(1, ...vals);
    const step = nice((hi - lo) / 5);
    const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
    const nT = Math.round((y1 - y0) / step);
    const lab = k => { const v = y0 + k * step; return tk.format(Math.abs(v) < step / 1e6 ? 0 : v); };
    const L = 10 + Math.max(g.measureText(lab(0)).width, g.measureText(lab(nT)).width), R = 14, T = 10, B = 30;

    const t0 = Math.min(s[0].t, ts(s[0].base));
    const span = s[s.length - 1].t - t0;
    const X = tt => span ? L + (tt - t0) / span * (W - L - R) : L + (W - L - R) / 2;
    const Y = v => T + (y1 - v) / (y1 - y0) * (H - T - B);
    xOf = X;

    const sel = s[st.i], xs = X(sel.t);
    const baseX = X(ts(sel.base));
    g.fillStyle = C.horizon;
    g.fillRect(baseX, T, Math.max(0, xs - baseX), H - T - B);

    g.textAlign = "right"; g.textBaseline = "middle"; g.lineWidth = 1;
    for (let k = 0; k <= nT; k++) {
      const v = y0 + k * step, y = Math.round(Y(v)) + .5;
      g.strokeStyle = Math.abs(v) < step / 1e6 ? C.zero : C.grid;
      seg(L, y, W - R, y);
      g.fillStyle = C.tx; g.fillText(lab(k), L - 6, y);
    }

    // rótulo de mês no primeiro ponto de cada mês (inclusive o primeiro registro), sem colisão
    g.textAlign = "center"; g.textBaseline = "top"; g.strokeStyle = C.grid;
    let last = -Infinity, prevM = -1;
    s.forEach(r => {
      const m = new Date(r.t).getUTCMonth();
      if (m === prevM) return;
      prevM = m;
      const txt = mes.format(r.t).replace(".", ""), w = g.measureText(txt).width;
      const cx = Math.min(Math.max(X(r.t), L + w / 2), W - R - w / 2);
      if (cx - w / 2 < last + 8) return;
      seg(X(r.t), H - B, X(r.t), H - B + 5);
      g.fillStyle = C.tx; g.fillText(txt, cx, H - B + 9);
      last = cx + w / 2;
    });

    g.strokeStyle = C.sel; g.globalAlpha = .35; seg(xs, T, xs, H - B); g.globalAlpha = 1;

    [["per", C.per, [6, 5]], ["xgb", C.xgb, []], ["obs", C.obs, []]].forEach(([k, col, dash]) => {
      g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(dash); g.beginPath();
      let on = false;
      s.forEach(r => {
        if (!Number.isFinite(r[k])) { on = false; return; }
        on ? g.lineTo(X(r.t), Y(r[k])) : g.moveTo(X(r.t), Y(r[k]));
        on = true;
      });
      g.stroke(); g.setLineDash([]);
    });

    for (const k of ["per", "xgb", "obs"]) {
      if (!Number.isFinite(sel[k])) continue;
      const y = Y(sel[k]);
      g.fillStyle = C[k];
      g.strokeStyle = C.bg;
      g.beginPath();
      if (k === "per") {
        g.moveTo(xs, y - 6); g.lineTo(xs + 6, y + 5); g.lineTo(xs - 6, y + 5);
        g.closePath();
      } else if (k === "xgb") {
        g.rect(xs - 4.5, y - 4.5, 9, 9);
      } else {
        g.arc(xs, y, 4.5, 0, 2 * Math.PI);
      }
      g.fill();
      g.stroke();
    }
  }

  const atual = () => serie()[st.i];

  function selecionarSemana(indice) {
    const proxima = Math.max(0, Math.min(serie().length - 1, indice));
    if (st.i === proxima) return;
    st.i = proxima;
    render();
  }

  fCidade.addEventListener("change", () => setSel(+fCidade.value, st.ano, atual().t));
  fAno.addEventListener("change", () => {
    const d = new Date(atual().t), a = +fAno.value;
    setSel(st.c, a, Date.UTC(a, d.getUTCMonth(), d.getUTCDate()));
  });
  fSemana.addEventListener("input", () => selecionarSemana(fSemana.valueAsNumber - 1));
  semanaAnterior.addEventListener("click", () => selecionarSemana(st.i - 1));
  semanaProxima.addEventListener("click", () => selecionarSemana(st.i + 1));

  plot.addEventListener("click", e => {
    const s = serie(), x = e.clientX - plot.getBoundingClientRect().left;
    const indice = s.reduce((b, r, k) => Math.abs(xOf(r.t) - x) < Math.abs(xOf(s[b].t) - x) ? k : b, 0);
    selecionarSemana(indice);
  });
  plot.addEventListener("keydown", e => {
    const indice = {
      ArrowLeft: st.i - 1, ArrowDown: st.i - 1,
      ArrowRight: st.i + 1, ArrowUp: st.i + 1,
      Home: 0, End: serie().length - 1
    }[e.key];
    if (indice === undefined) return;
    e.preventDefault();
    selecionarSemana(indice);
  });

  const ini = cities.findIndex(c => c.name.localeCompare(inicio.municipio, "pt-BR", { sensitivity: "base" }) === 0);
  $("painel").hidden = false;
  setSel(Math.max(0, ini), inicio.ano, inicio.alvo);
  new ResizeObserver(draw).observe(plot);
})();
