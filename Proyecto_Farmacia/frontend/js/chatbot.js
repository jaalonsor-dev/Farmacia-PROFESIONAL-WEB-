// ==========================================
// Widget de chat de la farmacia (asistente con IA)
// Se inyecta solo en document.body; no necesita HTML en index.html.
// ==========================================
(function () {
    'use strict';
    if (document.querySelector('.farmacia-chat-root')) return; // evita duplicarlo

    const MAX_HISTORIAL = 20;           // mensajes que se recuerdan (10 turnos)
    const BIENVENIDA = '¡Hola! 👋 Soy el asistente virtual de la farmacia. Puedo ayudarle con horarios, productos generales y envíos a domicilio. No doy diagnósticos ni receto medicamentos.';

    // Misma lógica que el resto del POS: relativo si se abre desde :3000; si no, apunta a localhost:3000
    function urlChat() {
        const base = (typeof window.API_BASE === 'string') ? window.API_BASE : 'http://localhost:3000';
        return `${base}/api/chat`;
    }

    // Historial en memoria: [{ role: 'user' | 'model', text }]
    let historial = [];
    let enviando = false;

    const ICONO_CHAT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm7 4v2H9a1 1 0 0 0 0 2h2v2a1 1 0 0 0 2 0v-2h2a1 1 0 0 0 0-2h-2V7a1 1 0 0 0-2 0z"/></svg>';
    const ICONO_ENVIAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 21l21-9L2 3v7l15 2-15 2z"/></svg>';

    // ---------- Construcción del HTML ----------
    const root = document.createElement('div');
    root.className = 'farmacia-chat-root';
    root.innerHTML = `
        <button type="button" class="farmacia-chat-fab" aria-label="Abrir chat con el asistente" title="¿Necesita ayuda?">${ICONO_CHAT}</button>
        <section class="farmacia-chat-ventana" role="dialog" aria-label="Asistente virtual de la farmacia">
            <header class="farmacia-chat-cabecera">
                <div class="farmacia-chat-avatar">${ICONO_CHAT}</div>
                <div class="farmacia-chat-titulos">
                    <p class="farmacia-chat-titulo">Asistente de la farmacia</p>
                    <p class="farmacia-chat-subtitulo">Respuestas con inteligencia artificial</p>
                </div>
                <button type="button" class="farmacia-chat-cerrar" aria-label="Cerrar chat">&times;</button>
            </header>
            <div class="farmacia-chat-mensajes" role="log" aria-live="polite"></div>
            <form class="farmacia-chat-form" autocomplete="off">
                <input type="text" class="farmacia-chat-input" placeholder="Escriba su mensaje..." maxlength="1000" aria-label="Mensaje">
                <button type="submit" class="farmacia-chat-enviar" aria-label="Enviar">${ICONO_ENVIAR}</button>
            </form>
            <div class="farmacia-chat-aviso">No reemplaza la consulta médica. Ante síntomas graves acuda a urgencias.</div>
        </section>`;
    document.body.appendChild(root);

    const fab = root.querySelector('.farmacia-chat-fab');
    const cerrar = root.querySelector('.farmacia-chat-cerrar');
    const lista = root.querySelector('.farmacia-chat-mensajes');
    const form = root.querySelector('.farmacia-chat-form');
    const input = root.querySelector('.farmacia-chat-input');
    const btnEnviar = root.querySelector('.farmacia-chat-enviar');

    // Indicador "Escribiendo..."
    const escribiendo = document.createElement('div');
    escribiendo.className = 'farmacia-chat-escribiendo';
    escribiendo.innerHTML = '<span class="farmacia-chat-puntos"><span></span><span></span><span></span></span> Escribiendo...';
    lista.appendChild(escribiendo);

    // ---------- Utilidades ----------
    // Muestra el texto de forma segura (sin innerHTML) con **negrita** y viñetas básicas
    function pintarTexto(el, texto) {
        texto.split('\n').forEach((linea, i) => {
            if (i > 0) el.appendChild(document.createTextNode('\n'));
            const limpia = linea.replace(/^\s*[*\-]\s+/, '• ');
            limpia.split(/\*\*(.+?)\*\*/g).forEach((trozo, j) => {
                if (!trozo) return;
                if (j % 2 === 1) { const b = document.createElement('strong'); b.textContent = trozo; el.appendChild(b); }
                else el.appendChild(document.createTextNode(trozo.replace(/\*/g, '')));
            });
        });
    }

    function agregarMensaje(texto, tipo) {
        const div = document.createElement('div');
        div.className = `farmacia-chat-msg farmacia-chat-msg-${tipo}`;
        if (tipo === 'usuario') div.textContent = texto; else pintarTexto(div, texto);
        lista.insertBefore(div, escribiendo);
        lista.scrollTop = lista.scrollHeight;
    }

    function mostrarEscribiendo(si) {
        escribiendo.classList.toggle('farmacia-chat-visible', si);
        lista.scrollTop = lista.scrollHeight;
    }

    function abrir() {
        root.classList.add('farmacia-chat-abierto');
        if (!lista.querySelector('.farmacia-chat-msg')) agregarMensaje(BIENVENIDA, 'bot');
        setTimeout(() => input.focus(), 50);
    }
    function cerrarVentana() {
        root.classList.remove('farmacia-chat-abierto');
        fab.focus();
    }

    // ---------- Envío ----------
    async function enviar(texto) {
        enviando = true;
        input.disabled = true;
        btnEnviar.disabled = true;
        agregarMensaje(texto, 'usuario');
        mostrarEscribiendo(true);

        try {
            const res = await fetch(urlChat(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: texto, history: historial })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || 'No se pudo obtener respuesta.');

            // Solo se recuerdan los turnos que se respondieron bien
            historial.push({ role: 'user', text: texto }, { role: 'model', text: data.reply });
            if (historial.length > MAX_HISTORIAL) historial = historial.slice(-MAX_HISTORIAL);

            mostrarEscribiendo(false);
            agregarMensaje(data.reply, 'bot');
        } catch (err) {
            mostrarEscribiendo(false);
            const sinRed = err instanceof TypeError; // fetch falla así cuando el servidor no responde
            agregarMensaje(sinRed ? 'No se pudo conectar con el servidor. Verifique que esté encendido.' : err.message, 'error');
        } finally {
            enviando = false;
            input.disabled = false;
            btnEnviar.disabled = false;
            input.focus();
        }
    }

    // ---------- Eventos ----------
    fab.addEventListener('click', abrir);
    cerrar.addEventListener('click', cerrarVentana);
    root.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarVentana(); });
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const texto = input.value.trim();
        if (!texto || enviando) return;
        input.value = '';
        enviar(texto);
    });
})();
