# MIAWS × TEC · Tablero del curso de enero

Página: https://miawuniversal.github.io/tec-miaws-tablero/

Un tablero para seguir el curso: cada sesión es una columna, cada paso es una tarjeta. Tiene tres vistas: **Tablero** (por sesión, módulo o estado), **Calendario** (día, semana, mes y agenda) y **Guía** (para alumnos y para el equipo).

## Para mirar

Basta con el enlace. No hace falta cuenta. El calendario se puede añadir a Google, Apple u Outlook desde «Añadir a mi calendario»: se actualiza solo.

## Para editar (equipo)

1. Tener una cuenta de GitHub invitada a este repositorio.
2. Crear una clave en https://github.com/settings/personal-access-tokens/new: repositorio solo `tec-miaws-tablero`, permisos **Issues** y **Contents** en lectura y escritura.
3. En la página, botón **Editar**, pegar la clave. Se queda en ese navegador.

Desde ahí: arrastrar tarjetas, crear con **N** o «+ Añadir tarjeta», soltar o pegar capturas en la tarjeta, poner fecha, dividir en pasos, programar con «Visible para alumnos desde».

Para probar sin tocar nada: añade `?prueba` a la dirección. Los cambios se quedan en el navegador.

## Cómo funciona

- Cada tarjeta es un issue del repositorio, con sus campos como secciones (`### Sesión`, `### Inicio`…). También se puede crear desde el formulario de GitHub.
- `app.js` lee y escribe las tarjetas. En modo ver lee `data/issues.json`.
- `sync.py` regenera `data/issues.json` y `data/calendario.ics`. Lo lanza el Action `Sincronizar tablero` en cada cambio de un issue.
- Las capturas subidas desde la página van a `img/subidas/`.
- Estilo: `tokens.css` del design system de MIAWS. `app.css` solo usa sus nombres.
- Las horas se guardan en hora de Madrid; la página muestra también la de Ciudad de México.

Archivar una tarjeta la cierra (no se borra): se recupera en Filtrar › Archivadas.
