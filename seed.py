#!/usr/bin/env python3
"""Siembra los issues iniciales (tarjetas). Se ejecuta una vez. Datos de modulos: SOURCE_OF_TRUTH.
Uso: python3 seed.py [--dry]"""
import json, pathlib, subprocess, sys
ROOT = pathlib.Path(__file__).parent
DRIVE = ROOT.parent.parent
REPO = "miawuniversal/tec-miaws-tablero"
RAW = f"https://github.com/{REPO}/blob/main/img/%s?raw=true"
sot = json.loads((DRIVE / "SOURCE_OF_TRUTH" / "miaws_source_of_truth.json").read_text(encoding="utf-8"))
def img(n): return f"![]({RAW % n})"
def body(tipo, modulo, sesion, estado, resp="", fecha="", resumen="", portada="", pasos="", ent=""):
    f = lambda k, v: f"### {k}\n\n{v if v else '_No response_'}\n"
    return "\n".join([f("Tipo", tipo), f("Módulo", modulo), f("Sesión", sesion), f("Estado", estado), f("Responsable", resp),
                      f("Fecha", fecha), f("Resumen", resumen), f("Portada", portada), f("Paso a paso", pasos), f("Entregables", ent)])
cards = []
# 1. Tarjeta modelo de paso a paso
cards.append(("[Tarjeta] Modelo de paso a paso: de la herramienta al entregable", body(
    "Tarjeta", "Transversal", "Sin sesión", "Listo para sesión", "Sergio del Castillo / Carlos Chacón", "",
    "Ejemplo del formato: una portada grande, pasos con su captura y un entregable al final. Las capturas son de herramientas MIAWS existentes. No es el programa del curso TEC, que aún no está decidido.",
    img("modelo_01_typology_bench.jpg"),
    f"""#### 1. Fija el caso
Misma luz y misma carga, nueve formas de resolverla. Se eligen apoyo, acero y canto de la cercha antes de mirar nada.
{img("modelo_01_typology_bench.jpg")}

#### 2. Lee el resultado, no solo el dibujo
Cada tipología con su masa por metro cuadrado, su coste y su CO2. El dibujo convence. La tabla decide.

#### 3. Del modelo a las mediciones
El mismo modelo alimenta la normativa, el pliego, las mediciones y el presupuesto. Datos de muestra, solo para enseñar el formato.
{img("modelo_02_planta_os_modelo.jpg")}

#### 4. Del modelo al detalle
Cambia un parámetro del proyecto y los cuatro detalles se regeneran con sus comprobaciones.
{img("modelo_03_planta_os_detalles.jpg")}

#### 5. Simula y decide
Isotermas, transmitancia y temperatura de la superficie más fría. Mueve un control y mira qué cambia.
{img("modelo_04_termico_balcon.jpg")}

#### 6. Anota el entregable
Una frase con la decisión, la captura que la prueba y el enlace a la herramienta.
""", "- Captura final de la herramienta con la decisión marcada\n- Frase de decisión (una línea)\n- Enlace a la herramienta")))
# 2. Orden del dia sesion 1 (plantilla)
cards.append(("[Tarjeta] Orden del día · Sesión 1 (plantilla)", body(
    "Orden del día", "Transversal", "S1", "Por preparar", "Por asignar", "Por confirmar (provisional)",
    "Plantilla para rellenar. Sin contenido del curso TEC hasta que se decida el programa: duplica esta tarjeta para cada sesión.",
    "", """#### 00:00 · Bienvenida y objetivo de la sesión
Qué se va a ver y qué se llevan al terminar. Una frase.

#### 00:00 · Demostración en vivo
La herramienta o el flujo del día, con su paso a paso. Adjunta aquí las capturas.

#### 00:00 · Ejercicio guiado
Qué hacen los estudiantes y cuánto tiempo tienen.

#### 00:00 · Cierre y entregable
Qué entregan, cuándo y a quién.

#### 00:00 · Hablar de MIAWS
Un minuto sobre el programa. Datos solo del Source of Truth.
""", "- Entregable de la sesión (por definir)")))
# 3. Hitos provisionales
cards.append(("[Tarjeta] Entrega 1 · actividad más elaborada", body(
    "Hito", "Transversal", "Sin sesión", "Por preparar", "Por asignar", "Después del 15 de enero 2027 (provisional)",
    "Primera entrega, una actividad más elaborada. Fecha provisional: se confirma con el TEC.", "", "", "- Por definir con el TEC")))
cards.append(("[Tarjeta] Entrega final", body(
    "Hito", "Transversal", "Sin sesión", "Por preparar", "Por asignar", "22 de enero 2027 (provisional)",
    "Entrega final del curso. Fecha provisional: se confirma con el TEC.", "", "", "- Por definir con el TEC")))
# 4. Una tarjeta por modulo
for m in sot["modulos"]:
    c = m["codigo"]
    coord = ", ".join(m.get("coordinacion") or [])
    cards.append((f"[Tarjeta] {c} {m['nombre']}", body(
        "Tarjeta", f"{c} {m['nombre']}", "Sin sesión", "Por preparar", coord, "",
        m["sintesis"]["es"] + " Qué se cubre en el curso TEC: por decidir.", "", "", "")))
if "--dry" in sys.argv:
    for t, b in cards: print(t)
    sys.exit()
for t, b in cards:
    out = subprocess.check_output(["gh", "issue", "create", "-R", REPO, "-t", t, "-b", b], text=True).strip()
    print(out)
