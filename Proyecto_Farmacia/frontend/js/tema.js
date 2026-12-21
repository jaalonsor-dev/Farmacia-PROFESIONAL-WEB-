// ==========================================
// PERSONALIZACIÓN DE USUARIO: modo claro/oscuro, color principal y tamaño de texto
// Se guarda por usuario en localStorage (clave pref_ui_<usuario>) y sobrevive al cerrar sesión.
// ==========================================
(function () {
    const POR_DEFECTO = { modo: 'auto', acento: '#0284c7', tamano: 'normal' };
    const PALETA = [
        { nombre: 'Azul', hex: '#0284c7' },
        { nombre: 'Verde', hex: '#059669' },
        { nombre: 'Violeta', hex: '#7c3aed' },
        { nombre: 'Rosa', hex: '#db2777' },
        { nombre: 'Rojo', hex: '#dc2626' },
        { nombre: 'Naranja', hex: '#ea580c' },
        { nombre: 'Turquesa', hex: '#0d9488' },
        { nombre: 'Gris', hex: '#475569' }
    ];
    const TAMANOS = { pequeno: '14px', normal: '16px', grande: '18px' };
    const CLAVE_ULTIMO = 'pref_ui_ultimo';

    let usuario = null;
    let prefs = leer(CLAVE_ULTIMO) || { ...POR_DEFECTO };
    const mqOscuro = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

    function leer(clave) {
        try { return { ...POR_DEFECTO, ...JSON.parse(localStorage.getItem(clave)) }; } catch (e) { return null; }
    }
    function claveUsuario() { return usuario ? `pref_ui_${usuario}` : null; }
    function guardar() {
        try {
            const json = JSON.stringify(prefs);
            localStorage.setItem(CLAVE_ULTIMO, json); // para la pantalla de login
            if (claveUsuario()) localStorage.setItem(claveUsuario(), json);
        } catch (e) { /* sin almacenamiento: queda solo en esta sesión */ }
    }
    function esHex(c) { return /^#[0-9a-fA-F]{6}$/.test(c); }
    function textoSobre(hex) { // blanco u oscuro según el brillo del color
        const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
        return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? '#0f172a' : '#ffffff';
    }
    function modoEfectivo() {
        if (prefs.modo === 'auto') return mqOscuro && mqOscuro.matches ? 'oscuro' : 'claro';
        return prefs.modo;
    }

    function aplicar() {
        const raiz = document.documentElement;
        const acento = esHex(prefs.acento) ? prefs.acento : POR_DEFECTO.acento;
        raiz.setAttribute('data-tema', modoEfectivo());
        raiz.style.setProperty('--acento', acento);
        raiz.style.setProperty('--acento-texto', textoSobre(acento));
        raiz.style.fontSize = TAMANOS[prefs.tamano] || TAMANOS.normal;
        const ic = document.querySelector('#btn-tema-rapido i');
        if (ic) ic.className = 'fa-solid ' + (modoEfectivo() === 'oscuro' ? 'fa-sun' : 'fa-moon');
        pintarPanel();
    }

    function pintarPanel() {
        document.querySelectorAll('#tema-modos .tema-opcion').forEach(b => b.classList.toggle('activa', b.dataset.modo === prefs.modo));
        document.querySelectorAll('#tema-tamanos .tema-opcion').forEach(b => b.classList.toggle('activa', b.dataset.tam === prefs.tamano));
        const cont = document.getElementById('tema-colores');
        if (cont) {
            if (!cont.children.length) {
                cont.innerHTML = PALETA.map(c =>
                    `<button type="button" class="tema-color" data-hex="${c.hex}" title="${c.nombre}" style="background:${c.hex}" onclick="Tema.setAcento('${c.hex}')"></button>`
                ).join('');
            }
            cont.querySelectorAll('.tema-color').forEach(b => b.classList.toggle('activa', b.dataset.hex.toLowerCase() === prefs.acento.toLowerCase()));
        }
        const input = document.getElementById('tema-color-custom');
        if (input && esHex(prefs.acento)) input.value = prefs.acento;
    }

    window.Tema = {
        cargarDeUsuario(user) {
            usuario = String((user && (user.username || user.id)) || '').toLowerCase() || null;
            const propias = usuario ? leer(claveUsuario()) : null;
            const guardadas = usuario && localStorage.getItem(claveUsuario());
            prefs = guardadas ? propias : { ...POR_DEFECTO }; // usuario nuevo: valores por defecto
            guardar();
            aplicar();
        },
        setModo(m) { prefs.modo = m; guardar(); aplicar(); },
        setAcento(hex) { if (!esHex(hex)) return; prefs.acento = hex; guardar(); aplicar(); },
        setTamano(t) { if (!TAMANOS[t]) return; prefs.tamano = t; guardar(); aplicar(); },
        alternar() { prefs.modo = modoEfectivo() === 'oscuro' ? 'claro' : 'oscuro'; guardar(); aplicar(); },
        restablecer() { prefs = { ...POR_DEFECTO }; guardar(); aplicar(); },
        pintarPanel
    };

    if (mqOscuro) {
        const cambio = () => { if (prefs.modo === 'auto') aplicar(); };
        mqOscuro.addEventListener ? mqOscuro.addEventListener('change', cambio) : mqOscuro.addListener(cambio);
    }

    // Aplicación inmediata (evita el parpadeo) y completa cuando el DOM está listo
    aplicar();
    document.addEventListener('DOMContentLoaded', aplicar);
})();
