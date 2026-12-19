#!/usr/bin/env python3
"""Lee los issues del repo (las tarjetas) y escribe data/cards.json, que es lo que pinta la pagina.
Uso: python3 sync.py   (necesita gh con sesion, o GH_TOKEN en el entorno)."""
import json, os, re, subprocess, sys, datetime, pathlib

ROOT = pathlib.Path(__file__).parent
repo = os.environ.get("GITHUB_REPOSITORY") or "miawuniversal/tec-miaws-tablero"
raw = subprocess.check_output(["gh", "api", f"repos/{repo}/issues?state=all&per_page=100", "--paginate"], cwd=ROOT)
txt = raw.decode("utf-8")
issues = []
dec = json.JSONDecoder(); i = 0
while i < len(txt):                       # --paginate puede devolver varias listas seguidas
    while i < len(txt) and txt[i].isspace(): i += 1
    if i >= len(txt): break
    obj, i = dec.raw_decode(txt, i); issues += obj if isinstance(obj, list) else [obj]

def sections(body):
    out, cur = {}, None
    for line in (body or "").replace("\r", "").split("\n"):
        m = re.match(r"^###\s+(.+?)\s*$", line)
        if m: cur = m.group(1); out[cur] = []
        elif cur: out[cur].append(line)
    return {k: "\n".join(v).strip() for k, v in out.items() if "\n".join(v).strip() != "_No response_"}

IMG = re.compile(r"!\[[^\]]*\]\((\S+?)\)|<img[^>]+src=\"([^\"]+)\"")
def local(url):
    m = re.search(r"/img/([^/?#]+)", url)
    return "img/" + m.group(1) if m and repo.split("/")[1] in url else url
def imgs(t): return [local(a or b) for a, b in IMG.findall(t)]
def plain(t): return re.sub(r"\n{3,}", "\n\n", IMG.sub("", t)).strip()

cards = []
for it in issues:
    if "pull_request" in it: continue
    s = sections(it["body"])
    pasos = []
    for blk in re.split(r"(?m)^####\s+", s.get("Paso a paso", ""))[1:]:
        head, _, rest = blk.partition("\n")
        pasos.append({"titulo": head.strip(), "texto": plain(rest), "imgs": imgs(rest)})
    cover = (imgs(s.get("Portada", "")) or [None])[0]
    if pasos and cover and pasos[0]["imgs"][:1] == [cover]:   # la portada no se repite en el primer paso
        pasos[0]["imgs"] = pasos[0]["imgs"][1:]
    ent = [l.lstrip("-* ").strip() for l in s.get("Entregables", "").split("\n") if l.strip()]
    mod = s.get("Módulo", "Transversal")
    cards.append({
        "numero": it["number"], "url": it["html_url"], "titulo": re.sub(r"^\[Tarjeta\]\s*", "", it["title"]),
        "tipo": s.get("Tipo", "Tarjeta"), "modulo": mod.split(" ")[0] if mod.startswith("F") else "Transversal",
        "sesion": s.get("Sesión", "Sin sesión"), "estado": s.get("Estado", "Por preparar"),
        "responsable": s.get("Responsable", ""), "fecha": s.get("Fecha", ""),
        "resumen": plain(s.get("Resumen", "")), "portada": (imgs(s.get("Portada", "")) or [None])[0],
        "pasos": pasos, "entregables": ent, "cerrada": it["state"] == "closed",
        "comentarios": it["comments"], "actualizada": it["updated_at"]})
cards.sort(key=lambda c: c["numero"])
(ROOT / "data").mkdir(exist_ok=True)
(ROOT / "data" / "cards.json").write_text(json.dumps(
    {"generado": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "repo": repo, "cards": cards},
    ensure_ascii=False, indent=1), encoding="utf-8")
print("tarjetas:", len(cards))
