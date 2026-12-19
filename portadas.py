#!/usr/bin/env python3
"""Pone la portada de cada tarjeta de modulo F00-F09 (issues 5 a 14) con una captura de img/. Se ejecuto una vez."""
import subprocess
REPO = "miawuniversal/tec-miaws-tablero"
P = {"F00": "investigaciones", "F01": "edificio_3d_agentes", "F02": "herramientas_territorio", "F03": "captura_nube", "F04": "typology_bench",
     "F05": "puentes_termicos", "F06": "renders_foto", "F07": "swarm_normativa", "F08": "mosaico_vistas", "F09": "planta_os"}
for i, (k, n) in enumerate(P.items()):
    num = 5 + i
    body = subprocess.check_output(["gh", "issue", "view", str(num), "-R", REPO, "--json", "body", "-q", ".body"], text=True, encoding="utf-8")
    img = f"![](https://github.com/{REPO}/blob/main/img/portada_{k}_{n}.jpg?raw=true)"
    new = body.replace("### Portada\n\n_No response_", f"### Portada\n\n{img}")
    if new != body:
        subprocess.run(["gh", "issue", "edit", str(num), "-R", REPO, "-b", new], check=True)
        print(num, k, "ok")
