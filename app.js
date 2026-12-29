/* MIAWS × TEC · Tablero. Las tarjetas son issues del repo; esta página las lee y, en modo edición, las escribe.
   Ver: lee data/issues.json (lo regenera el Action en cada cambio). Editar: API de GitHub con el token de cada admin.
   Probar (?prueba): todo en este navegador, sin tocar GitHub. */
(() => {
"use strict";
const REPO = "miawuniversal/tec-miaws-tablero";
const API = "https://api.github.com/repos/" + REPO;
const RAW = "https://raw.githubusercontent.com/" + REPO + "/main/";
const BLOB = "https://github.com/" + REPO + "/blob/main/";
const PAGE = "https://miawuniversal.github.io/tec-miaws-tablero/";
const ZONA = "Europe/Madrid", ZONA2 = "America/Mexico_City";
const SESIONES = ["Sin sesión", "S1", "S2", "S3", "S4", "S5", "S6", "S7", "S8"];
const ESTADOS = ["Por preparar", "En marcha", "Listo para sesión", "Entregado"];
const TIPOS = ["Tarjeta", "Hito"];
const MODULOS = [["Transversal", "Transversal"], ["F00", "Essential Workflows"], ["F01", "Fundamentals · AI Setups"], ["F02", "AI Territory"], ["F03", "AI Modeling"], ["F04", "AI Design"], ["F05", "AI Simulation"], ["F06", "AI Explorations"], ["F07", "AI Documentation"], ["F08", "AI Dataviz"], ["F09", "AI Integration"]];
const MODNAME = Object.fromEntries(MODULOS);
const CAMPOS = ["Tipo", "Módulo", "Sesión", "Estado", "Responsable", "Fecha", "Inicio", "Duración", "Visible desde", "Orden", "Resumen", "Portada", "Paso a paso", "Checklist", "Adjuntos", "Entregables"];
const GRUPOS = {
  sesion: { campo: "sesion", valores: SESIONES, titulo: v => v === "Sin sesión" ? "Módulos y material" : "Sesión " + v.slice(1), nombre: "Sesión" },
  modulo: { campo: "modulo", valores: MODULOS.map(m => m[0]), titulo: v => v === "Transversal" ? "Transversal" : v + " · " + MODNAME[v], nombre: "Módulo" },
  estado: { campo: "estado", valores: ESTADOS, titulo: v => v, nombre: "Estado" }
};
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const DIAS_L = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const H0 = 8, H1 = 22, HPX = 52;           // rejilla horaria 8:00-22:00, 52 px por hora

/* ---------------- estado ---------------- */
const ls = { get(k, d) { try { const v = localStorage.getItem("tab-" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
             set(k, v) { try { localStorage.setItem("tab-" + k, JSON.stringify(v)); } catch (e) {} } };
const PRUEBA = new URLSearchParams(location.search).has("prueba");
const S = {
  issues: [], cards: [], modo: PRUEBA ? "prueba" : (ls.get("token", "") ? "editar" : "ver"),
  token: PRUEBA ? "" : ls.get("token", ""), user: ls.get("user", ""),
  tab: "tablero", agrupar: ls.get("agrupar", "sesion"), q: "",
  filtro: { mod: new Set(), estado: new Set(), hitos: false, archivadas: false },
  cal: { vista: ls.get("calvista", innerWidth < 700 ? "agenda" : "mes"), dia: null },
  guia: ls.get("guia", "alumnos"), min: new Set(ls.get("min", [])),
  ficha: null, cargado: false, error: ""
};
const puedeEditar = () => S.modo === "editar" || S.modo === "prueba";

/* ---------------- utilidades ---------------- */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
function h(tag, a, ...kids) {
  const e = document.createElement(tag);
  for (const k in a || {}) { const v = a[k]; if (v == null || v === false && !k.startsWith("aria-")) continue;
    if (k === "class") e.className = v; else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (k === "style") e.style.cssText = v;
    else e.setAttribute(k, v === true ? (k.startsWith("aria-") ? "true" : "") : v); }
  for (const c of kids.flat(9)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return e;
}
const p2 = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate());
function fd(s) {   // "AAAA-MM-DD[ HH:MM]" en hora de Madrid
  const m = (s || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/); if (!m) return null;
  return { dia: `${m[1]}-${m[2]}-${m[3]}`, hora: m[4] ? m[4] + ":" + m[5] : "", d: new Date(+m[1], +m[2] - 1, +m[3]), min: m[4] ? +m[4] * 60 + +m[5] : null };
}
const normFecha = s => { const f = fd((s || "").trim()); return f ? f.dia + (f.hora ? " " + f.hora : "") : ""; };
function offset(ts, tz) {
  const p = {}; for (const x of new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(ts))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ts;
}
function utcDe(s, finDeDia) {
  const f = fd(s); if (!f) return NaN; const [y, mo, da] = f.dia.split("-").map(Number);
  const mins = f.min == null ? (finDeDia ? 23 * 60 + 59 : 0) : f.min;
  const w = Date.UTC(y, mo - 1, da, Math.floor(mins / 60), mins % 60); let t = w - offset(w, ZONA); return w - offset(t, ZONA);
}
const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
function ahoraMin() { const p = {}; for (const x of new Intl.DateTimeFormat("en-US", { timeZone: ZONA, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date())) p[x.type] = x.value; return +p.hour * 60 + +p.minute; }
const diaCorto = dia => { const f = fd(dia); return f ? DIAS[f.d.getDay()] + " " + f.d.getDate() + " " + MESES[f.d.getMonth()].slice(0, 3) : ""; };
const diaLargo = dia => { const f = fd(dia); return f ? DIAS_L[f.d.getDay()] + " " + f.d.getDate() + " de " + MESES[f.d.getMonth()] : ""; };
function enMexico(s) {
  const f = fd(s); if (!f || !f.hora) return "";
  return new Intl.DateTimeFormat("es-ES", { timeZone: ZONA2, weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(utcDe(s)));
}
const finDe = c => { const f = fd(c.inicio); if (!f || f.min == null) return ""; const m = f.min + (c.dur || 60); return p2(Math.floor(m / 60) % 24) + ":" + p2(m % 60); };
const iniciales = s => /^(por|sin) (asignar|confirmar)/i.test((s || "").trim()) ? "" : (s || "").split(/[\/,]/)[0].trim().split(/\s+/).filter(w => w.length > 2 || /^[A-ZÁÉÍÓÚ]/.test(w)).slice(0, 2).map(w => w[0]).join("").toUpperCase();
const esImagen = u => /\.(jpe?g|png|gif|webp|avif|svg)(\?|$)/i.test(u) || /user-attachments\/assets|^data:image/.test(u);
function src(u) {
  if (!u) return "";
  const m = u.match(/github\.com\/miawuniversal\/tec-miaws-tablero\/(?:blob|raw)\/main\/([^?#]+)/);
  if (m) return m[1].startsWith("img/subidas/") ? RAW + m[1] : m[1];
  return u;
}
const ICO = {
  reloj: "M8 4v4l3 2M8 15A7 7 0 1 0 8 1a7 7 0 0 0 0 14z", clip: "M11 5 6 10a1.5 1.5 0 0 0 2 2l5-5a3 3 0 0 0-4-4L4 8a4.5 4.5 0 0 0 6 6l4-4",
  chk: "M2 8l4 4 8-8", lista: "M5 4h9M5 8h9M5 12h9M2 4h0M2 8h0M2 12h0", coment: "M2 3h12v8H7l-3 3v-3H2z", ojo: "M1 8s3-5 7-5 7 5 7 5-3 5-7 5-7-5-7-5zM8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  desc: "M2 4h12M2 8h12M2 12h7"
};
const ico = k => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 16 16"); s.setAttribute("class", "ico"); s.setAttribute("aria-hidden", "true"); const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", ICO[k]); s.append(p); return s; };
const glifo = m => /^F\d\d$/.test(m) ? h("img", { src: `img/glifos/MIAWS_glifo_${m}_negro.svg`, alt: "" }) : null;
let tt; function toast(t, err) { const e = $("#toast"); e.textContent = t; e.className = "on" + (err ? " err" : ""); clearTimeout(tt); tt = setTimeout(() => e.className = "", err ? 5000 : 2200); }

/* ---------------- tarjetas <-> issues ---------------- */
function secciones(body) {
  const out = {}, orden = []; let cur = null;
  for (const line of (body || "").replace(/\r/g, "").split("\n")) {
    const m = line.match(/^###\s+(.+?)\s*$/);
    if (m) { cur = m[1]; out[cur] = []; orden.push(cur); } else if (cur) out[cur].push(line);
  }
  const r = {}; for (const k of orden) { const v = out[k].join("\n").trim(); r[k] = v === "_No response_" ? "" : v; } return r;
}
const IMG = /!\[[^\]]*\]\((\S+?)\)|<img[^>]+src="([^"]+)"[^>]*>/g;
const imgs = t => [...(t || "").matchAll(IMG)].map(m => m[1] || m[2]);
const plain = t => (t || "").replace(IMG, "").replace(/\n{3,}/g, "\n\n").trim();
function parse(it) {
  const s = secciones(it.body);
  const pasos = (s["Paso a paso"] || "").split(/^####\s+/m).slice(1).map(b => { const i = b.indexOf("\n"); const rest = i < 0 ? "" : b.slice(i + 1); return { titulo: (i < 0 ? b : b.slice(0, i)).trim(), texto: plain(rest), imgs: imgs(rest) }; });
  const mod = s["Módulo"] || "Transversal";
  const check = []; (s["Checklist"] || "").split("\n").forEach(l => { const m = l.match(/^\s*[-*]\s*\[([ xX])\]\s*(.+)$/); if (m) check.push({ t: m[2].trim(), ok: m[1] !== " " }); });
  const adj = []; (s["Adjuntos"] || "").split("\n").forEach(l => { const m = l.match(/\[([^\]]*)\]\((\S+?)\)/); if (m) adj.push({ nombre: m[1] || m[2].split("/").pop(), url: m[2] }); });
  const extra = {}; for (const k in s) if (!CAMPOS.includes(k)) extra[k] = s[k];
  const tipo = s["Tipo"] === "Hito" ? "Hito" : "Tarjeta";
  return {
    n: it.number, url: it.html_url, titulo: (it.title || "").replace(/^\[Tarjeta\]\s*/, ""), tipo,
    modulo: /^F\d\d/.test(mod) ? mod.slice(0, 3) : "Transversal",
    sesion: SESIONES.includes(s["Sesión"]) ? s["Sesión"] : "Sin sesión",
    estado: ESTADOS.includes(s["Estado"]) ? s["Estado"] : "Por preparar",
    resp: s["Responsable"] || "", fecha: s["Fecha"] || "", inicio: normFecha(s["Inicio"]), dur: parseInt(s["Duración"]) || 0,
    visible: normFecha(s["Visible desde"]), orden: parseFloat(s["Orden"]) || 0,
    resumen: plain(s["Resumen"]), portada: imgs(s["Portada"])[0] || "", pasos, check, adj,
    ent: (s["Entregables"] || "").split("\n").map(l => l.replace(/^\s*[-*]\s*/, "").trim()).filter(Boolean),
    extra, cerrada: it.state === "closed", comentarios: it.comments || 0, actualizada: it.updated_at
  };
}
function md(c) {
  const f = {
    "Tipo": c.tipo, "Módulo": c.modulo === "Transversal" ? "Transversal" : c.modulo + " " + MODNAME[c.modulo], "Sesión": c.sesion, "Estado": c.estado,
    "Responsable": c.resp, "Fecha": c.fecha, "Inicio": c.inicio, "Duración": c.dur ? String(c.dur) : "", "Visible desde": c.visible,
    "Orden": c.orden ? String(c.orden) : "", "Resumen": c.resumen, "Portada": c.portada ? `![](${c.portada})` : "",
    "Paso a paso": c.pasos.map(p => "#### " + p.titulo + "\n" + [p.texto, ...p.imgs.map(u => `![](${u})`)].filter(Boolean).join("\n")).join("\n\n"),
    "Checklist": c.check.map(x => `- [${x.ok ? "x" : " "}] ${x.t}`).join("\n"),
    "Adjuntos": c.adj.map(a => `- [${a.nombre}](${a.url})`).join("\n"),
    "Entregables": c.ent.map(e => "- " + e).join("\n"), ...c.extra
  };
  return Object.keys(f).map(k => `### ${k}\n\n${f[k] && String(f[k]).trim() ? f[k] : "_No response_"}\n`).join("\n");
}
const pasosAMd = ps => ps.map(p => "#### " + p.titulo + "\n" + [p.texto, ...p.imgs.map(u => `![](${u})`)].filter(Boolean).join("\n")).join("\n\n");
const mdAPasos = t => ("\n" + t).split(/\n####\s+/).slice(1).map(b => { const i = b.indexOf("\n"); const rest = i < 0 ? "" : b.slice(i + 1); return { titulo: (i < 0 ? b : b.slice(0, i)).trim(), texto: plain(rest), imgs: imgs(rest) }; });

/* ---------------- datos: GitHub, issues.json o prueba local ---------------- */
async function gh(path, opt = {}) {
  const r = await fetch(API + path, { ...opt, cache: "no-store", headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + S.token, ...(opt.body ? { "Content-Type": "application/json" } : {}) } });
  if (!r.ok) { let m = r.status + ""; try { m += " · " + (await r.json()).message; } catch (e) {} throw new Error(m); }
  return r.status === 204 ? null : r.json();
}
async function leerIssues() {
  if (S.modo === "editar") {
    let all = [], page = 1;
    for (;;) { const a = await gh(`/issues?state=all&per_page=100&page=${page}`); all = all.concat(a); if (a.length < 100) break; page++; }
    return all.filter(i => !i.pull_request);
  }
  if (S.modo === "prueba") { const d = ls.get("prueba", null); if (d) return d; }
  const r = await fetch("data/issues.json?" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error("No se pudo leer el tablero (" + r.status + ")");
  const d = await r.json(); if (S.modo === "prueba") ls.set("prueba", d.issues); return d.issues;
}
async function cargar(silencio) {
  try {
    const its = await leerIssues(); S.issues = its; S.cards = its.map(parse); S.cargado = true; S.error = "";
    if (S.ficha && !S.cards.some(c => c.n === S.ficha)) S.ficha = null;
  } catch (e) {
    if (!silencio) { S.error = e.message; if (S.modo === "editar" && /401|403/.test(e.message)) { salir(); toast("El token ya no vale. Vuelve a entrar para editar.", true); return cargar(); } }
  }
  if (!ocupado()) { render(); if (S.ficha) pintarFicha(); }
}
const ocupado = () => D && D.activo || document.activeElement && /TEXTAREA|INPUT/.test(document.activeElement.tagName) && document.activeElement.closest("#ficha,.composer");
function issueDe(c, it) { return { ...(it || {}), number: c.n, title: "[Tarjeta] " + c.titulo, body: md(c), state: c.cerrada ? "closed" : "open", html_url: c.url || "#", comments: c.comentarios, updated_at: new Date().toISOString() }; }
let cola = Promise.resolve(), pendientes = 0;
function guardar(lista, aviso) {
  lista = [...new Set(lista)]; if (!lista.length) return;
  pendientes++; estadoGuardado();
  cola = cola.then(async () => {
    try {
      for (const c of lista) {
        if (S.modo === "prueba") { const i = S.issues.findIndex(x => x.number === c.n); S.issues[i] = issueDe(c, S.issues[i]); ls.set("prueba", S.issues); continue; }
        const it = await gh("/issues/" + c.n, { method: "PATCH", body: JSON.stringify({ title: "[Tarjeta] " + c.titulo, body: md(c), state: c.cerrada ? "closed" : "open" }) });
        const i = S.issues.findIndex(x => x.number === c.n); S.issues[i] = it; c.actualizada = it.updated_at;
      }
      if (aviso) toast(aviso);
    } catch (e) { toast("No se ha guardado: " + e.message, true); cargar(true); }
    pendientes--; estadoGuardado();
  });
  return cola;
}
async function crear(c) {
  if (S.modo === "prueba") {
    c.n = Math.max(0, ...S.issues.map(i => i.number)) + 1; c.url = "#"; const it = issueDe(c); S.issues.push(it); ls.set("prueba", S.issues);
  } else {
    const it = await gh("/issues", { method: "POST", body: JSON.stringify({ title: "[Tarjeta] " + c.titulo, body: md(c) }) });
    S.issues.push(it); c.n = it.number; c.url = it.html_url;
  }
  S.cards.push(c); return c;
}
function nuevaTarjeta(campos) {
  return { n: 0, url: "", titulo: "", tipo: "Tarjeta", modulo: "Transversal", sesion: "Sin sesión", estado: "Por preparar", resp: "", fecha: "", inicio: "", dur: 0, visible: "", orden: 0, resumen: "", portada: "", pasos: [], check: [], adj: [], ent: [], extra: {}, cerrada: false, comentarios: 0, actualizada: "", ...campos };
}
async function reducir(file) {   // las fotos grandes se reducen a 2200 px en JPG antes de subir
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 450e3) return file;
  try {
    const bmp = await createImageBitmap(file); const k = Math.min(1, 2200 / Math.max(bmp.width, bmp.height));
    const cv = document.createElement("canvas"); cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
    cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
    const b = await new Promise(r => cv.toBlob(r, "image/jpeg", .86)); return b && b.size < file.size ? new File([b], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch (e) { return file; }
}
const leerComo = (blob, como) => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = ko; r[como](blob); });
async function subir(file) {
  if (file.size > 20e6) throw new Error(file.name + " pesa más de 20 MB");
  const f = await reducir(file);
  const limpio = (f.name || "captura.png").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.-]+/g, "_").slice(-60);
  const d = new Date(), nombre = `${String(d.getFullYear()).slice(2)}${p2(d.getMonth() + 1)}${p2(d.getDate())}_${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}_${limpio}`;
  if (S.modo === "prueba") return { nombre: f.name || "captura", url: await leerComo(f, "readAsDataURL") };
  const b64 = (await leerComo(f, "readAsDataURL")).split(",")[1];
  await gh("/contents/img/subidas/" + encodeURIComponent(nombre), { method: "PUT", body: JSON.stringify({ message: "Adjunto " + nombre, content: b64 }) });
  return { nombre: f.name || nombre, url: BLOB + "img/subidas/" + encodeURIComponent(nombre) + "?raw=true" };
}

/* ---------------- filtros ---------------- */
const porOrden = (a, b) => (a.orden || 999) - (b.orden || 999) || a.n - b.n;
const programada = c => c.visible && utcDe(c.visible) > Date.now();
function visibles() {
  const q = S.q.trim().toLowerCase(), F = S.filtro;
  return S.cards.filter(c => {
    if (c.cerrada !== F.archivadas) return false;
    if (!puedeEditar() && programada(c)) return false;
    if (F.mod.size && !F.mod.has(c.modulo)) return false;
    if (F.estado.size && !F.estado.has(c.estado)) return false;
    if (F.hitos && c.tipo !== "Hito") return false;
    if (q && !(c.titulo + " " + c.resumen + " " + c.resp + " " + c.pasos.map(p => p.titulo).join(" ") + " " + c.modulo).toLowerCase().includes(q)) return false;
    return true;
  });
}
const nFiltros = () => S.filtro.mod.size + S.filtro.estado.size + (S.filtro.hitos ? 1 : 0) + (S.filtro.archivadas ? 1 : 0);

/* ---------------- marco: barra superior y modo ---------------- */
function pintarMarco() {
  $$(".tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === S.tab));
  const n = nFiltros(); $("#nfiltro").textContent = n ? "· " + n : ""; $("#bfiltro").classList.toggle("on", !!n);
  const be = $("#bedit"), bn = $("#bnueva");
  bn.hidden = !puedeEditar();
  if (S.modo === "editar") { be.className = "btn ghost who"; be.innerHTML = ""; be.append("Editando · ", h("b", null, "@" + (S.user || "admin"))); }
  else if (S.modo === "prueba") { be.className = "btn ghost who"; be.textContent = "Modo prueba"; }
  else { be.className = "btn"; be.textContent = "Editar"; }
  document.body.classList.toggle("editando", puedeEditar());
  const banda = $("#banda");
  if (S.modo === "prueba") { banda.hidden = false; banda.replaceChildren(h("b", null, "Modo prueba."), " Juega: crea, arrastra y adjunta. Nada sale de este navegador.", h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => { ls.set("prueba", null); location.reload(); } }, "Empezar de cero"), h("button", { class: "btn", onclick: () => { location.href = location.pathname + location.hash; } }, "Salir del modo prueba")); }
  else if (S.error) { banda.hidden = false; banda.replaceChildren(h("b", null, "Sin conexión con el tablero. "), S.error, h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => cargar() }, "Reintentar")); }
  else banda.hidden = true;
}
function render() {
  pintarMarco();
  const v = $("#vista"); const scroll = guardarScroll();
  v.replaceChildren(!S.cargado ? h("div", { class: "cargando" }, S.error || "Cargando el tablero…") : S.tab === "calendario" ? vistaCalendario() : S.tab === "guia" ? vistaGuia() : vistaTablero());
  ponerScroll(scroll);
}
function guardarScroll() { const b = $(".board"); return { x: b ? b.scrollLeft : 0, l: Object.fromEntries($$(".list").map(l => [l.dataset.grupo, $(".cards", l).scrollTop])), y: ($(".guia") || $(".agenda") || $(".tgrid") || {}).scrollTop }; }
function ponerScroll(s) { const b = $(".board"); if (b) b.scrollLeft = s.x; $$(".list").forEach(l => { const c = $(".cards", l); if (s.l[l.dataset.grupo] != null) c.scrollTop = s.l[l.dataset.grupo]; }); const y = $(".guia") || $(".agenda"); if (y && s.y) y.scrollTop = s.y; }

/* ---------------- TABLERO ---------------- */
function sesionInfo(v, cards) {
  const fechas = cards.map(c => c.inicio).filter(Boolean).sort(); return { dia: fechas[0] ? fechas[0].slice(0, 10) : "", hora: fechas[0] ? (fd(fechas[0]).hora || "") : "" };
}
function vistaTablero() {
  const g = GRUPOS[S.agrupar], todas = visibles(), hoyD = hoy();
  const bar = h("div", { class: "bar" },
    h("h1", null, "Tablero"),
    h("div", { class: "seg", role: "group", "aria-label": "Agrupar por" }, Object.entries(GRUPOS).map(([k, x]) => h("button", { "aria-pressed": S.agrupar === k, onclick: () => { S.agrupar = k; ls.set("agrupar", k); render(); } }, "Por " + x.nombre.toLowerCase()))),
    h("span", { class: "cuenta" }, todas.length + (todas.length === 1 ? " tarjeta" : " tarjetas") + (puedeEditar() ? " · arrastra para mover · N para crear" : "")),
    h("span", { class: "sp" }));
  const board = h("div", { class: "board", id: "board" });
  let hoyCol = null;
  for (const v of g.valores) {
    const cs = todas.filter(c => c[g.campo] === v).sort(porOrden);
    if (!puedeEditar() && !cs.length && S.agrupar !== "sesion") continue;
    const info = S.agrupar === "sesion" && v !== "Sin sesión" ? sesionInfo(v, cs) : null;
    const esHoy = info && info.dia === hoyD;
    const hechas = cs.filter(c => c.estado === "Listo para sesión" || c.estado === "Entregado").length;
    const k0 = S.agrupar + ":" + v, min = S.min.has(k0) || (!puedeEditar() && !cs.length && !(S.abiertas || new Set()).has(k0));
    const sub = info ? (info.dia ? diaCorto(info.dia) + (info.hora ? " · " + info.hora : "") + " · " : "Sin fecha · ") + (cs.length ? cs.length + (cs.length === 1 ? " paso" : " pasos") : "sin pasos") : S.agrupar === "sesion" ? "Módulos, entregas y material" : S.agrupar === "modulo" && v !== "Transversal" ? "Módulo " + v : "";
    const list = h("section", { class: "list" + (esHoy ? " hoy" : "") + (min ? " min" : ""), "data-grupo": v, "aria-label": g.titulo(v), onclick: min ? () => plegar(v) : null },
      h("header", { class: "lh" },
        h("h2", null, glifo(S.agrupar === "modulo" ? v : null), g.titulo(v), h("span", { class: "cnt" }, cs.length), esHoy ? h("span", { class: "tag-hoy" }, "HOY") : null),
        sub ? h("small", null, sub) : null,
        h("button", { class: "lm", title: min ? "Desplegar lista" : "Plegar lista", "aria-label": min ? "Desplegar lista" : "Plegar lista", onclick: e => { e.stopPropagation(); plegar(v); } }, min ? "›" : "‹"),
        cs.length ? h("div", { class: "prog", title: hechas + " de " + cs.length + " listas" }, h("i", { style: `width:${Math.round(100 * hechas / cs.length)}%` })) : null),
      h("div", { class: "cards", "data-drop": v },
        cs.map((c, i) => tarjeta(c, S.agrupar === "sesion" && v !== "Sin sesión" ? i + 1 : 0)),
        !cs.length ? h("div", { class: "vacia" }, puedeEditar() ? "Suelta aquí una tarjeta o crea la primera" : S.agrupar === "sesion" && v !== "Sin sesión" ? "Se prepara pronto" : "Vacía") : null),
      puedeEditar() ? h("footer", { class: "lf" }, h("button", { class: "add", onclick: () => abrirCompositor(v) }, "+ Añadir tarjeta")) : null);
    if (esHoy) hoyCol = list;
    board.append(list);
  }
  if (hoyCol && !S._yaHoy) { S._yaHoy = true; requestAnimationFrame(() => hoyCol.scrollIntoView({ inline: "start", block: "nearest" })); }
  return h("div", { style: "display:contents" }, bar, board);
}
function plegar(v) { const k = S.agrupar + ":" + v; S.abiertas = S.abiertas || new Set(); if (S.min.has(k)) S.min.delete(k); else if (!puedeEditar() && $$(".list.min").some(l => l.dataset.grupo === v)) S.abiertas.has(k) ? S.abiertas.delete(k) : S.abiertas.add(k); else S.min.add(k); ls.set("min", [...S.min]); render(); }
function badgeFecha(c) {
  if (!c.inicio && !c.fecha) return null;
  if (!c.inicio && c.tipo !== "Hito") return null;
  if (!c.inicio) return h("span", { class: "bd f prov", title: "Fecha sin cerrar" }, ico("reloj"), c.fecha.replace(/\s*\(provisional\)/i, "") + (/provisional/i.test(c.fecha) ? " · prov." : ""));
  const f = fd(c.inicio), t = utcDe(c.inicio, !f.hora), now = Date.now();
  let k = ""; if (c.estado === "Entregado") k = "ok"; else if (now > t && c.tipo === "Hito") k = "pasada"; else if (t > now && t - now < 864e5) k = "pronto";
  return h("span", { class: "bd f " + k + (/provisional/i.test(c.fecha) ? " prov" : ""), title: diaLargo(f.dia) + (f.hora ? " · " + f.hora + " (Madrid)" : "") }, ico("reloj"), diaCorto(f.dia).replace(/^\S+ /, "") + (f.hora ? " · " + f.hora : ""));
}
function tarjeta(c, paso) {
  const ok = c.check.filter(x => x.ok).length, nimg = c.adj.length + c.pasos.reduce((a, p) => a + p.imgs.length, 0);
  const kick = paso ? "Paso " + paso : c.tipo === "Hito" ? "Hito" : c.modulo !== "Transversal" ? null : "";
  const e = h("article", { class: "card" + (c.tipo === "Hito" ? " hito" : "") + (programada(c) ? " prog" : "") + (c.estado === "Entregado" ? " hecho" : ""), tabindex: 0, role: "button", "data-n": c.n, "data-drag": c.n, "aria-label": c.titulo },
    c.portada ? h("div", { class: "cv" }, h("img", { src: src(c.portada), alt: "", loading: "lazy", draggable: "false" })) : null,
    h("div", { class: "cb" },
      (kick || c.modulo !== "Transversal") ? h("div", { class: "kick" }, kick ? h("span", null, kick) : null, c.modulo !== "Transversal" ? h("span", { class: "mchip" }, glifo(c.modulo), c.modulo) : null) : null,
      h("div", { class: "tt" + (hecha(c) ? " si" : "") }, h("button", { class: "done-c", "data-hecho": c.n, "aria-pressed": hecha(c), title: puedeEditar() ? "Marcar como entregada" : "Marcar como hecho (solo tú lo ves)", "aria-label": "Marcar como hecho" }), h("h3", null, c.titulo)),
      h("div", { class: "badges" },
        h("span", { class: "bd", title: "Estado: " + c.estado }, h("i", { class: "dot e" + ESTADOS.indexOf(c.estado) }), c.estado),
        badgeFecha(c),
        programada(c) ? h("span", { class: "bd prog-b", title: "Los alumnos la ven desde " + diaLargo(c.visible) }, ico("ojo"), "Se publica " + diaCorto(c.visible).replace(/^\S+ /, "")) : null,
        c.resumen ? h("span", { class: "bd", title: "Tiene descripción" }, ico("desc")) : null,
        c.pasos.length ? h("span", { class: "bd", title: c.pasos.length + " pasos" }, ico("lista"), c.pasos.length) : null,
        c.check.length ? h("span", { class: "bd" + (ok === c.check.length ? " lleno" : ""), title: "Lista: " + ok + " de " + c.check.length }, ico("chk"), ok + "/" + c.check.length) : null,
        nimg ? h("span", { class: "bd", title: nimg + " adjuntos" }, ico("clip"), nimg) : null,
        c.comentarios ? h("span", { class: "bd", title: c.comentarios + " comentarios" }, ico("coment"), c.comentarios) : null,
        c.resp && iniciales(c.resp) ? h("span", { class: "av", title: c.resp }, iniciales(c.resp)) : null)));
  return e;
}
/* hecho: en edición es el estado Entregado; para los alumnos, su avance en este navegador */
const hecha = c => puedeEditar() ? c.estado === "Entregado" : !!ls.get("hechos", {})[c.n];
function alternarHecha(c) {
  if (puedeEditar()) { const antes = c.estado; c.estado = antes === "Entregado" ? (c._antes || "Listo para sesión") : "Entregado"; c._antes = antes; guardar([c], c.estado === "Entregado" ? "Entregada" : "Vuelve a " + c.estado); }
  else { const m = ls.get("hechos", {}); m[c.n] ? delete m[c.n] : m[c.n] = 1; ls.set("hechos", m); }
  render(); if (S.ficha) pintarFicha();
}
/* compositor rápido al pie de la lista */
function abrirCompositor(v) {
  const list = $$(".list").find(l => l.dataset.grupo === v); if (!list) return;
  if (list.classList.contains("min")) { plegar(v); return abrirCompositor(v); }
  const foot = $(".lf", list); const ta = h("textarea", { placeholder: "Título de la tarjeta", "aria-label": "Título de la nueva tarjeta", maxlength: 200 });
  const cerrar = () => { if (!foot.isConnected) return; foot.replaceChildren(h("button", { class: "add", onclick: () => abrirCompositor(v) }, "+ Añadir tarjeta")); };
  const enviar = async () => {
    const t = ta.value.trim(); if (!t) return cerrar(); ta.value = ""; ta.focus();
    const g = GRUPOS[S.agrupar], hermanas = S.cards.filter(c => !c.cerrada && c[g.campo] === v);
    const c = nuevaTarjeta({ titulo: t, [g.campo]: v, orden: Math.max(0, ...hermanas.map(x => x.orden || 0)) + 1 });
    try { await crear(c); render(); abrirCompositor(v); const cs = $(".cards", $$(".list").find(l => l.dataset.grupo === v)); if (cs) cs.scrollTop = cs.scrollHeight; toast("Tarjeta creada"); }
    catch (e) { toast("No se ha creado: " + e.message, true); }
  };
  ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } if (e.key === "Escape") { e.stopPropagation(); cerrar(); } });
  ta.addEventListener("blur", () => setTimeout(() => { if (!ta.value.trim() && document.activeElement !== ta) cerrar(); }, 150));
  foot.replaceChildren(h("div", { class: "composer" }, ta, h("div", { class: "row" }, h("button", { class: "btn on", onmousedown: e => e.preventDefault(), onclick: enviar }, "Añadir tarjeta"), h("button", { class: "btn ghost", onclick: cerrar, "aria-label": "Cancelar" }, "✕"), h("span", { class: "hint" }, "Intro crea · Esc cierra"))));
  ta.focus(); const cs = $(".cards", list); cs.scrollTop = cs.scrollHeight;
}
function moverA(c, valor, idx) {
  const g = GRUPOS[S.agrupar], campo = g.campo, cambiadas = [];
  if (c[campo] !== valor) { c[campo] = valor; cambiadas.push(c); }
  const dest = visibles().filter(x => x !== c && x[campo] === valor).sort(porOrden);
  dest.splice(Math.max(0, Math.min(idx, dest.length)), 0, c);
  dest.forEach((x, i) => { if (x.orden !== i + 1) { x.orden = i + 1; cambiadas.push(x); } });
  render(); guardar(cambiadas, c[campo] === valor && cambiadas.length === 1 && cambiadas[0] !== c ? "" : "Movida a " + g.titulo(valor));
}

