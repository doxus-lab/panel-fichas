/* =========================================================
   DOXUS · Panel general de fichas
   1. Lee registro.json (lista de portales, despachos y fichas sueltas).
   2. Lee en vivo el fichas.json de cada portal DOXUS y el clientes.json
      de cada panel FIDBACK (y de ahí, el fichas.json de cada portal B2B).
   3. Agrupa las fichas por cliente. La agrupación se puede cambiar en el
      modo «Organizar» y se guarda en registro.json → "agrupacion":
        "agrupacion": {
          "asignaciones": { "<enlace de la ficha>": "<nombre del cliente>" },
          "grupos": ["<cliente creado a mano, aunque esté vacío>"]
        }
      Una ficha sin asignación queda con su cliente de origen.
   ========================================================= */
(function () {
    var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    var GRUPOS = ['marca', 'cliente', 'tema', 'estatus', 'formato'];
    var BORRADOR = 'doxus_panel_agrupacion_borrador'; // cambios sin publicar (este navegador)

    /* Dónde se guarda la organización. Hoy: GitHub (con la llave de cada navegador).
       Al migrar a Hostinger: { tipo: 'servidor', url: 'api/guardar.php' } y la
       función guardarRegistro() usa ese camino; nada más del panel cambia. */
    var GUARDADO = { tipo: 'github', repo: 'doxus-lab/panel-fichas', rama: 'main', archivo: 'registro.json' };
    var LLAVE_TOKEN = 'doxus_panel_github_token';
    var $ = function (id) { return document.getElementById(id); };

    var registro = null;       // registro.json tal como se leyó
    var fichas = [];           // todas las fichas, con su cliente de origen
    var fuentes = [];          // portales y fichas sueltas (para enlaces y errores)
    var publicada = { asignaciones: {}, grupos: [] }; // agrupación publicada
    var agrup = { asignaciones: {}, grupos: [] };     // agrupación en uso (puede ser borrador)
    var clientes = [];         // grupos ya armados
    var marcaTop = '', editando = false;
    var sel = {}; GRUPOS.forEach(function (g) { sel[g] = []; });

    var lista = $('idx-lista'), cuenta = $('idx-count'), vacio = $('idx-empty'), q = $('idx-q'),
        orden = $('idx-orden'), layout = $('idx-layout'), panel = $('filtros-panel'), overlay = $('filtros-overlay');

    /* ---------- utilidades ---------- */
    function fechaCorta(iso) {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
        return m ? parseInt(m[3], 10) + ' ' + MESES[parseInt(m[2], 10) - 1] + ' ' + m[1] : (iso || '');
    }
    function norm(t) { return (t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    function claseEstatus(e) {
        var n = norm(e);
        if (n.indexOf('negociacion') !== -1 || n.indexOf('borrador') !== -1 || n.indexOf('pendiente') !== -1) return 'st-neg';
        if (n.indexOf('revision') !== -1 || n.indexOf('evaluacion') !== -1) return 'st-rev';
        return 'st-ok';
    }
    function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
    function barra(u) { return (u || '').replace(/\/?$/, '/'); }
    function leer(url) {
        return fetch(url + (url.indexOf('?') === -1 ? '?' : '&') + 'v=' + Date.now(), { cache: 'no-store' })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    }
    function dentroDe30(iso) { var d = Date.parse(iso || ''); return !isNaN(d) && (Date.now() - d) / 86400000 <= 30; }
    function chipMarca(marca, despacho) {
        if (marca === 'FIDBACK') return el('span', 'chip chip-fidback', 'FIDBACK · ' + (despacho || ''));
        return el('span', 'chip chip-doxus', 'DOXUS');
    }
    function copia(o) { return JSON.parse(JSON.stringify(o)); }
    function limpiaAgrup(a) {
        a = a || {};
        return { asignaciones: a.asignaciones || {}, grupos: (a.grupos || []).slice() };
    }
    function mismaAgrup(a, b) { return JSON.stringify(ordenada(a)) === JSON.stringify(ordenada(b)); }
    function ordenada(a) {
        var r = { asignaciones: {}, grupos: a.grupos.slice().sort() };
        Object.keys(a.asignaciones).sort().forEach(function (k) { r.asignaciones[k] = a.asignaciones[k]; });
        return r;
    }

    /* ---------- agrupación ---------- */
    function clienteDe(fi) { return agrup.asignaciones[fi.id] || fi.clienteOrigen; }

    function armarClientes() {
        var mapa = {};
        function grupo(nombre) {
            if (!mapa[nombre]) mapa[nombre] = { cliente: nombre, fichas: [], portales: {}, marcas: {} };
            return mapa[nombre];
        }
        fichas.forEach(function (fi) {
            fi.cliente = clienteDe(fi);
            var g = grupo(fi.cliente);
            g.fichas.push(fi);
            g.marcas[fi.marca + '|' + (fi.despacho || '')] = true;
            if (fi.formato === 'Portal') g.portales[fi.portal] = { url: fi.portal, nombre: fi.clienteOrigen, panel: fi.panel, despacho: fi.despacho };
        });
        // portales que no se pudieron leer: se muestran con aviso
        fuentes.forEach(function (f) {
            if (!f.error) return;
            var g = grupo(f.cliente); g.error = true;
            g.marcas[f.marca + '|' + (f.despacho || '')] = true;
            g.portales[f.url] = { url: f.url, nombre: f.cliente, panel: f.panel, despacho: f.despacho };
        });
        // clientes creados a mano (pueden estar vacíos)
        agrup.grupos.forEach(function (n) { grupo(n).manual = true; });
        clientes = Object.keys(mapa).map(function (k) {
            var g = mapa[k];
            g.ultima = g.fichas.reduce(function (m, fi) { return (fi.fecha || '') > m ? fi.fecha : m; }, '');
            g.listaMarcas = Object.keys(g.marcas).map(function (x) { var p = x.split('|'); return { marca: p[0], despacho: p[1] }; });
            return g;
        });
        // un cliente vacío que no se creó a mano desaparece solo
        clientes = clientes.filter(function (g) { return g.fichas.length || g.manual || g.error; });
    }
    function tieneMarca(g, m) { return !m || g.listaMarcas.some(function (x) { return x.marca === m; }); }

    function moverFicha(id, destino) {
        var fi = fichas.filter(function (f) { return f.id === id; })[0];
        if (!fi || !destino) return;
        if (destino === fi.clienteOrigen) delete agrup.asignaciones[id]; else agrup.asignaciones[id] = destino;
        cambio();
    }
    function renombrar(viejo, nuevo) {
        nuevo = (nuevo || '').trim();
        if (!nuevo || nuevo === viejo) return;
        fichas.forEach(function (fi) { if (clienteDe(fi) === viejo) moverFichaSinPintar(fi, nuevo); });
        agrup.grupos = agrup.grupos.map(function (n) { return n === viejo ? nuevo : n; });
        cambio();
    }
    function moverFichaSinPintar(fi, destino) {
        if (destino === fi.clienteOrigen) delete agrup.asignaciones[fi.id]; else agrup.asignaciones[fi.id] = destino;
    }
    function nuevoGrupo() {
        var base = 'Nuevo cliente', n = base, i = 2;
        var existe = function (x) { return clientes.some(function (g) { return g.cliente === x; }); };
        while (existe(n)) n = base + ' ' + (i++);
        agrup.grupos.push(n);
        cambio(n);
    }
    function quitarGrupo(nombre) {
        agrup.grupos = agrup.grupos.filter(function (n) { return n !== nombre; });
        cambio();
    }
    function cambio(enfocar) {
        agrup.grupos = agrup.grupos.filter(function (n, i, arr) { return arr.indexOf(n) === i; });
        try {
            if (mismaAgrup(agrup, publicada)) localStorage.removeItem(BORRADOR);
            else localStorage.setItem(BORRADOR, JSON.stringify(agrup));
        } catch (e) {}
        todo(enfocar);
    }
    function hayPendientes() { return !mismaAgrup(agrup, publicada); }

    /* ---------- tarjetas de clientes ---------- */
    function pintarClientes(enfocar) {
        var box = $('pg-clientes'); box.innerHTML = '';
        box.classList.toggle('editando', editando);
        var vis = clientes.filter(function (g) { return editando || tieneMarca(g, marcaTop); });
        vis.sort(function (a, b) {
            if (editando) return a.cliente.localeCompare(b.cliente, 'es');
            return (b.ultima || '').localeCompare(a.ultima || '');
        });
        var nombres = clientes.map(function (g) { return g.cliente; }).sort(function (a, b) { return a.localeCompare(b, 'es'); });

        vis.forEach(function (g) {
            var card = el('article', 'pg-cli');
            card.setAttribute('data-cliente', g.cliente);
            var top = el('div', 'pg-cli-top');
            g.listaMarcas.forEach(function (m) { top.appendChild(chipMarca(m.marca, m.despacho)); });
            if (!g.listaMarcas.length) top.appendChild(el('span', 'chip chip-suelta', 'Sin fichas'));
            if (g.fichas.length && g.fichas.every(function (fi) { return fi.formato === 'Ficha suelta'; })) top.appendChild(el('span', 'chip chip-suelta', 'Ficha suelta'));
            card.appendChild(top);

            if (editando) {
                var inp = el('input', 'org-nombre'); inp.value = g.cliente; inp.setAttribute('aria-label', 'Nombre del cliente');
                inp.addEventListener('change', function () { renombrar(g.cliente, inp.value); });
                inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') inp.blur(); });
                card.appendChild(inp);
                if (enfocar === g.cliente) setTimeout(function () { inp.focus(); inp.select(); }, 30);
            } else {
                card.appendChild(el('div', 'pg-cli-nombre', g.cliente));
            }
            var n = g.fichas.length;
            card.appendChild(el('div', 'pg-cli-meta', n + (n === 1 ? ' ficha' : ' fichas') + (g.ultima ? ' · última: ' + fechaCorta(g.ultima) : '')));
            if (g.error) card.appendChild(el('div', 'pg-error', 'No se pudo leer la lista de fichas de un portal.'));

            var orden = g.fichas.slice().sort(function (a, b) { return (b.fecha || '').localeCompare(a.fecha || ''); });
            if (editando) {
                var ul = el('ul', 'org-fichas');
                orden.forEach(function (fi) {
                    var li = el('li', 'org-ficha'); li.draggable = true; li.setAttribute('data-id', fi.id);
                    li.appendChild(el('span', 'org-asa', '⋮⋮'));
                    var txt = el('span', 'org-ficha-txt');
                    txt.appendChild(el('b', null, fi.titulo));
                    txt.appendChild(el('small', null, (fi.clienteOrigen !== g.cliente ? 'Origen: ' + fi.clienteOrigen + ' · ' : '') + fechaCorta(fi.fecha)));
                    li.appendChild(txt);
                    var s = el('select', 'org-mover'); s.setAttribute('aria-label', 'Mover ficha a otro cliente');
                    s.appendChild(el('option', null, 'Mover a…')).value = '';
                    nombres.forEach(function (nm) { if (nm !== g.cliente) { var o = el('option', null, nm); o.value = nm; s.appendChild(o); } });
                    s.addEventListener('change', function () { moverFicha(fi.id, s.value); });
                    li.appendChild(s);
                    li.addEventListener('dragstart', function (e) { e.dataTransfer.setData('text/plain', fi.id); e.dataTransfer.effectAllowed = 'move'; li.classList.add('arrastrando'); });
                    li.addEventListener('dragend', function () { li.classList.remove('arrastrando'); });
                    ul.appendChild(li);
                });
                if (!n) ul.appendChild(el('li', 'org-vacio', 'Arrastre fichas aquí'));
                card.appendChild(ul);
                card.addEventListener('dragover', function (e) { e.preventDefault(); card.classList.add('destino'); });
                card.addEventListener('dragleave', function (e) { if (!card.contains(e.relatedTarget)) card.classList.remove('destino'); });
                card.addEventListener('drop', function (e) { e.preventDefault(); card.classList.remove('destino'); moverFicha(e.dataTransfer.getData('text/plain'), g.cliente); });
                if (!n && g.manual) {
                    var del = el('button', 'org-link', 'Quitar este cliente'); del.type = 'button';
                    del.addEventListener('click', function () { quitarGrupo(g.cliente); });
                    card.appendChild(del);
                }
            } else {
                if (n) {
                    var ul2 = el('ul', 'pg-cli-fichas');
                    orden.slice(0, 5).forEach(function (fi) {
                        var li2 = el('li'); var a = el('a', null, fi.titulo); a.href = fi.url; li2.appendChild(a); ul2.appendChild(li2);
                    });
                    if (n > 5) ul2.appendChild(el('li', 'pg-mas', '+ ' + (n - 5) + ' más en el buscador'));
                    card.appendChild(ul2);
                }
                var acc = el('div', 'pg-cli-acciones');
                var portales = Object.keys(g.portales).map(function (k) { return g.portales[k]; });
                portales.forEach(function (p) {
                    var a = el('a', null, portales.length > 1 ? 'Portal ' + p.nombre + ' →' : 'Abrir portal →'); a.href = p.url; acc.appendChild(a);
                });
                if (!portales.length && n === 1) { var a1 = el('a', null, 'Ver ficha →'); a1.href = g.fichas[0].url; acc.appendChild(a1); }
                var paneles = {};
                portales.forEach(function (p) { if (p.panel) paneles[p.panel] = p.despacho; });
                Object.keys(paneles).forEach(function (u) { var b = el('a', 'sec', 'Panel ' + paneles[u] + ' →'); b.href = u; acc.appendChild(b); });
                card.appendChild(acc);
            }
            box.appendChild(card);
        });
        var cuentaM = function (m) { return clientes.filter(function (g) { return g.fichas.length && tieneMarca(g, m); }).length; };
        $('n-todas').textContent = cuentaM(''); $('n-doxus').textContent = cuentaM('DOXUS'); $('n-fidback').textContent = cuentaM('FIDBACK');
        var pend = $('org-pendiente');
        pend.textContent = hayPendientes() ? 'Hay cambios sin publicar.' : '';
        $('btn-descartar').disabled = !hayPendientes();
        $('btn-organizar').textContent = hayPendientes() && !editando ? 'Organizar fichas · cambios sin publicar' : 'Organizar fichas';
    }

    /* ---------- buscador ---------- */
    function item(fi) {
        var c = el('article', 'idx-item');
        var izq = el('div');
        var tag = el('div', 'idx-tag');
        tag.appendChild(chipMarca(fi.marca, fi.despacho));
        tag.appendChild(document.createTextNode(' ' + [fi.cliente, fi.tema, fi.lugar].filter(Boolean).join(' · ')));
        izq.appendChild(tag);
        izq.appendChild(el('h3', 'idx-title', fi.titulo));
        if (fi.descripcion) izq.appendChild(el('p', 'idx-desc', fi.descripcion));
        var meta = el('div', 'idx-meta');
        var f = el('span'); f.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#5a6275" stroke-width="2.2" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>'; f.appendChild(document.createTextNode(fechaCorta(fi.fecha)));
        meta.appendChild(f);
        if (fi.estatus) meta.appendChild(el('span', 'status-pill ' + claseEstatus(fi.estatus), fi.estatus));
        if (fi.formato === 'Ficha suelta') meta.appendChild(el('span', 'chip chip-suelta', 'Ficha suelta'));
        izq.appendChild(meta);
        c.appendChild(izq);
        var a = el('a', 'idx-go', 'Ver ficha →'); a.href = fi.url; c.appendChild(a);
        return c;
    }
    function opciones(grupo) {
        var cont = {};
        fichas.forEach(function (fi) { var v = fi[grupo]; if (v) cont[v] = (cont[v] || 0) + 1; });
        sel[grupo] = sel[grupo].filter(function (v) { return cont[v]; });
        var box = $('f-' + grupo); box.innerHTML = '';
        Object.keys(cont).sort(function (a, b) { return a.localeCompare(b, 'es'); }).forEach(function (v) {
            var lab = el('label', 'filtro-op'); var s = el('span');
            var inp = el('input'); inp.type = 'checkbox'; inp.value = v; inp.checked = sel[grupo].indexOf(v) !== -1;
            inp.addEventListener('change', function () {
                if (inp.checked) sel[grupo].push(v); else sel[grupo] = sel[grupo].filter(function (x) { return x !== v; });
                pintar();
            });
            s.appendChild(inp); s.appendChild(document.createTextNode(v));
            lab.appendChild(s); lab.appendChild(el('i', null, String(cont[v])));
            box.appendChild(lab);
        });
    }
    function nFiltros() { return GRUPOS.reduce(function (s, g) { return s + sel[g].length; }, 0); }
    function pintar() {
        var t = norm(q.value.trim());
        var res = fichas.filter(function (fi) {
            if (marcaTop && fi.marca !== marcaTop) return false;
            for (var i = 0; i < GRUPOS.length; i++) { var g = GRUPOS[i]; if (sel[g].length && sel[g].indexOf(fi[g]) === -1) return false; }
            if (!t) return true;
            return norm([fi.cliente, fi.clienteOrigen, fi.despacho, fi.marca, fi.titulo, fi.descripcion, fi.tema, fi.lugar, fi.estatus, fi.etiqueta, (fi.palabras || []).join(' ')].join(' ')).indexOf(t) !== -1;
        });
        var o = orden.value;
        res.sort(function (a, b) {
            if (o === 'titulo') return a.titulo.localeCompare(b.titulo, 'es');
            if (o === 'cliente') return a.cliente.localeCompare(b.cliente, 'es') || (b.fecha || '').localeCompare(a.fecha || '');
            if (o === 'antigua') return (a.fecha || '').localeCompare(b.fecha || '');
            return (b.fecha || '').localeCompare(a.fecha || '');
        });
        lista.innerHTML = '';
        res.forEach(function (fi) { lista.appendChild(item(fi)); });
        var total = fichas.filter(function (fi) { return !marcaTop || fi.marca === marcaTop; }).length;
        var n = nFiltros();
        cuenta.textContent = res.length + ' de ' + total + (total === 1 ? ' ficha' : ' fichas') + (n ? ' · ' + n + (n === 1 ? ' filtro activo' : ' filtros activos') : '');
        vacio.style.display = res.length ? 'none' : 'block';
        $('n-filtros').textContent = n ? String(n) : ''; $('n-filtros-movil').textContent = n ? String(n) : '';
    }
    function limpiarFiltros() { GRUPOS.forEach(function (g) { sel[g] = []; }); GRUPOS.forEach(opciones); pintar(); }

    function kpis() {
        var conFichas = clientes.filter(function (g) { return g.fichas.length; });
        var nDox = conFichas.filter(function (g) { return tieneMarca(g, 'DOXUS'); }).length;
        var nFid = conFichas.filter(function (g) { return tieneMarca(g, 'FIDBACK'); }).length;
        $('kpi-clientes').textContent = conFichas.length;
        $('kpi-clientes-sub').textContent = nDox + ' DOXUS · ' + nFid + ' FIDBACK';
        $('kpi-fichas').textContent = fichas.length;
        var enPortal = fichas.filter(function (fi) { return fi.formato === 'Portal'; }).length;
        $('kpi-fichas-sub').textContent = enPortal + ' en portal · ' + (fichas.length - enPortal) + ' sueltas';
        var nPort = fuentes.filter(function (f) { return f.formato === 'Portal'; }).length;
        $('kpi-portales').textContent = nPort;
        var nDesp = (registro.despachos_fidback || []).length;
        $('kpi-portales-sub').textContent = nDesp + (nDesp === 1 ? ' panel de despacho FIDBACK' : ' paneles de despacho FIDBACK');
        $('kpi-recientes').textContent = fichas.filter(function (fi) { return dentroDe30(fi.fecha); }).length;
    }
    function todo(enfocar) { armarClientes(); kpis(); pintarClientes(enfocar); GRUPOS.forEach(opciones); pintar(); }

    /* ---------- modo Organizar y publicación ---------- */
    function modo(si) {
        editando = si;
        $('org-barra').hidden = !si;
        $('btn-organizar').hidden = si;
        document.querySelector('.pg-marcas').hidden = si;
        pintarClientes();
    }
    function registroNuevo() {
        var r = copia(registro);
        r.actualizado = new Date().toISOString().slice(0, 10);
        r.agrupacion = ordenada(agrup);
        return JSON.stringify(r, null, 2) + '\n';
    }
    $('btn-organizar').addEventListener('click', function () { modo(true); });
    $('btn-salir').addEventListener('click', function () { modo(false); });
    $('btn-nuevo-grupo').addEventListener('click', nuevoGrupo);
    $('btn-descartar').addEventListener('click', function () {
        if (!window.confirm('¿Descartar los cambios sin publicar y volver a la organización publicada?')) return;
        agrup = copia(publicada); cambio();
    });
    /* ---------- guardar (separado para poder cambiar de destino al migrar) ---------- */
    function aBase64(txt) { return btoa(unescape(encodeURIComponent(txt))); }
    function deBase64(b) { return decodeURIComponent(escape(atob((b || '').replace(/\n/g, '')))); }
    function token() { try { return localStorage.getItem(LLAVE_TOKEN) || ''; } catch (e) { return ''; } }

    /* Recibe la agrupación y la publica. Devuelve una promesa. */
    function guardarRegistro(agrupacion) {
        if (GUARDADO.tipo === 'servidor') {
            return fetch(GUARDADO.url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agrupacion: agrupacion }) })
                .then(function (r) { if (!r.ok) throw new Error('servidor ' + r.status); });
        }
        var api = 'https://api.github.com/repos/' + GUARDADO.repo + '/contents/' + GUARDADO.archivo;
        var cab = { 'Authorization': 'Bearer ' + token(), 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
        // 1) se lee la versión más reciente (por si alguien cambió otra parte del archivo)
        return fetch(api + '?ref=' + GUARDADO.rama + '&t=' + Date.now(), { headers: cab, cache: 'no-store' })
            .then(function (r) { if (!r.ok) throw new Error('github ' + r.status); return r.json(); })
            .then(function (actual) {
                var reg = JSON.parse(deBase64(actual.content));
                reg.actualizado = new Date().toISOString().slice(0, 10);
                reg.agrupacion = agrupacion;
                var txt = JSON.stringify(reg, null, 2) + '\n';
                // 2) se escribe solo el apartado "agrupacion", sobre esa versión
                return fetch(api, {
                    method: 'PUT', headers: cab,
                    body: JSON.stringify({ message: 'Panel: nueva organización de fichas por cliente', content: aBase64(txt), sha: actual.sha, branch: GUARDADO.rama })
                }).then(function (r) { if (!r.ok) throw new Error('github ' + r.status); registro = reg; });
            });
    }
    function estado(txt, clase) { var e = $('pub-estado'); e.textContent = txt; e.className = 'pub-estado ' + (clase || ''); }
    function abrirPublicar() {
        $('copiado').textContent = '';
        var necesita = GUARDADO.tipo === 'github' && !token();
        $('pub-llave').hidden = !necesita;
        $('pub-olvidar').hidden = necesita || GUARDADO.tipo !== 'github';
        $('btn-publicar').disabled = false;
        $('btn-publicar').textContent = necesita ? 'Guardar llave y publicar' : 'Publicar';
        estado(hayPendientes() ? '' : 'No hay cambios por publicar.', '');
        $('org-modal').hidden = false;
    }
    function publicar() {
        if (GUARDADO.tipo === 'github' && !token()) {
            var t = $('pub-token').value.trim();
            if (!/^(github_pat_|ghp_)/.test(t)) { estado('Pegue la llave completa; empieza con github_pat_.', 'error'); return; }
            try { localStorage.setItem(LLAVE_TOKEN, t); } catch (e) {}
            $('pub-token').value = '';
            $('pub-llave').hidden = true; $('pub-olvidar').hidden = false;
        }
        var boton = $('btn-publicar'); boton.disabled = true;
        estado('Publicando…', 'trabajando');
        var envio = ordenada(agrup);
        guardarRegistro(envio).then(function () {
            publicada = copia(envio);
            try { localStorage.removeItem(BORRADOR); } catch (e) {}
            pintarClientes();
            estado('✓ Publicado. En 1 o 2 minutos se verá igual en cualquier computadora.', 'ok');
            boton.textContent = 'Publicar';
        }).catch(function (err) {
            boton.disabled = false;
            var m = String(err && err.message || '');
            if (/ 401| 403| 404/.test(m)) {
                try { localStorage.removeItem(LLAVE_TOKEN); } catch (e) {}
                $('pub-llave').hidden = false; $('pub-olvidar').hidden = true;
                boton.textContent = 'Guardar llave y publicar';
                estado('GitHub no aceptó la llave (puede estar vencida o sin permiso «Contents: Read and write» en panel-fichas). Pegue una nueva.', 'error');
            } else if (/ 409| 422/.test(m)) {
                estado('El archivo cambió mientras publicaba. Pulse Publicar otra vez.', 'error');
            } else {
                estado('No se pudo publicar (' + (m || 'sin conexión') + '). Sus cambios siguen guardados en este navegador; intente de nuevo.', 'error');
            }
        });
    }
    $('btn-guardar').addEventListener('click', abrirPublicar);
    $('btn-publicar').addEventListener('click', publicar);
    $('pub-token').addEventListener('keydown', function (e) { if (e.key === 'Enter') publicar(); });
    $('btn-olvidar').addEventListener('click', function () {
        try { localStorage.removeItem(LLAVE_TOKEN); } catch (e) {}
        abrirPublicar();
        estado('Llave quitada de este navegador.', '');
    });
    $('btn-cerrar-modal').addEventListener('click', function () { $('org-modal').hidden = true; });
    $('btn-copiar').addEventListener('click', function () {
        var txt = registroNuevo();
        var ok = function () { $('copiado').textContent = '✓ Copiado'; };
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(txt).then(ok, function () { respaldoCopiar(txt); ok(); });
        } else { respaldoCopiar(txt); ok(); }
    });
    function respaldoCopiar(txt) {
        var ta = el('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
    }
    $('btn-descargar').addEventListener('click', function () {
        var blob = new Blob([registroNuevo()], { type: 'application/json' });
        var a = el('a'); a.href = URL.createObjectURL(blob); a.download = 'registro.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    });

    /* selector de marca */
    Array.prototype.forEach.call(document.querySelectorAll('.pg-marcas button'), function (b) {
        b.addEventListener('click', function () {
            marcaTop = b.getAttribute('data-marca');
            Array.prototype.forEach.call(document.querySelectorAll('.pg-marcas button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
            pintarClientes(); pintar();
        });
    });

    /* panel de filtros: contraer (computadora) y abrir (celular) */
    var CLAVE_PANEL = 'doxus_panel_filtros_contraidos';
    function esMovil() { return window.matchMedia('(max-width: 900px)').matches; }
    function contraer(si) { layout.classList.toggle('filtros-contraidos', si); try { localStorage.setItem(CLAVE_PANEL, si ? '1' : '0'); } catch (e) {} }
    function abrirMovil(si) { panel.classList.toggle('abierto', si); overlay.classList.toggle('abierto', si); }
    try { if (localStorage.getItem(CLAVE_PANEL) === '1') layout.classList.add('filtros-contraidos'); } catch (e) {}
    $('btn-contraer').addEventListener('click', function () { if (esMovil()) abrirMovil(false); else contraer(true); });
    $('filtros-tab').addEventListener('click', function () { contraer(false); });
    $('btn-filtros-movil').addEventListener('click', function () { abrirMovil(true); });
    overlay.addEventListener('click', function () { abrirMovil(false); });
    $('btn-limpiar').addEventListener('click', limpiarFiltros);
    $('idx-reset').addEventListener('click', function () { q.value = ''; limpiarFiltros(); });
    q.addEventListener('input', pintar);
    orden.addEventListener('change', pintar);

    /* ---------- carga de datos ---------- */
    function normalizar(fi) {
        if ((!fi.tema || !fi.lugar) && fi.etiqueta) {
            var p = fi.etiqueta.split('·');
            fi.tema = fi.tema || (p[0] || '').trim();
            fi.lugar = fi.lugar || (p[1] || '').trim();
        }
        return fi;
    }
    function cargarPortal(c) {
        c.url = barra(c.url); c.formato = 'Portal';
        return leer(c.url + 'fichas.json').then(function (data) {
            c.fichas = ((data && data.fichas) || []).map(function (fi) {
                fi = normalizar(fi);
                fi.clienteOrigen = c.cliente; fi.marca = c.marca; fi.despacho = c.despacho; fi.formato = 'Portal';
                fi.portal = c.url; fi.panel = c.panel;
                fi.url = c.url + '?f=' + encodeURIComponent(fi.carpeta);
                fi.id = fi.url;
                return fi;
            });
        }).catch(function () { c.error = true; c.fichas = []; }).then(function () { return [c]; });
    }
    function cargarDespacho(d) {
        var panelUrl = barra(d.panel);
        return leer(panelUrl + 'clientes.json').then(function (data) {
            return Promise.all(((data && data.clientes) || []).map(function (cl) {
                return cargarPortal({ cliente: cl.nombre, url: cl.portal, marca: 'FIDBACK', despacho: d.siglas, panel: panelUrl });
            })).then(function (r) { return [].concat.apply([], r); });
        }).catch(function () {
            return [{ cliente: 'Panel ' + d.siglas, url: panelUrl, marca: 'FIDBACK', despacho: d.siglas, panel: panelUrl, fichas: [], formato: 'Portal', error: true }];
        });
    }

    leer('registro.json').then(function (reg) {
        registro = reg;
        publicada = limpiaAgrup(reg.agrupacion);
        agrup = copia(publicada);
        try {
            var b = localStorage.getItem(BORRADOR);
            if (b) { b = limpiaAgrup(JSON.parse(b)); if (mismaAgrup(b, publicada)) localStorage.removeItem(BORRADOR); else agrup = b; }
        } catch (e) {}

        var otros = $('pg-otros');
        (reg.otros_sitios || []).forEach(function (o) {
            var a = el('a', 'pg-otro'); a.href = o.url;
            a.appendChild(el('b', null, o.nombre)); a.appendChild(el('span', null, o.descripcion || ''));
            otros.appendChild(a);
        });
        var sueltas = (reg.fichas_sueltas || []).map(function (fi) {
            fi = normalizar(copia(fi)); fi.formato = 'Ficha suelta'; fi.marca = fi.marca || 'DOXUS';
            fi.clienteOrigen = fi.cliente; fi.id = fi.url;
            return { cliente: fi.cliente, url: fi.url, marca: fi.marca, despacho: fi.despacho, formato: 'Ficha suelta', fichas: [fi] };
        });
        var tareas = (reg.portales_doxus || []).map(function (p) { return cargarPortal({ cliente: p.cliente, url: p.url, marca: 'DOXUS' }); })
            .concat((reg.despachos_fidback || []).map(cargarDespacho));
        return Promise.all(tareas).then(function (res) {
            fuentes = [].concat.apply([], res).concat(sueltas);
            fichas = [].concat.apply([], fuentes.map(function (f) { return f.fichas || []; }));
            todo();
        });
    }).catch(function () { cuenta.textContent = 'No se pudo cargar el registro. Recargue la página.'; });
})();
