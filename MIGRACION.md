# Panel general de fichas DOXUS · estructura y migración a Hostinger

## Qué hay hoy en GitHub (auditoría 16 dic 2026)

| Tipo | Dónde | Cómo funciona |
|---|---|---|
| Portal DOXUS (formato vigente) | `doxus-lab/OPEL-Xarea` | Portada con clave (`assets/acceso.js`), buscador que lee `fichas.json`, una carpeta por ficha en `fichas/<carpeta>/`. Cada ficha revisa la clave y, si no la hay, regresa a `../../?f=<carpeta>`. |
| Portales B2B en marca blanca (RPAT) | org `rpat-fichas`: `Sergio-R`, `Familia-Villa-Ugarte` (`primero` está vacío) | Misma estructura que el portal DOXUS con estilos `rpat.css`. |
| Panel de despacho FIDBACK | `fidback-lab/rpat` | Clave propia; lee `clientes.json` y el `fichas.json` de cada portal del despacho. |
| Fichas sueltas (formato anterior) | `doxus-lab/999_STUDIOM`, `RSP-Fid_Tizapan`, `SHELMALTA_dictamen`, `Resumen_IHG_BALI`, `Jgallo_ZendaSur`, `borboleta_mcp_vhcr`, `ZhZen_Gral` | Un solo `index.html` por repo con su propia clave escrita dentro del HTML. Sin `fichas.json`. |
| Otros sitios | `DOXUS-` (sitio web), `001-Presentacion`, `Fichas_OPEL_doxus`, `PLD-R2026`, `doxus-cloud` | Páginas internas o públicas, no son fichas de cliente. |
| Marcas | `doxus-lab/marcas-b2b` (privado) | Logos DOXUS, FIDBACK y despachos. |

Todos los sitios están publicados con GitHub Pages desde `main` / raíz.

## Cómo funciona este panel

- `registro.json` es la fuente única: portales DOXUS, despachos FIDBACK y fichas sueltas.
- Los portales y paneles se leen **en vivo**: una ficha nueva en un `fichas.json`, o un cliente nuevo en el `clientes.json` de un despacho, aparece sola aquí.
- Solo hay que tocar `registro.json` al crear un **portal DOXUS nuevo**, un **despacho FIDBACK nuevo** o una ficha suelta.
- `assets/acceso.js` es el único lugar de la clave del panel.

## Qué necesita la migración a Hostinger

1. **Una carpeta por sitio** en el hosting, por ejemplo:
   ```
   /panel/                 ← este repo
   /clientes/xarea/        ← OPEL-Xarea
   /fidback/rpat/          ← fidback-lab/rpat
   /fidback/rpat/sergio-r/ ← rpat-fichas/Sergio-R
   ```
   Todos los portales ya usan rutas relativas, así que se copian tal cual.
2. **Cambiar las direcciones absolutas** de `registro.json` y de `clientes.json` (hoy `https://…github.io/…`) por rutas del nuevo dominio (`/clientes/xarea/`). Es el único cambio de contenido.
3. **Pasar las fichas sueltas al formato de portal** (carpeta en `fichas/` + entrada en `fichas.json` del cliente) y quitar la clave escrita en cada HTML. Así todo queda con una sola regla de acceso.
4. **Acceso real en el servidor**: quitar la línea de `acceso.js` de cada página y proteger las carpetas con inicio de sesión (PHP o el gestor de Hostinger + lista de correos autorizados por cliente; el panel general solo para DOXUS). Las claves actuales son públicas en GitHub y no son seguridad real.
5. **Fuentes**: hoy se cargan de Google Fonts (funciona en cualquier hosting); si se quiere independencia total, descargar Inter a `assets/`.
6. **Después de migrar**: dejar en cada repo de GitHub una página que redirija al nuevo enlace y hacer los repos privados (borrar no saca nada del historial).

## Organizar fichas por cliente (sin tocar código)

En el panel, botón **Organizar fichas**: arrastre una ficha a otro cliente (o use «Mover a…» en celular), renombre clientes o cree uno nuevo. Los cambios se ven al instante en ese navegador (borrador). **Guardar cambios → Publicar** los escribe directo en `registro.json` de GitHub.

- La primera vez en cada navegador se pega una llave de GitHub (token *fine-grained*, solo `doxus-lab/panel-fichas`, permiso *Contents: Read and write*). Se guarda en `localStorage` de ese navegador y se puede quitar desde la misma ventana.
- Si no hay llave, la ventana ofrece publicar a mano (copiar y pegar en GitHub, o descargar el archivo).
- La organización vive en `registro.json` → `agrupacion`: `asignaciones` (enlace de la ficha → cliente) y `grupos` (clientes creados a mano). Solo cambia cómo se agrupan en el panel; no mueve archivos ni cambia portales ni claves.
- Al publicar, el panel lee la versión más reciente de `registro.json` y solo reemplaza `agrupacion`, para no borrar otros cambios.

### Al migrar a Hostinger
En `assets/panel.js` cambiar `GUARDADO` a `{ tipo: 'servidor', url: 'api/guardar.php' }`. El panel enviará `{"agrupacion": …}` por POST; el PHP debe revisar que la sesión sea de un usuario autorizado de DOXUS, validar el JSON y escribir solo ese apartado en `registro.json`. Ya no se necesita llave de GitHub; revocar los tokens en GitHub → Settings → Personal access tokens.