/* ---------------- ARRASTRAR (ratón, táctil con pulsación larga, teclado con , y .) ---------------- */
let D = null, ultimoArrastre = 0;
function initArrastre() {
  document.addEventListener("pointerdown", e => {
    const el = e.target.closest("[data-drag]");
    if (!el || !puedeEditar() || e.button > 0 || e.target.closest("button,input,textarea,a,select")) return;
    D = { el, n: +el.dataset.drag, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, activo: false, tactil: e.pointerType !== "mouse" };
    if (D.tactil) D.t = setTimeout(() => { if (D && !D.activo) { empezar(); navigator.vibrate && navigator.vibrate(12); } }, 300);
  });
  document.addEventListener("pointermove", e => {
    if (!D) return; D.x = e.clientX; D.y = e.clientY;
    if (!D.activo) { const d = Math.hypot(e.clientX - D.x0, e.clientY - D.y0); if (D.tactil) { if (d > 10) { clearTimeout(D.t); D = null; } return; } if (d < 5) return; empezar(); }
    e.preventDefault(); seguir();
  }, { passive: false });
  document.addEventListener("touchmove", e => { if (D && D.activo) e.preventDefault(); }, { passive: false });
  document.addEventListener("contextmenu", e => { if (D) e.preventDefault(); });
  const fin = e => { if (!D) return; clearTimeout(D.t); if (D.activo) soltar(e.type === "pointercancel"); D = null; };
  document.addEventListener("pointerup", fin); document.addEventListener("pointercancel", fin);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && D && D.activo) { e.preventDefault(); soltar(true); D = null; } });
}
function empezar() {
  const r = D.el.getBoundingClientRect(); D.activo = true; D.dx = D.x0 - r.left; D.dy = D.y0 - r.top;
  D.ghost = D.el.cloneNode(true); D.ghost.classList.add("volando"); D.ghost.style.width = r.width + "px"; D.ghost.removeAttribute("data-drag");
  document.body.append(D.ghost);
  D.slot = h("div", { class: "slot", style: `height:${Math.min(r.height, 220)}px` });
  D.enCal = !!D.el.closest(".cal,.tray");
  if (!D.enCal) { D.el.before(D.slot); D.el.style.display = "none"; } else D.el.style.opacity = ".35";
  document.body.classList.add("drag"); seguir(); bucle();
}
function bucle() {   // desplazamiento automático cerca de los bordes, más rápido cuanto más cerca
  if (!D || !D.activo) return;
  const b = $(".board"); const vel = (dist, borde) => dist < borde ? Math.ceil((borde - dist) / 4) : 0;
  if (b && !D.enCal) { const r = b.getBoundingClientRect(); b.scrollLeft += vel(r.right - D.x, 90) - vel(D.x - r.left, 90); }
  const zona = document.elementFromPoint(D.x, D.y); const cs = zona && zona.closest(".cards,.mes,.tgrid,.agenda");
  if (cs) { const r = cs.getBoundingClientRect(); cs.scrollTop += vel(r.bottom - D.y, 70) - vel(D.y - r.top, 70); }
  requestAnimationFrame(bucle);
}
function seguir() {
  D.ghost.style.left = D.x - D.dx + "px"; D.ghost.style.top = D.y - D.dy + "px";
  $$(".drop-ok").forEach(x => x.classList.remove("drop-ok"));
  const t = document.elementFromPoint(D.x, D.y); if (!t) return;
  const celda = t.closest("[data-dia]"); D.celda = null;
  if (celda) { celda.classList.add("drop-ok"); D.celda = celda; return; }
  if (D.enCal) return;
  const zona = t.closest("[data-drop]") || (t.closest(".list") && $(".cards", t.closest(".list"))); if (!zona || zona.closest(".min")) return;
  const hijas = $$(".card", zona).filter(x => x !== D.el && x.style.display !== "none");
  const antes = hijas.find(x => { const r = x.getBoundingClientRect(); return D.y < r.top + r.height / 2; });
  const vacia = $(".vacia", zona); if (vacia) vacia.remove();
  if (antes) { if (D.slot.nextSibling !== antes) zona.insertBefore(D.slot, antes); } else if (D.slot.parentNode !== zona || D.slot.nextSibling) zona.append(D.slot);
}
function soltar(cancelar) {
  document.body.classList.remove("drag"); D.ghost.remove(); $$(".drop-ok").forEach(x => x.classList.remove("drop-ok"));
  ultimoArrastre = Date.now();
  const c = S.cards.find(x => x.n === D.n);
  if (cancelar || !c) { D.slot.remove(); D.el.style.display = ""; D.el.style.opacity = ""; render(); return; }
  if (D.celda) {   // soltar en el calendario: cambia la fecha (y la hora si es una rejilla horaria)
    const dia = D.celda.dataset.dia; let hora = "";
    if (D.celda.classList.contains("dcol")) { const r = D.celda.getBoundingClientRect(); const m = Math.max(0, Math.round(((D.y - D.dy + 4 - r.top) / HPX * 60) / 15) * 15) + H0 * 60; hora = p2(Math.min(23, Math.floor(m / 60))) + ":" + p2(m % 60); }
    else { const f = fd(c.inicio); hora = f && f.hora ? f.hora : ""; }
    c.inicio = dia + (hora ? " " + hora : ""); if (hora && !c.dur) c.dur = 60;
    D.slot.remove(); render(); guardar([c], "Fecha: " + diaCorto(dia) + (hora ? " · " + hora : "")); return;
  }
  const zona = D.slot.parentNode;
  if (!zona || !zona.dataset.drop) { D.slot.remove(); D.el.style.display = ""; return; }
  const idx = [...zona.children].filter(x => x.classList.contains("card") && x !== D.el || x === D.slot).indexOf(D.slot);
  D.slot.remove(); D.el.style.display = ""; moverA(c, zona.dataset.drop, idx);
}

