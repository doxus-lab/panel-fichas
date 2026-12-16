/* =========================================================
   DOXUS · Acceso al panel general (único lugar donde vive la clave)
   Portada: <script src="assets/acceso.js" data-pagina="portada"></script>
   Al migrar a la web propia (Hostinger + inicio de sesión), se quita esta
   línea y la revisión pasa al servidor.
   ========================================================= */
(function () {
    var CLAVE = 'DOXUS2026';                       // se compara sin distinguir mayúsculas
    var LLAVE_SESION = 'doxus_panel_fichas_acceso'; // dónde se recuerda el acceso en esta pestaña

    function tieneAcceso() {
        try { return sessionStorage.getItem(LLAVE_SESION) === 'true'; } catch (e) { return false; }
    }
    function guardarAcceso() {
        try { sessionStorage.setItem(LLAVE_SESION, 'true'); } catch (e) { /* sin almacenamiento */ }
    }
    document.addEventListener('DOMContentLoaded', function () {
        var pantalla = document.getElementById('lock-screen');
        var formulario = document.getElementById('lock-form');
        var campo = document.getElementById('lock-password');
        var error = document.getElementById('lock-error');
        if (!pantalla || !formulario) return;
        if (tieneAcceso()) { pantalla.classList.add('unlocked'); }
        else { setTimeout(function () { try { campo.focus(); } catch (e) {} }, 50); }
        formulario.addEventListener('submit', function (e) {
            e.preventDefault();
            if (campo.value.trim().toUpperCase() === CLAVE) {
                error.textContent = '';
                guardarAcceso();
                pantalla.classList.add('unlocked');
            } else {
                error.textContent = 'Clave incorrecta. Verifique la clave proporcionada.';
                campo.focus(); campo.select();
            }
        });
    });
})();
