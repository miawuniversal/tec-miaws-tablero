#!/usr/bin/env python3
"""Lee los issues del repo (las tarjetas) y escribe:
  data/issues.json     lo que lee la página en modo ver (la página interpreta cada tarjeta con su app.js)
  data/calendario.ics  las tarjetas con «Inicio», para suscribirse desde Google, Apple u Outlook
Uso: python3 sync.py   (necesita gh con sesión, o GH_TOKEN en el entorno)."""
import json, os, re, subprocess, datetime, pathlib
from zoneinfo import ZoneInfo

ROOT = pathlib.Path(__file__).parent
repo = os.environ.get("GITHUB_REPOSITORY") or "miawuniversal/tec-miaws-tablero"
PAGE = "https://miawuniversal.github.io/tec-miaws-tablero/"
MADRID = ZoneInfo("Europe/Madrid")

raw = subprocess.check_output(["gh", "api", f"repos/{repo}/issues?state=all&per_page=100", "--paginate"], cwd=ROOT).decode("utf-8")
issues, dec, i = [], json.JSONDecoder(), 0
while i < len(raw):                       # --paginate puede devolver varias listas seguidas
    while i < len(raw) and raw[i].isspace(): i += 1
    if i >= len(raw): break
    obj, i = dec.raw_decode(raw, i); issues += obj if isinstance(obj, list) else [obj]
issues = [{k: it[k] for k in ("number", "title", "body", "state", "html_url", "comments", "updated_at")}
          for it in issues if "pull_request" not in it and it.get("state") == "open"]
issues.sort(key=lambda it: it["number"])
ahora = datetime.datetime.now(datetime.timezone.utc)
(ROOT / "data").mkdir(exist_ok=True)
(ROOT / "data" / "issues.json").write_text(json.dumps(
    {"generado": ahora.strftime("%Y-%m-%dT%H:%M:%SZ"), "repo": repo, "issues": issues}, ensure_ascii=False, indent=1), encoding="utf-8")

def secciones(body):
    out, cur = {}, None
    for line in (body or "").replace("\r", "").split("\n"):
        m = re.match(r"^###\s+(.+?)\s*$", line)
        if m: cur = m.group(1); out[cur] = []
        elif cur is not None: out[cur].append(line)
    return {k: ("\n".join(v).strip() if "\n".join(v).strip() != "_No response_" else "") for k, v in out.items()}

def esc(t): return re.sub(r"([,;\\])", r"\\\1", t).replace("\n", "\\n")
def plegar(linea):                         # líneas de 75 octetos como pide el estándar
    b, out = linea.encode("utf-8"), []
    while len(b) > 74:
        corte = 74
        while (b[corte] & 0xC0) == 0x80: corte -= 1
        out.append(b[:corte].decode("utf-8")); b = b" " + b[corte:]
    out.append(b.decode("utf-8")); return "\r\n".join(out)

ev = []
sello = ahora.strftime("%Y%m%dT%H%M%SZ")
for it in issues:
    if it["state"] != "open": continue
    s = secciones(it["body"])
    m = re.match(r"(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?", s.get("Inicio", ""))
    if not m: continue
    titulo = re.sub(r"^\[Tarjeta\]\s*", "", it["title"])
    if re.fullmatch(r"S\d", s.get("Sesión", "")): titulo = "Sesión " + s["Sesión"][1:] + " · " + titulo
    if "provisional" in s.get("Fecha", "").lower(): titulo += " (provisional)"
    y, mo, d = int(m[1]), int(m[2]), int(m[3])
    lineas = ["BEGIN:VEVENT", f"UID:tarjeta-{it['number']}@tec-miaws-tablero", f"DTSTAMP:{sello}"]
    if m[4]:
        ini = datetime.datetime(y, mo, d, int(m[4]), int(m[5]), tzinfo=MADRID)
        dur = int(s.get("Duración") or 60) if (s.get("Duración") or "").isdigit() else 60
        fin = ini + datetime.timedelta(minutes=dur)
        f = lambda t: t.astimezone(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        lineas += [f"DTSTART:{f(ini)}", f"DTEND:{f(fin)}"]
    else:
        dia = datetime.date(y, mo, d)
        lineas += [f"DTSTART;VALUE=DATE:{dia:%Y%m%d}", f"DTEND;VALUE=DATE:{dia + datetime.timedelta(days=1):%Y%m%d}"]
    resumen = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", s.get("Resumen", "")).strip()
    lineas += [f"SUMMARY:{esc(titulo)}", f"DESCRIPTION:{esc((resumen + chr(10) + chr(10) if resumen else '') + PAGE + '#tarjeta/' + str(it['number']))}",
               f"URL:{PAGE}#tarjeta/{it['number']}", "END:VEVENT"]
    ev += lineas
cal = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MIAWS//Tablero TEC//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
       "X-WR-CALNAME:MIAWS × TEC", "X-WR-TIMEZONE:Europe/Madrid", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H", *ev, "END:VCALENDAR"]
(ROOT / "data" / "calendario.ics").write_bytes(("\r\n".join(plegar(l) for l in cal) + "\r\n").encode("utf-8"))
print("tarjetas:", len(issues), "· en el calendario:", ev.count("BEGIN:VEVENT"))