/* ---------------- CALENDARIO ---------------- */
function eventos() { return visibles().filter(c => c.inicio).sort((a, b) => a.inicio.localeCompare(b.inicio)); }
function baseCal() {
  if (S.cal.dia) return S.cal.dia;
  const h0 = hoy(), ev = eventos(); const futuro = ev.find(c => c.inicio.slice(0, 10) >= h0);
  return S.cal.dia = (ev.some(c => c.inicio.slice(0, 7) === h0.slice(0, 7)) || !futuro) ? h0 : futuro.inicio.slice(0, 10);
}
function lunes(d) { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
function moverCal(k) {
  const d = fd(baseCal()).d, v = S.cal.vista;
  if (k === 0) S.cal.dia = hoy();
  else { if (v === "mes" || v === "agenda") d.setMonth(d.getMonth() + k, 1); else d.setDate(d.getDate() + k * (v === "semana" ? 7 : 1)); S.cal.dia = ymd(d); }
  render();
}
function vistaCalendario() {
  const estrecho = innerWidth < 600; if (estrecho && S.cal.vista === "semana") S.cal.vista = "dia";
  const v = S.cal.vista, base = fd(baseCal()).d;
  let titulo = MESES[base.getMonth()] + " " + base.getFullYear();
  if (v === "semana") { const a = lunes(base), b = new Date(a); b.setDate(a.getDate() + 6); titulo = a.getDate() + (a.getMonth() !== b.getMonth() ? " " + MESES[a.getMonth()].slice(0, 3) : "") + " – " + b.getDate() + " " + MESES[b.getMonth()].slice(0, 3) + " " + b.getFullYear(); }
  if (v === "dia") titulo = diaLargo(ymd(base)) + " " + base.getFullYear();
  if (v === "agenda") titulo = "Próximas fechas";
  titulo = titulo[0].toUpperCase() + titulo.slice(1);
  const bar = h("div", { class: "bar" },
    h("button", { class: "btn", onclick: () => moverCal(0) }, "Hoy"),
    v !== "agenda" ? h("div", { class: "seg" }, h("button", { "aria-label": "Anterior", onclick: () => moverCal(-1) }, "‹"), h("button", { "aria-label": "Siguiente", onclick: () => moverCal(1) }, "›")) : null,
    h("h1", null, titulo), h("span", { class: "sp" }),
    h("div", { class: "seg", role: "group", "aria-label": "Vista" }, [["dia", "Día"], ["semana", "Semana"], ["mes", "Mes"], ["agenda", "Agenda"]].filter(([k]) => !(estrecho && k === "semana")).map(([k, t]) => h("button", { "aria-pressed": v === k, onclick: () => { S.cal.vista = k; ls.set("calvista", k); render(); } }, t))),
    h("button", { class: "btn", onclick: e => popSuscribir(e.currentTarget) }, "Añadir a mi calendario"));
  const cal = v === "mes" ? calMes(base) : v === "agenda" ? calAgenda() : calHoras(v === "dia" ? [base] : Array.from({ length: 7 }, (_, i) => { const d = lunes(base); d.setDate(d.getDate() + i); return d; }));
  const sinFecha = visibles().filter(c => !c.inicio && c.sesion !== "Sin sesión" || !c.inicio && c.tipo === "Hito");
  const tray = puedeEditar() && v !== "agenda" ? h("aside", { class: "tray" }, h("header", null, h("div", { class: "label" }, "Sin fecha · " + sinFecha.length), h("p", null, "Arrastra una tarjeta a un día para ponerle fecha.")), h("div", { class: "cards" }, sinFecha.map(c => tarjeta(c, 0)))) : null;
  return h("div", { style: "display:contents" }, bar, h("div", { class: "calwrap" }, cal, tray));
}
function chipEv(c) {
  const f = fd(c.inicio);
  return h("button", { class: "ev" + (c.tipo === "Hito" ? " hito" : "") + (c.estado === "Entregado" ? " hecho" : ""), "data-n": c.n, "data-drag": c.n, title: c.titulo + (f.hora ? " · " + f.hora : "") + (/provisional/i.test(c.fecha) ? " (provisional)" : "") }, f.hora ? h("b", null, f.hora) : null, c.titulo);
}
function calMes(base) {
  const ev = eventos(), h0 = hoy(), ini = lunes(new Date(base.getFullYear(), base.getMonth(), 1)), celdas = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(ini); d.setDate(ini.getDate() + i); if (i >= 35 && d.getMonth() !== base.getMonth()) break;
    const dia = ymd(d), del = ev.filter(c => c.inicio.slice(0, 10) === dia), max = 3;
    celdas.push(h("div", { class: "cel" + (d.getMonth() !== base.getMonth() ? " fuera" : "") + (dia === h0 ? " hoy" : ""), "data-dia": dia },
      h("button", { class: "num", title: "Ver el día", onclick: () => { S.cal.dia = dia; S.cal.vista = "dia"; render(); } }, d.getDate()),
      del.slice(0, max).map(chipEv), del.length > max ? h("button", { class: "mas", onclick: () => { S.cal.dia = dia; S.cal.vista = "dia"; render(); } }, "+" + (del.length - max) + " más") : null));
  }
  return h("div", { class: "cal" }, h("div", { class: "dow" }, ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"].map(x => h("div", null, x))), h("div", { class: "mes" }, celdas));
}
function calHoras(dias) {
  const ev = eventos(), h0 = hoy(), cols = `56px repeat(${dias.length},minmax(0,1fr))`;
  const head = h("div", { class: "thead", style: "grid-template-columns:" + cols }, h("div", null),
    dias.map(d => { const dia = ymd(d), todo = ev.filter(c => c.inicio === dia);
      return h("div", { class: dia === h0 ? "td-hoy" : "", "data-dia": dia }, DIAS[d.getDay()] + " " + d.getDate(), todo.length ? h("div", { class: "allday" }, todo.map(chipEv)) : null); }));
  const horas = h("div", { class: "hcol" }, Array.from({ length: H1 - H0 }, (_, i) => h("div", { class: "hh" }, p2(H0 + i) + ":00")));
  const columnas = dias.map(d => {
    const dia = ymd(d), col = h("div", { class: "dcol" + (dia === h0 ? " hoy" : ""), "data-dia": dia, style: `height:${(H1 - H0) * HPX}px` });
    ev.filter(c => c.inicio.slice(0, 10) === dia && fd(c.inicio).min != null).forEach(c => {
      const m = fd(c.inicio).min, top = Math.max(0, (m - H0 * 60) / 60 * HPX), alto = Math.max(26, (c.dur || 60) / 60 * HPX - 2);
      col.append(h("button", { class: "tev" + (c.tipo === "Hito" ? " hito" : ""), "data-n": c.n, "data-drag": c.n, style: `top:${top}px;height:${alto}px` }, h("b", null, c.titulo), h("small", null, fd(c.inicio).hora + "–" + finDe(c) + (enMexico(c.inicio) ? " · México " + enMexico(c.inicio).replace(/^\S+\s/, "") : ""))));
    });
    if (dia === h0) { const m = ahoraMin(); if (m > H0 * 60 && m < H1 * 60) col.append(h("div", { class: "ahora", style: `top:${(m - H0 * 60) / 60 * HPX}px` })); }
    return col;
  });
  const grid = h("div", { class: "tgrid", style: "grid-template-columns:" + cols }, horas, columnas);
  requestAnimationFrame(() => { if (!grid.scrollTop) grid.scrollTop = 1 * HPX; });
  return h("div", { class: "cal" }, head, grid);
}
function calAgenda() {
  const h0 = hoy(), ev = eventos(), dias = [...new Set(ev.map(c => c.inicio.slice(0, 10)))];
  const sinCerrar = visibles().filter(c => !c.inicio && c.tipo === "Hito");
  const bloques = dias.map(dia => h("div", { class: "ag-dia" + (dia === h0 ? " hoy" : "") },
    h("h3", null, diaCorto(dia), h("small", null, dia < h0 ? "ya pasó" : dia === h0 ? "hoy" : "")),
    h("div", null, ev.filter(c => c.inicio.slice(0, 10) === dia).map(c => h("button", { class: "ag-it" + (c.tipo === "Hito" ? " hito" : ""), "data-n": c.n },
      h("span", { class: "t" }, fd(c.inicio).hora ? fd(c.inicio).hora + "–" + finDe(c) : "todo el día"),
      h("span", null, h("b", null, c.titulo), /provisional/i.test(c.fecha) ? h("span", { class: "muted" }, " · provisional") : null, c.sesion !== "Sin sesión" ? h("span", { class: "muted" }, " · Sesión " + c.sesion.slice(1)) : null))))));
  if (sinCerrar.length) bloques.push(h("div", { class: "ag-dia" }, h("h3", null, "Por cerrar", h("small", null, "fecha aún sin confirmar")),
    h("div", null, sinCerrar.map(c => h("button", { class: "ag-it hito", "data-n": c.n }, h("span", { class: "t" }, "—"), h("span", null, h("b", null, c.titulo), c.fecha ? h("span", { class: "muted" }, " · " + c.fecha) : null))))));
  if (!bloques.length) bloques.push(h("div", { class: "cargando" }, "Aún no hay fechas. Las sesiones se colocan aquí en cuanto el equipo las fija."));
  return h("div", { class: "cal" }, h("div", { class: "agenda" }, bloques));
}
function popSuscribir(btn) {
  const ics = PAGE + "data/calendario.ics", webcal = ics.replace(/^https:/, "webcal:");
  abrirPop(btn, h("div", null, h("h4", null, "Añadir a mi calendario"),
    h("p", null, "Las sesiones y entregas entran en tu calendario y se actualizan solas cuando cambian aquí. Horas de Madrid: tu calendario las pasa a tu hora."),
    h("div", { class: "sub" },
      h("a", { class: "btn full", href: "https://calendar.google.com/calendar/render?cid=" + encodeURIComponent(webcal), target: "_blank", rel: "noopener" }, "Google Calendar"),
      h("a", { class: "btn full", href: webcal }, "Apple Calendar u Outlook"),
      h("a", { class: "btn full", href: ics, download: "MIAWS_TEC.ics" }, "Descargar .ics"))));
}

/* ---------------- FICHA (el dorso de la tarjeta) ---------------- */
function abrirFicha(n) { S.ficha = n; pintarFicha(); if (location.hash !== "#tarjeta/" + n) history.pushState(null, "", "#tarjeta/" + n); }
function cerrarFicha() { if (!S.ficha) return; S.ficha = null; $("#ficha").hidden = true; $("#scrim").hidden = true; history.pushState(null, "", "#" + S.tab); document.body.style.overflow = ""; render(); }
function cambio(c, aviso) { guardar([c], aviso); pintarFicha(); render(); }
function pintarFicha() {
  const c = S.cards.find(x => x.n === S.ficha), box = $("#ficha"); if (!c) return cerrarFicha();
  const ed = puedeEditar(), y = box.scrollTop, g = GRUPOS.sesion;
  const misChecks = ls.get("chk-" + c.n, {});
  const hechos = c.check.filter((x, i) => ed ? x.ok : misChecks[i]).length;
  const titulo = h("h2", ed ? { contenteditable: "plaintext-only", spellcheck: "true", id: "ftitulo" } : { id: "ftitulo" }, c.titulo);
  if (ed) { titulo.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); titulo.blur(); } if (e.key === "Escape") { titulo.textContent = c.titulo; titulo.blur(); } });
    titulo.addEventListener("blur", () => { const t = titulo.textContent.trim(); if (t && t !== c.titulo) { c.titulo = t; cambio(c, "Título guardado"); } else titulo.textContent = c.titulo; }); }
  const hermanas = visibles().filter(x => x.sesion === c.sesion).sort(porOrden), paso = c.sesion !== "Sin sesión" ? hermanas.indexOf(c) + 1 : 0;
  const donde = (c.sesion === "Sin sesión" ? "En " + g.titulo(c.sesion) : "Sesión " + c.sesion.slice(1) + (paso ? " · paso " + paso + " de " + hermanas.length : "")) + (c.modulo !== "Transversal" ? " · " + c.modulo + " " + MODNAME[c.modulo] : "");
  const sel = (k, ops, val, f) => h("select", { "aria-label": k, onchange: e => f(e.target.value) }, ops.map(o => h("option", { value: Array.isArray(o) ? o[0] : o, selected: (Array.isArray(o) ? o[0] : o) === val }, Array.isArray(o) ? o[1] : o)));
  const campo = (k, ver, editar) => h("div", { class: "campo" }, h("span", { class: "label" }, k), ed && editar ? editar : h("div", { class: "v" }, ver));
  const f = fd(c.inicio);
  const fechaVer = f ? [diaLargo(f.dia) + (f.hora ? " · " + f.hora + "–" + finDe(c) : ""), h("small", null, f.hora ? "Madrid · México " + enMexico(c.inicio) : "todo el día")] : c.fecha || "Sin fecha";
  const inp = (type, val, f, extra) => h("input", { type, value: val, onchange: e => f(e.target.value), ...extra });
  const campos = h("div", { class: "campos" },
    campo("Estado", [h("i", { class: "dot e" + ESTADOS.indexOf(c.estado), style: "margin-right:6px" }), c.estado], sel("Estado", ESTADOS, c.estado, v => { c.estado = v; cambio(c, "Estado: " + v); })),
    campo("Sesión", c.sesion === "Sin sesión" ? "Sin sesión" : "Sesión " + c.sesion.slice(1), sel("Sesión", SESIONES.map(s => [s, s === "Sin sesión" ? "Sin sesión" : "Sesión " + s.slice(1)]), c.sesion, v => { c.sesion = v; c.orden = Math.max(0, ...S.cards.filter(x => x.sesion === v && x !== c).map(x => x.orden || 0)) + 1; cambio(c, "Movida"); })),
    campo("Módulo", c.modulo === "Transversal" ? "Transversal" : c.modulo + " " + MODNAME[c.modulo], sel("Módulo", MODULOS.map(m => [m[0], m[0] === "Transversal" ? m[0] : m[0] + " " + m[1]]), c.modulo, v => { c.modulo = v; cambio(c); })),
    campo("Fecha y hora", fechaVer, h("button", { class: "btn full fecha-b", onclick: e => popFecha(e.currentTarget, c) }, ico("reloj"), f ? diaCorto(f.dia) + (f.hora ? " · " + f.hora : "") : "Poner fecha")),
    ed ? campo("Duración (min)", "", inp("number", c.dur || "", v => { c.dur = Math.max(0, parseInt(v) || 0); cambio(c); }, { min: 0, step: 15, placeholder: "60" })) : null,
    campo("Responsable", c.resp || "Sin asignar", inp("text", c.resp, v => { c.resp = v.trim(); cambio(c); }, { placeholder: "Nombre" })),
    ed ? campo("Tipo", "", sel("Tipo", TIPOS, c.tipo, v => { c.tipo = v; cambio(c); })) : null,
    ed ? campo("Visible para alumnos desde", "", inp("date", c.visible ? c.visible.slice(0, 10) : "", v => { c.visible = v; cambio(c, v ? "Se publica el " + diaCorto(v) : "Visible ya"); })) : null);
  const descr = h("section", { class: "sec" }, h("h4", null, "Descripción"),
    ed ? textoEditable(c.resumen, "Añade una descripción: qué es, para quién, qué hay que hacer.", v => { c.resumen = v; cambio(c, "Descripción guardada"); }) : c.resumen ? h("div", { class: "desc" }, c.resumen) : h("p", { class: "muted" }, "Sin descripción."));
  const cubierta = c.portada;
  const pasos = h("section", { class: "sec" }, h("h4", null, "Paso a paso", h("span", { class: "sp" }), ed ? h("button", { class: "btn small", onclick: () => editarPasos(c, pasos) }, c.pasos.length ? "Editar pasos" : "Añadir pasos") : null),
    c.pasos.length ? h("ol", { class: "pasos" }, c.pasos.map((p, i) => h("li", null, h("h5", null, p.titulo), p.texto ? h("p", null, p.texto) : null, p.imgs.filter((u, j) => !(i === 0 && j === 0 && u === cubierta)).map(u => h("img", { src: src(u), alt: p.titulo, loading: "lazy" }))))) : h("p", { class: "muted" }, ed ? "Divide la tarjeta en pasos con su captura: así nadie se pierde." : "Sin pasos."));
  const chk = h("section", { class: "sec" }, h("h4", null, ed ? "Checklist" : "Tu lista", h("span", { class: "sp" })),
    c.check.length ? h("div", { class: "chk-bar" + (hechos === c.check.length ? " full" : "") }, h("span", null, Math.round(100 * hechos / c.check.length) + " %"), h("div", { class: "b" }, h("i", { style: `width:${100 * hechos / c.check.length}%` }))) : null,
    h("ul", { class: "chk" }, c.check.map((x, i) => { const ok = ed ? x.ok : !!misChecks[i];
      return h("li", { class: ok ? "ok" : "" }, h("input", { type: "checkbox", checked: ok, "aria-label": x.t, onchange: e => { if (ed) { x.ok = e.target.checked; cambio(c); } else { misChecks[i] = e.target.checked; ls.set("chk-" + c.n, misChecks); pintarFicha(); } } }), h("span", null, x.t),
        ed ? h("button", { class: "del", "aria-label": "Quitar", onclick: () => { c.check.splice(i, 1); cambio(c); } }, "✕") : null); })),
    ed ? (() => { const i = h("input", { type: "text", placeholder: "Añadir un elemento", "aria-label": "Añadir un elemento a la checklist" }); const add = () => { const t = i.value.trim(); if (!t) return; c.check.push({ t, ok: false }); cambio(c); setTimeout(() => { const n = $("#ficha .chk-add input"); n && n.focus(); }, 30); };
      i.addEventListener("keydown", e => { if (e.key === "Enter") add(); }); return h("div", { class: "chk-add" }, i, h("button", { class: "btn", onclick: add }, "Añadir")); })() : c.check.length ? h("p", { class: "chk-nota" }, "Marca lo que vas haciendo. Se guarda solo en este navegador.") : h("p", { class: "muted" }, "Sin lista."));
  const fotos = c.adj, adj = h("section", { class: "sec" }, h("h4", null, "Adjuntos", fotos.length ? h("span", { class: "muted", style: "font-weight:400" }, fotos.length) : null),
    fotos.length ? h("div", { class: "adj" }, fotos.map((a, i) => h("figure", null,
      esImagen(a.url) ? h("a", { class: "th", href: src(a.url), target: "_blank", rel: "noopener" }, h("img", { src: src(a.url), alt: a.nombre, loading: "lazy" })) : h("a", { class: "th file", href: src(a.url), target: "_blank", rel: "noopener" }, (a.nombre.split(".").pop() || "archivo").toUpperCase()),
      h("figcaption", null, h("span", { title: a.nombre }, a.nombre),
        ed && esImagen(a.url) && c.portada !== a.url ? h("button", { onclick: () => { c.portada = a.url; cambio(c, "Portada cambiada"); } }, "Portada") : null,
        ed && c.portada === a.url ? h("button", { onclick: () => { c.portada = ""; cambio(c, "Sin portada"); } }, "Quitar portada") : null,
        ed ? h("button", { "aria-label": "Quitar adjunto", onclick: () => { c.adj.splice(i, 1); if (c.portada === a.url) c.portada = ""; cambio(c, "Adjunto quitado"); } }, "✕") : null)))) : !ed ? h("p", { class: "muted" }, "Sin adjuntos.") : null,
    ed ? zonaSubida(c) : null);
  const ent = c.ent.length || ed ? h("section", { class: "sec" }, h("h4", null, "Entregables"), ed ? textoEditable(c.ent.map(e => "- " + e).join("\n"), "Un entregable por línea.", v => { c.ent = v.split("\n").map(l => l.replace(/^\s*[-*]\s*/, "").trim()).filter(Boolean); cambio(c, "Entregables guardados"); }, true) : h("ul", { class: "ent" }, c.ent.map(e => h("li", null, e)))) : null;
  // como en Trello: acciones en una fila bajo el título; detalles y conversación en la columna derecha
  const acciones = ed ? h("div", { class: "f-acc" },
    h("button", { class: "btn", onclick: e => popFecha(e.currentTarget, c) }, ico("reloj"), "Fecha"),
    h("button", { class: "btn", onclick: () => { const x = $("#ficha .chk-add input"); x && (x.scrollIntoView({ block: "center" }), x.focus()); } }, ico("chk"), "Checklist"),
    h("button", { class: "btn", onclick: () => { const z = $("#ficha .drop"); z && z.click(); } }, ico("clip"), "Adjunto"),
    h("button", { class: "btn", onclick: () => editarPasos(c, $("#ficha .sec-pasos")) }, ico("lista"), "Pasos"),
    h("button", { class: "btn", onclick: e => popMover(e.currentTarget, c) }, "Mover"),
    h("button", { class: "btn", onclick: () => copiar(c) }, "Copiar"),
    h("button", { class: "btn", onclick: () => { c.cerrada = !c.cerrada; guardar([c], c.cerrada ? "Archivada. Está en Filtrar › Archivadas." : "Restaurada"); cerrarFicha(); } }, c.cerrada ? "Restaurar" : "Archivar")) : null;
  const lado = h("aside", { class: "f-side" },
    h("span", { class: "label" }, "Detalles"), campos,
    h("span", { class: "label" }, "Conversación"),
    c.url && c.url !== "#" ? h("a", { class: "btn full", href: c.url + "#issuecomment-new", target: "_blank", rel: "noopener" }, ico("coment"), c.comentarios ? c.comentarios + (c.comentarios === 1 ? " comentario" : " comentarios") : "Comentar en GitHub") : h("span", { class: "muted", style: "font-size:12px" }, "Solo en este navegador"),
    c.actualizada ? h("span", { class: "muted", style: "font-size:12px;margin-top:6px" }, "Último cambio: " + new Date(c.actualizada).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) : null);
  pasos.classList.add("sec-pasos");
  const pill = ed ? h("button", { class: "pill", title: "Mover a otra sesión", onclick: e => popMover(e.currentTarget, c) }, c.sesion === "Sin sesión" ? "Módulos y material" : "Sesión " + c.sesion.slice(1), " ▾") : h("span", { class: "pill" }, c.sesion === "Sin sesión" ? "Módulos y material" : "Sesión " + c.sesion.slice(1));
  box.replaceChildren(...[
    c.portada ? h("div", { class: "f-cover" }, h("img", { src: src(c.portada), alt: "" })) : null,
    h("div", { class: "f-top" }, pill, paso ? h("span", { class: "label" }, "Paso " + paso + " de " + hermanas.length) : c.tipo === "Hito" ? h("span", { class: "label" }, "Hito") : null, h("span", { class: "sp" }), h("button", { class: "f-x", "aria-label": "Cerrar (Esc)", title: "Cerrar (Esc)", onclick: cerrarFicha }, "×")),
    h("header", { class: "f-head" }, h("div", { class: "tt big" + (hecha(c) ? " si" : "") }, h("button", { class: "done-c", "aria-pressed": hecha(c), title: ed ? "Marcar como entregada" : "Marcar como hecho", "aria-label": "Marcar como hecho", onclick: () => alternarHecha(c) }), titulo), c.modulo !== "Transversal" ? h("p", null, c.modulo + " · " + MODNAME[c.modulo]) : null, acciones),
    h("div", { class: "f-grid" }, h("div", { class: "f-main" }, descr, pasos, chk, adj, ent), lado)].filter(Boolean));
  box.hidden = false; $("#scrim").hidden = false; box.scrollTop = y;
  if (!box.contains(document.activeElement)) box.focus({ preventScroll: true });
}
function textoEditable(valor, vacio, guardarFn, lista) {
  const ver = h("div", { class: "desc editable", tabindex: 0, role: "button", title: "Clic para editar" }, valor || h("span", { class: "muted" }, vacio));
  const editar = () => {
    const ta = h("textarea", { class: "edit-area" }); ta.value = valor;
    const fin = guardarlo => { if (guardarlo && ta.value.trim() !== valor.trim()) guardarFn(ta.value.trim()); else wrap.replaceWith(ver); };
    ta.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); fin(false); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) fin(true); });
    const wrap = h("div", null, ta, h("div", { class: "acc" }, h("button", { class: "btn primary", onclick: () => fin(true) }, "Guardar"), h("button", { class: "btn ghost", onclick: () => fin(false) }, "Cancelar"), h("span", { class: "hint" }, lista ? "Un elemento por línea · Ctrl+Intro guarda" : "Ctrl+Intro guarda · Esc cancela")));
    ver.replaceWith(wrap); ta.focus();
  };
  ver.addEventListener("click", editar); ver.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); editar(); } });
  return ver;
}
function editarPasos(c, sec) {
  const ta = h("textarea", { class: "edit-area code" }); ta.value = pasosAMd(c.pasos) || "#### 1. Primer paso\nQué se hace y por qué.\n\n#### 2. Segundo paso\n";
  const subirAqui = async files => { for (const f of files) { try { const a = await subir(f); const pos = ta.selectionStart; ta.setRangeText(`\n![](${a.url})\n`, pos, pos, "end"); } catch (e) { toast(e.message, true); } } };
  ta.addEventListener("paste", e => { const fs = [...(e.clipboardData || {}).files || []]; if (fs.length) { e.preventDefault(); subirAqui(fs); } });
  ta.addEventListener("drop", e => { const fs = [...e.dataTransfer.files]; if (fs.length) { e.preventDefault(); e.stopPropagation(); subirAqui(fs); } });
  const fin = ok => { if (ok) { c.pasos = mdAPasos(ta.value); cambio(c, "Pasos guardados"); } else pintarFicha(); };
  ta.addEventListener("keydown", e => { if (e.key === "Escape") { e.stopPropagation(); fin(false); } if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) fin(true); });
  sec.replaceChildren(h("h4", null, "Paso a paso"), ta, h("div", { class: "acc" }, h("button", { class: "btn primary", onclick: () => fin(true) }, "Guardar pasos"), h("button", { class: "btn ghost", onclick: () => fin(false) }, "Cancelar"), h("span", { class: "hint" }, "Cada paso empieza con #### Título. Pega o suelta capturas donde quieras.")));
  ta.focus();
}
function zonaSubida(c) {
  const input = h("input", { type: "file", multiple: true, hidden: true });
  const estado = h("div", { class: "subiendo" });
  const z = h("div", { class: "drop", tabindex: 0, role: "button" }, "Suelta aquí archivos o capturas, pégalas con Ctrl+V o haz clic para elegirlas");
  const manejar = async files => {
    files = [...files]; if (!files.length) return;
    for (const [i, f] of files.entries()) {
      estado.textContent = "Subiendo " + (i + 1) + " de " + files.length + "…";
      try { const a = await subir(f); c.adj.push(a); if (!c.portada && esImagen(a.url)) c.portada = a.url; } catch (e) { toast("No se ha subido " + f.name + ": " + e.message, true); }
    }
    estado.textContent = ""; cambio(c, files.length === 1 ? "Adjunto subido" : files.length + " adjuntos subidos");
  };
  z.addEventListener("click", () => input.click()); z.addEventListener("keydown", e => { if (e.key === "Enter") input.click(); });
  input.addEventListener("change", () => manejar(input.files));
  ["dragenter", "dragover"].forEach(t => z.addEventListener(t, e => { e.preventDefault(); z.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => z.addEventListener(t, () => z.classList.remove("over")));
  z.addEventListener("drop", e => { e.preventDefault(); manejar(e.dataTransfer.files); });
  z._manejar = manejar;
  return h("div", null, z, input, estado);
}
async function copiar(c) {
  const n = nuevaTarjeta({ ...JSON.parse(JSON.stringify(c)), n: 0, url: "", titulo: c.titulo + " (copia)", orden: (c.orden || 0) + .5, comentarios: 0 });
  try { await crear(n); moverA(n, n[GRUPOS[S.agrupar].campo], visibles().filter(x => x[GRUPOS[S.agrupar].campo] === n[GRUPOS[S.agrupar].campo]).sort(porOrden).indexOf(c) + 1); abrirFicha(n.n); toast("Copiada"); } catch (e) { toast("No se ha copiado: " + e.message, true); }
}
function popFecha(btn, c) {   // como el selector de Trello: mes en miniatura, hora, duración, Guardar y Quitar
  const f = fd(c.inicio); let sel = f ? f.dia : hoy(); let ver = fd(sel).d; ver = new Date(ver.getFullYear(), ver.getMonth(), 1);
  const hora = h("input", { type: "time", value: f && f.hora ? f.hora : "10:00", step: 900, "aria-label": "Hora (Madrid)" });
  const todo = h("input", { type: "checkbox", checked: !!f && !f.hora, id: "fx-todo" });
  const dur = h("select", { "aria-label": "Duración" }, [30, 45, 60, 90, 120, 150, 180, 240].map(m => h("option", { value: m, selected: m === (c.dur || 60) }, m < 60 ? m + " min" : (m / 60) + " h")));
  const mex = h("div", { class: "muted", style: "font-size:12px;margin-top:6px" });
  const rej = h("div", { class: "mini-cal" }), cab = h("div", { class: "mini-cab" });
  const pintar = () => {
    cab.replaceChildren(h("button", { class: "btn ghost small", "aria-label": "Mes anterior", onclick: () => { ver.setMonth(ver.getMonth() - 1); pintar(); } }, "‹"), h("b", null, MESES[ver.getMonth()] + " " + ver.getFullYear()), h("button", { class: "btn ghost small", "aria-label": "Mes siguiente", onclick: () => { ver.setMonth(ver.getMonth() + 1); pintar(); } }, "›"));
    const ini = lunes(ver), dias = ["L", "M", "X", "J", "V", "S", "D"].map(x => h("span", { class: "dw" }, x)), h0 = hoy();
    for (let i = 0; i < 42; i++) { const d = new Date(ini); d.setDate(ini.getDate() + i); const k = ymd(d);
      dias.push(h("button", { class: (d.getMonth() !== ver.getMonth() ? "fuera " : "") + (k === sel ? "sel " : "") + (k === h0 ? "hoy" : ""), onclick: () => { sel = k; pintar(); } }, d.getDate())); }
    rej.replaceChildren(...dias); hora.disabled = dur.disabled = todo.checked;
    const s = sel + (todo.checked ? "" : " " + hora.value); mex.textContent = todo.checked ? diaLargo(sel) + " · todo el día" : diaLargo(sel) + " · " + hora.value + " en Madrid · " + enMexico(s) + " en Ciudad de México";
  };
  hora.addEventListener("input", pintar); todo.addEventListener("change", pintar); pintar();
  abrirPop(btn, h("div", null, h("h4", null, "Fecha"), cab, rej,
    h("div", { class: "fx-row" }, h("label", null, h("span", { class: "label" }, "Hora"), hora), h("label", null, h("span", { class: "label" }, "Duración"), dur)),
    h("label", { class: "fx-todo", for: "fx-todo" }, todo, " Todo el día (entregas)"), mex,
    h("div", { class: "fin" }, h("button", { class: "btn ghost", onclick: () => { c.inicio = ""; cerrarPop(); cambio(c, "Fecha quitada"); } }, "Quitar"),
      h("button", { class: "btn primary", onclick: () => { c.inicio = sel + (todo.checked ? "" : " " + hora.value); c.dur = todo.checked ? 0 : +dur.value; cerrarPop(); cambio(c, "Fecha: " + diaCorto(sel) + (todo.checked ? "" : " · " + hora.value)); } }, "Guardar"))));
}
function popMover(btn, c) {
  const ses = h("select", null, SESIONES.map(s => h("option", { value: s, selected: s === c.sesion }, s === "Sin sesión" ? "Módulos y material" : "Sesión " + s.slice(1))));
  const pos = h("select");
  const llenar = () => { const n = S.cards.filter(x => !x.cerrada && x.sesion === ses.value && x !== c).length; pos.replaceChildren(...Array.from({ length: n + 1 }, (_, i) => h("option", { value: i, selected: i === n }, String(i + 1)))); };
  ses.addEventListener("change", llenar); llenar();
  abrirPop(btn, h("div", null, h("h4", null, "Mover tarjeta"), h("span", { class: "label" }, "Lista"), ses, h("span", { class: "label" }, "Posición"), pos,
    h("div", { class: "fin" }, h("span"), h("button", { class: "btn primary", onclick: () => { const g = S.agrupar; S.agrupar = "sesion"; moverA(c, ses.value, +pos.value); S.agrupar = g; cerrarPop(); render(); pintarFicha(); } }, "Mover"))));
  $$("select", $("#pop")).forEach(s => s.style.cssText = "width:100%;border:1px solid var(--ui-hair);background:var(--ui-surface);padding:6px;font-weight:700");
}

/* ---------------- GUÍA ---------------- */
function vistaGuia() {
  const t = S.guia, cambiar = k => { S.guia = k; ls.set("guia", k); render(); };
  const mini = h("div", { class: "mini", "aria-hidden": "true" },
    h("div", { class: "ml" }, h("b", null, "Sesión 1"), h("div", { class: "mc" }, h("i"), "Paso 1"), h("div", { class: "mc hole" }, "·"), h("div", { class: "mc" }, "Paso 3")),
    h("div", { class: "ml" }, h("b", null, "Sesión 2"), h("div", { class: "mc lift" }, h("i"), "Paso 2"), h("div", { class: "mc" }, "Paso 1")),
    h("div", { class: "ml" }, h("b", null, "Sesión 3"), h("div", { class: "mc" }, h("i"), "Paso 1")));
  const pg = (n, ti, tx) => h("div", { class: "pg" }, h("span", { class: "nn" }, p2(n)), h("h3", null, ti), h("p", { html: tx }));
  const alumnos = [
    pg(1, "Abre la sesión del día", "En <b>Tablero</b>, cada columna es una sesión. La de hoy lleva la marca <b>HOY</b> y se abre sola."),
    pg(2, "Sigue los pasos en orden", "Cada tarjeta es un paso: Paso 1, Paso 2… Ábrela para ver qué se hace, con sus capturas, y qué hay que entregar."),
    pg(3, "Marca lo que llevas", "En cada tarjeta, <b>Tu lista</b> se marca a medida que avanzas. Se guarda en tu navegador: nadie más lo ve."),
    pg(4, "Ten las fechas a mano", "En <b>Calendario</b> están las sesiones y las entregas, por día, semana o mes. <b>Añadir a mi calendario</b> las lleva a Google o Apple y se actualizan solas."),
    pg(5, "Busca y filtra", "Pulsa <kbd>/</kbd> para buscar. <b>Filtrar</b> deja solo un módulo, un estado o las entregas."),
    pg(6, "Pregunta", "¿Algo no está claro? Comenta en la tarjeta desde <b>En GitHub</b>, o pregúntalo en la sesión.")];
  const equipo = [
    pg(1, "Entra para editar", "Pulsa <b>Editar</b> y pega tu clave de GitHub (te explica cómo sacarla, una vez). Para probar sin miedo, <b>Modo prueba</b>: nada sale de tu navegador."),
    pg(2, "Crea en un segundo", "<b>+ Añadir tarjeta</b> al pie de cada columna, o pulsa <kbd>N</kbd>. Escribe el título, <kbd>Intro</kbd>, y ya puedes escribir la siguiente."),
    pg(3, "Arrastra para ordenar", "Coge una tarjeta y suéltala donde va: otra sesión, otro puesto. El número de paso se recalcula solo. En el móvil, mantén pulsado y arrastra. Con teclado, <kbd>,</kbd> y <kbd>.</kbd> la pasan de columna."),
    pg(4, "Adjunta sin pensar", "Abre la tarjeta y suelta archivos o pega una captura con <kbd>Ctrl</kbd>+<kbd>V</kbd>. La primera imagen se vuelve portada; cámbiala cuando quieras."),
    pg(5, "Divide en pasos", "En <b>Paso a paso</b>, cada paso empieza con <code>#### Título</code>, con su texto y su captura. Así nadie se pierde."),
    pg(6, "Programa lo que viene", "<b>Visible para alumnos desde</b> esconde la tarjeta hasta ese día: prepara la sesión 5 hoy y que aparezca el día que toca. Ponle <b>Fecha y hora</b> y entra en el calendario de todos."),
    pg(7, "Pon fecha arrastrando", "En <b>Calendario</b>, la columna <b>Sin fecha</b> guarda lo pendiente: arrástralo a un día. En semana o día, a la hora exacta."),
    pg(8, "Copia una sesión", "Abre un paso y pulsa <b>Copiar</b> o <b>Mover</b>. Lo archivado no se pierde: <b>Filtrar › Archivadas</b>.")];
  const atajos = [["N", "Nueva tarjeta"], ["/", "Buscar"], ["F", "Filtrar"], ["X", "Quitar filtros"], ["1 2 3", "Tablero, Calendario, Guía"], [", .", "Mover la tarjeta enfocada de columna"], ["Intro", "Abrir la tarjeta enfocada"], ["Esc", "Cerrar o cancelar"], ["← →", "Calendario: atrás y adelante"]];
  const mods = MODULOS.slice(1);
  return h("div", { class: "guia" }, h("div", { class: "g-in" },
    h("section", { class: "g-hero" },
      h("div", null, h("span", { class: "label" }, "MIAWS × TEC · Curso de enero"), h("h1", null, "Un día, una columna. Cada paso, una tarjeta."),
        h("p", null, "Aquí está todo el curso: qué se hace en cada sesión, en qué orden, con qué herramienta y qué se entrega. Ábrelo antes de la clase. Síguelo durante. Vuelve a él después."),
        h("p", { class: "muted" }, "Sin cuenta para mirar. Con el enlace basta.")),
      mini),
    h("div", { class: "g-tabs", role: "tablist" }, [["alumnos", "Para alumnos"], ["equipo", "Para el equipo"]].map(([k, x]) => h("button", { role: "tab", "aria-selected": t === k, onclick: () => cambiar(k) }, x))),
    h("div", { class: "pasosg " + (t === "alumnos" ? "c3" : "c4") }, t === "alumnos" ? alumnos : equipo),
    t === "equipo" ? h("div", null, h("h3", { style: "margin:28px 0 0;font-size:16px" }, "Atajos"), h("div", { class: "atajos" }, atajos.map(([k, x]) => h("div", null, h("span", null, k.split(" ").map(z => h("kbd", null, z)).reduce((a, b) => a.length ? [...a, " ", b] : [b], [])), h("span", null, x))))) : null,
    h("section", { class: "sobre" },
      h("span", { class: "label" }, "Qué es MIAWS"), h("h2", null, "MIAWS · Mindhub for Intelligent Artificial Worlds"),
      h("p", null, "Un título propio de la Universidad Politécnica de Madrid que pone la inteligencia artificial a trabajar dentro del proyecto de arquitectura. Online, en inglés, en directo y grabado. Diez módulos, de F00 a F09: del montaje del entorno a los flujos agénticos sobre una base de conocimiento propia."),
      h("p", null, "Este curso con el TEC toma piezas de ese programa. Lo que ves aquí es cómo trabajamos: herramientas reales, paso a paso, con un entregable al final."),
      h("div", { class: "modgrid" }, mods.map(([k, x]) => h("div", null, h("img", { src: `img/glifos/MIAWS_glifo_${k}_negro.svg`, alt: "" }), h("b", null, k), h("span", null, x)))),
      h("p", { style: "margin-top:18px" }, h("a", { href: "https://miaws.com", target: "_blank", rel: "noopener" }, "miaws.com")))));
}

/* ---------------- emergentes: filtros, entrar a editar ---------------- */
function abrirPop(btn, contenido) {
  cerrarPop(); const p = h("div", { class: "pop", id: "pop", role: "dialog" }, contenido); document.body.append(p);
  const r = btn.getBoundingClientRect(), w = p.offsetWidth; p.style.top = Math.min(r.bottom + 6, innerHeight - p.offsetHeight - 8) + "px"; p.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + "px";
  const f = p.querySelector("input,select,button"); f && f.focus();
  setTimeout(() => document.addEventListener("pointerdown", fuera, true), 0);
  function fuera(e) { if (!p.contains(e.target) && e.target !== btn) { cerrarPop(); } }
  p._fuera = fuera;
}
function cerrarPop() { const p = $("#pop"); if (p) { document.removeEventListener("pointerdown", p._fuera, true); p.remove(); } }
function popFiltros() {
  const F = S.filtro, tog = (set, v) => { set.has(v) ? set.delete(v) : set.add(v); render(); popFiltros(); };
  abrirPop($("#bfiltro"), h("div", null, h("h4", null, "Filtrar tarjetas"),
    h("span", { class: "label" }, "Módulo"), h("div", { class: "chips" }, MODULOS.map(([k]) => h("button", { "aria-pressed": F.mod.has(k), onclick: () => tog(F.mod, k) }, glifo(k), k === "Transversal" ? "Transversal" : k))),
    h("span", { class: "label" }, "Estado"), h("div", { class: "chips" }, ESTADOS.map(k => h("button", { "aria-pressed": F.estado.has(k), onclick: () => tog(F.estado, k) }, h("i", { class: "dot e" + ESTADOS.indexOf(k) }), k))),
    h("span", { class: "label" }, "Mostrar"), h("div", { class: "chips" },
      h("button", { "aria-pressed": F.hitos, onclick: () => { F.hitos = !F.hitos; render(); popFiltros(); } }, "Solo entregas e hitos"),
      puedeEditar() ? h("button", { "aria-pressed": F.archivadas, onclick: () => { F.archivadas = !F.archivadas; render(); popFiltros(); } }, "Archivadas") : null),
    h("div", { class: "fin" }, h("button", { class: "btn ghost", onclick: () => { limpiarFiltros(); popFiltros(); } }, "Quitar filtros (X)"), h("button", { class: "btn", onclick: cerrarPop }, "Hecho"))));
}
function limpiarFiltros() { S.filtro = { mod: new Set(), estado: new Set(), hitos: false, archivadas: false }; S.q = ""; $("#q").value = ""; render(); }
function popEditar() {
  if (S.modo !== "ver") {
    return abrirPop($("#bedit"), h("div", null, h("h4", null, S.modo === "prueba" ? "Modo prueba" : "Editando como @" + S.user),
      h("p", null, S.modo === "prueba" ? "Los cambios se quedan en este navegador." : "Tus cambios se guardan en el tablero al momento y los alumnos los ven en un minuto."),
      h("div", { class: "fin" }, h("span"), h("button", { class: "btn", onclick: () => { cerrarPop(); if (S.modo === "prueba") location.href = location.pathname + location.hash; else { salir(); cargar(); toast("Has salido del modo edición"); } } }, S.modo === "prueba" ? "Salir del modo prueba" : "Salir"))));
  }
  const tok = h("input", { type: "password", placeholder: "github_pat_…", autocomplete: "off", "aria-label": "Clave de GitHub" }), err = h("div", { class: "err" });
  const entrar = async () => {
    const t = tok.value.trim(); if (!t) return; err.textContent = "Comprobando…";
    try {
      S.token = t; const repo = await gh(""); if (!repo.permissions || !repo.permissions.push) throw new Error("Esa clave no tiene permiso de escritura en el tablero.");
      const u = await gh("/../../../user").catch(() => null);
      S.user = u && u.login || "admin"; S.modo = "editar"; ls.set("token", t); ls.set("user", S.user); cerrarPop(); toast("Puedes editar. Arrastra, crea y adjunta."); cargar();
    } catch (e) { S.token = ""; err.textContent = /401/.test(e.message) ? "Clave no válida." : e.message; }
  };
  tok.addEventListener("keydown", e => { if (e.key === "Enter") entrar(); });
  abrirPop($("#bedit"), h("div", null, h("h4", null, "Editar el tablero"),
    h("p", null, "Para el equipo. Hace falta una cuenta de GitHub invitada al tablero y una clave, una sola vez:"),
    h("ol", null, h("li", { html: 'Abre <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">github.com › nueva clave</a>.' }),
      h("li", { html: "Repositorio: solo <b>tec-miaws-tablero</b>. Permisos: <b>Issues</b> y <b>Contents</b> en lectura y escritura." }),
      h("li", null, "Genera la clave y pégala aquí. Se queda en este navegador.")),
    tok, err,
    h("div", { class: "fin" }, h("a", { class: "btn ghost", href: "?prueba" + location.hash }, "Modo prueba"), h("button", { class: "btn primary", onclick: entrar }, "Entrar"))));
}
function salir() { S.token = ""; S.user = ""; S.modo = "ver"; ls.set("token", ""); ls.set("user", ""); }

/* ---------------- arranque, rutas y teclado ---------------- */
function ruta() {
  const m = location.hash.match(/^#tarjeta\/(\d+)/);
  if (m) { S.ficha = +m[1]; if (S.cargado) pintarFicha(); return; }
  const t = location.hash.slice(1); if (["tablero", "calendario", "guia"].includes(t)) S.tab = t;
  if (S.ficha) { S.ficha = null; $("#ficha").hidden = true; $("#scrim").hidden = true; }
  render();
}
function irA(t) { S.tab = t; ls.set("tabv", t); history.pushState(null, "", "#" + t); cerrarPop(); render(); }
function init() {
  S.tab = ["tablero", "calendario", "guia"].includes(location.hash.slice(1)) ? location.hash.slice(1) : ls.get("tabv", "tablero");
  $$(".tabs button").forEach(b => b.addEventListener("click", () => irA(b.dataset.tab)));
  $("#bfiltro").addEventListener("click", () => $("#pop") ? cerrarPop() : popFiltros());
  $("#bedit").addEventListener("click", () => $("#pop") ? cerrarPop() : popEditar());
  $("#bnueva").addEventListener("click", () => { if (S.tab !== "tablero") irA("tablero"); const v = S.agrupar === "sesion" ? (SESIONES.slice(1).find(s => $$(".list.hoy").some(l => l.dataset.grupo === s)) || "S1") : GRUPOS[S.agrupar].valores[0]; abrirCompositor(v); });
  $("#btema").addEventListener("click", () => { const d = document.documentElement, oscuro = d.dataset.theme ? d.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; d.dataset.theme = oscuro ? "light" : "dark"; try { localStorage.setItem("tab-tema", d.dataset.theme); } catch (e) {} });
  $("#q").addEventListener("input", e => { S.q = e.target.value; render(); });
  $("#scrim").addEventListener("click", cerrarFicha);
  $("#vista").addEventListener("click", e => {
    if (Date.now() - ultimoArrastre < 250) return;
    const hc = e.target.closest("[data-hecho]"); if (hc) { e.stopPropagation(); const c = S.cards.find(x => x.n === +hc.dataset.hecho); c && alternarHecha(c); return; }
    const t = e.target.closest("[data-n]"); if (t && !e.target.closest(".lf,.lm")) abrirFicha(+t.dataset.n);
  });
  document.addEventListener("paste", e => { if (!S.ficha || !puedeEditar() || e.target.closest("textarea,input")) return; const fs = [...(e.clipboardData || {}).files || []]; const z = $("#ficha .drop"); if (fs.length && z) { e.preventDefault(); z._manejar(fs); } });
  document.addEventListener("keydown", e => {
    const enCampo = e.target.closest("input,textarea,select,[contenteditable]");
    if (e.key === "Escape") { if ($("#pop")) return cerrarPop(); if (S.ficha && !enCampo) return cerrarFicha(); if (enCampo && e.target.id === "q") { e.target.blur(); } return; }
    if (enCampo || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === "/") { e.preventDefault(); const q = $("#q"); if (q.offsetParent) q.focus(); else popFiltros(); }
    else if (k === "f" && !S.ficha) { e.preventDefault(); popFiltros(); }
    else if (k === "x" && !S.ficha) limpiarFiltros();
    else if (k === "n" && puedeEditar() && !S.ficha) { e.preventDefault(); const sobre = document.querySelector(".list:hover"); if (S.tab !== "tablero") irA("tablero"); abrirCompositor(sobre ? sobre.dataset.grupo : (S.agrupar === "sesion" ? "S1" : GRUPOS[S.agrupar].valores[0])); }
    else if (["1", "2", "3"].includes(k) && !S.ficha) irA(["tablero", "calendario", "guia"][+k - 1]);
    else if (k === "enter" && e.target.closest(".card[data-n]")) abrirFicha(+e.target.closest(".card").dataset.n);
    else if ((k === "," || k === ".") && puedeEditar() && e.target.closest(".card[data-n]") && S.tab === "tablero") {
      const c = S.cards.find(x => x.n === +e.target.dataset.n), g = GRUPOS[S.agrupar], i = g.valores.indexOf(c[g.campo]) + (k === "," ? -1 : 1);
      if (i >= 0 && i < g.valores.length) { moverA(c, g.valores[i], 999); requestAnimationFrame(() => { const x = $(`.card[data-n="${c.n}"]`); x && x.focus(); }); }
    }
    else if (S.tab === "calendario" && !S.ficha && (k === "arrowleft" || k === "arrowright")) moverCal(k === "arrowleft" ? -1 : 1);
  });
  addEventListener("popstate", ruta);
  initArrastre();
  render(); cargar().then(() => { const m = location.hash.match(/^#tarjeta\/(\d+)/); if (m) abrirFicha(+m[1]); });
  setInterval(() => { if (document.visibilityState === "visible" && !pendientes && !ocupado() && !$("#pop")) cargar(true); }, S.modo === "editar" ? 30000 : 60000);
}
if (PRUEBA) window.__tablero = { parse, md };   // solo para comprobar en modo prueba
function estadoGuardado() { document.title = (pendientes ? "Guardando… · " : "") + "MIAWS × TEC · Tablero"; }
init();
})();
