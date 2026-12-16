# Dashboard de Cobranza (Apps Script)

Copia del archivo `DashboardHTML.html` del proyecto de Apps Script **DashboardHTML** (ligado a la hoja de facturación).
El código del servidor (`Código.gs`) se queda en Apps Script y no se copia aquí.

- `DashboardHTML.html`: el archivo listo para pegar en Apps Script (logotipos incrustados en base64).
- `DashboardHTML.fuente.html`: el mismo archivo con marcadores `__LOGO_*__` en lugar de los logotipos, más fácil de leer.

Cambios (dic 2026):
- Logotipos DOXUS y COPARMEX incrustados (antes apuntaba a `logo.png`, que no existe en Apps Script).
- El PDF se genera con jsPDF + AutoTable: carta horizontal, tabla paginada que no corta filas, encabezados repetidos, total al final y "Página X de Y".
- Estilos `@media print` para imprimir desde el navegador sin controles ni cortes.
