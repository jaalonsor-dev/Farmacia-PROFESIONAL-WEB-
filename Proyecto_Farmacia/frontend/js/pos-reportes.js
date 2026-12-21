let carritoPOS = [];
const CATALOGO_POS_MAX = 24;

// ==========================================
// 1. PUNTO DE VENTA Y TICKET 100% EDITABLE
// ==========================================
window.alIniciarSesion = function () {
    window.__sesionVencida = false;
    cambiarVista('pos', document.querySelector('.sidebar-nav .nav-btn'));
};

window.inicializarPOS = async function () {
    try {
        const [resProd, resMetodos] = await Promise.all([
            apiFetch('/api/inventario'),
            apiFetch('/api/caja/metodos-pago')
        ]);
        if (!resProd.ok) {
            mostrarErrorPOS(`El servidor respondió con error ${resProd.status} al leer el inventario.`);
            return;
        }
        inventarioLista = await resProd.json();
        metodosPagoLista = resMetodos.ok ? await resMetodos.json() : [];

        const sel = document.getElementById('pos-metodo-pago');
        if (sel) {
            const actual = sel.value;
            const lista = metodosPagoLista.length > 0
                ? metodosPagoLista
                : [{ nombre: 'EFECTIVO', afecta_efectivo: 1 }, { nombre: 'TARJETA', afecta_efectivo: 0 }, { nombre: 'TRANSFERENCIA', afecta_efectivo: 0 }];
            if (metodosPagoLista.length === 0) metodosPagoLista = lista;
            sel.innerHTML = lista.map(m => `<option value="${esc(m.nombre)}">${esc(m.nombre)}</option>`).join('');
            if (actual && lista.some(m => m.nombre === actual)) sel.value = actual;
        }

        const user = typeof getUsuarioSesion === 'function' ? getUsuarioSesion() : { nombre: 'Cajero' };
        const lblCajero = document.getElementById('ticket-cajero-nombre');
        const lblFecha = document.getElementById('ticket-fecha-hora');
        if (lblCajero) lblCajero.textContent = user.nombre || user.username || 'Cajero';
        if (lblFecha) lblFecha.textContent = new Date().toLocaleString();

        filtrarCatalogoPOS();
        renderCarritoPOS();
        alCambiarMetodoPOS(true);
        cargarVentasPOS();
        enfocarEscaner();
    } catch (err) {
        console.error('Error inicializando POS:', err);
        mostrarErrorPOS('No se pudo conectar con el servidor. Verifica que esté corriendo y abre http://localhost:3000');
    }
};

function mostrarErrorPOS(msg) {
    const grid = document.getElementById('pos-catalogo-grid');
    if (grid) grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:2rem; color:#dc2626; font-weight:600;">❌ ${esc(msg)}</div>`;
}

window.filtrarCatalogoPOS = function () {
    const q = (document.getElementById('pos-search')?.value || '').toLowerCase();
    const grid = document.getElementById('pos-catalogo-grid');
    const nota = document.getElementById('pos-catalogo-nota');
    if (!grid) return;

    if (!inventarioLista || inventarioLista.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; padding:2rem; color:#64748b;">
            No hay productos en inventario. Ve a <strong>Inventario &gt; + Nuevo Producto</strong> para crear uno.
        </div>`;
        if (nota) nota.textContent = '';
        return;
    }

    const filtrados = inventarioLista.filter(p =>
        (p.nombre && p.nombre.toLowerCase().includes(q)) ||
        (p.principio_activo && p.principio_activo.toLowerCase().includes(q)) ||
        (p.categoria_nombre && p.categoria_nombre.toLowerCase().includes(q)) ||
        (p.codigo_barras && p.codigo_barras.toLowerCase().includes(q))
    );
    const visibles = filtrados.slice(0, CATALOGO_POS_MAX);
    if (nota) {
        nota.textContent = filtrados.length > CATALOGO_POS_MAX
            ? `Mostrando ${CATALOGO_POS_MAX} de ${filtrados.length} productos. Escriba arriba para filtrar o escanee el código de barras.`
            : (filtrados.length === 0 ? 'Ningún producto coincide con la búsqueda.' : '');
    }

    grid.innerHTML = visibles.map(p => {
        const sinStock = p.stock <= 0;
        return `
            <div onclick="${sinStock ? '' : `agregarProductoPOS(${p.id})`}"
                 style="padding:0.85rem; border:1px solid ${sinStock ? '#fecaca' : '#cbd5e1'}; border-radius:10px; cursor:${sinStock ? 'not-allowed' : 'pointer'}; background:${sinStock ? '#fff5f5' : '#f8fafc'};">
                <span style="font-size:0.7rem; background:var(--acento-suave); color:var(--acento-hover); padding:2px 6px; border-radius:4px; font-weight:600;">
                    ${esc(p.categoria_nombre || 'General')}
                </span>
                <div style="font-weight:700; color:#0f172a; font-size:0.95rem; margin-top:0.35rem;">${esc(p.nombre)}</div>
                <div style="font-size:0.78rem; color:#64748b;">${esc(p.principio_activo || 'Producto estándar')}</div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:0.65rem; padding-top:0.45rem; border-top:1px dashed #cbd5e1;">
                    <strong style="color:var(--acento); font-size:1rem;">${fmt$(p.precio_venta)}</strong>
                    <span style="font-size:0.76rem; font-weight:700; color:${sinStock ? '#dc2626' : '#059669'};">
                        ${sinStock ? 'AGOTADO' : `Disp: ${p.stock}`}
                    </span>
                </div>
            </div>
        `;
    }).join('');
};

// Devuelve true si se agregó al ticket
window.agregarProductoPOS = function (id) {
    const prod = inventarioLista.find(p => p.id === id);
    if (!prod || prod.stock <= 0) return false;

    const existente = carritoPOS.find(item => item.producto_id === id);
    if (existente) {
        if (existente.cantidad < prod.stock) {
            existente.cantidad++;
        } else {
            avisoScan(`⚠️ Stock máximo de "${prod.nombre}" alcanzado (${prod.stock}).`, 'error');
            return false;
        }
    } else {
        carritoPOS.push({
            producto_id: prod.id,
            nombre: prod.nombre,
            tipo: prod.categoria_nombre || 'General',
            precio: Number(prod.precio_venta),
            cantidad: 1,
            maxStock: prod.stock
        });
    }
    renderCarritoPOS();
    return true;
};

window.editarItemTicket = function (idx, campo, valor) {
    const num = Number(valor);
    if (campo === 'cantidad') {
        if (num <= 0) carritoPOS.splice(idx, 1);
        else if (num <= carritoPOS[idx].maxStock) carritoPOS[idx].cantidad = Math.floor(num);
        else alert(`⚠️ Stock máximo: ${carritoPOS[idx].maxStock}`);
    } else if (campo === 'precio') {
        if (num >= 0) carritoPOS[idx].precio = num;
    }
    renderCarritoPOS();
};

window.vaciarCarritoPOS = function () {
    carritoPOS = [];
    const rec = document.getElementById('pos-recibido');
    if (rec) rec.value = '';
    renderCarritoPOS();
    enfocarEscaner();
};

const totalCarritoPOS = () => carritoPOS.reduce((acc, i) => acc + i.precio * i.cantidad, 0);

window.renderCarritoPOS = function () {
    const tbody = document.getElementById('pos-carrito-tbody');
    if (!tbody) return;
    let unidades = 0;

    if (carritoPOS.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#94a3b8; padding:1.2rem;">Escanee un código o seleccione productos para armar el ticket.</td></tr>`;
    } else {
        tbody.innerHTML = carritoPOS.map((item, idx) => {
            const sub = item.precio * item.cantidad;
            unidades += item.cantidad;
            return `
                <tr>
                    <td>
                        <strong>${esc(item.nombre)}</strong>
                        <div style="font-size:0.74rem; color:#64748b;">${esc(item.tipo)}</div>
                    </td>
                    <td><input type="number" min="1" max="${item.maxStock}" value="${item.cantidad}" onchange="editarItemTicket(${idx}, 'cantidad', this.value)" style="width:52px; padding:0.25rem; border:1px solid #cbd5e1; border-radius:4px;"></td>
                    <td><input type="number" min="0" value="${item.precio}" onchange="editarItemTicket(${idx}, 'precio', this.value)" style="width:82px; padding:0.25rem; border:1px solid #cbd5e1; border-radius:4px; color:var(--acento); font-weight:600;"></td>
                    <td><strong>${fmt$(sub)}</strong></td>
                    <td><button type="button" onclick="carritoPOS.splice(${idx},1); renderCarritoPOS();" style="color:#dc2626; background:none; border:none; cursor:pointer; font-weight:bold;">✕</button></td>
                </tr>
            `;
        }).join('');
    }

    document.getElementById('pos-total-pagar').textContent = fmt$(totalCarritoPOS());
    const lblItems = document.getElementById('ticket-total-items');
    if (lblItems) lblItems.textContent = unidades;
    renderBilletesPOS();
    calcularCambioPOS();
};

// ---------- Efectivo y cambio ----------
function metodoActualEsEfectivo() {
    const nombre = document.getElementById('pos-metodo-pago')?.value;
    const m = metodosPagoLista.find(x => x.nombre === nombre);
    return m ? !!m.afecta_efectivo : nombre === 'EFECTIVO';
}

window.alCambiarMetodoPOS = function (conservar) {
    const caja = document.getElementById('pos-efectivo-box');
    if (caja) caja.style.display = metodoActualEsEfectivo() ? '' : 'none';
    if (conservar !== true) {
        const rec = document.getElementById('pos-recibido');
        if (rec) rec.value = '';
    }
    renderBilletesPOS();
    calcularCambioPOS();
};

function renderBilletesPOS() {
    const div = document.getElementById('pos-billetes');
    if (!div) return;
    const total = totalCarritoPOS();
    if (total <= 0) { div.innerHTML = ''; return; }
    const billetes = [5000, 10000, 20000, 50000, 100000].filter(b => b > total).slice(0, 4);
    div.innerHTML = `<button type="button" class="billete-btn" onclick="fijarRecibidoPOS(${total})">Exacto</button>` +
        billetes.map(b => `<button type="button" class="billete-btn" onclick="fijarRecibidoPOS(${b})">${fmt$(b)}</button>`).join('');
}

window.fijarRecibidoPOS = function (valor) {
    const rec = document.getElementById('pos-recibido');
    if (rec) { rec.value = valor; rec.focus(); }
    calcularCambioPOS();
};

window.calcularCambioPOS = function () {
    const box = document.getElementById('pos-cambio-box');
    if (!box) return;
    const total = totalCarritoPOS();
    const crudo = document.getElementById('pos-recibido')?.value;
    const txt = document.getElementById('pos-cambio-texto');
    const val = document.getElementById('pos-cambio-valor');
    box.className = 'cambio-box';

    if (crudo === '' || crudo === undefined || total <= 0) {
        txt.textContent = 'Cambio a devolver';
        val.textContent = '$0';
        return;
    }
    const recibido = Number(crudo);
    if (recibido >= total) {
        box.classList.add('cambio-ok');
        txt.textContent = 'Cambio a devolver';
        val.textContent = fmt$(recibido - total);
    } else {
        box.classList.add('cambio-falta');
        txt.textContent = 'Falta por recibir';
        val.textContent = fmt$(total - recibido);
    }
};

window.confirmarVentaPOS = async function () {
    if (carritoPOS.length === 0) return alert('⚠️ Agregue al menos un producto al ticket.');
    const user = typeof getUsuarioSesion === 'function' ? getUsuarioSesion() : { id: 1 };
    const metodo_pago = document.getElementById('pos-metodo-pago').value;
    const total = totalCarritoPOS();
    const esEfectivo = metodoActualEsEfectivo();
    let recibido;

    if (esEfectivo) {
        const crudo = document.getElementById('pos-recibido').value;
        if (crudo === '') {
            document.getElementById('pos-recibido').focus();
            return alert('⚠️ Indique el efectivo recibido (o toque «Exacto» si pagó justo).');
        }
        recibido = Number(crudo);
        if (!(recibido >= total)) {
            document.getElementById('pos-recibido').focus();
            return alert(`⚠️ El efectivo recibido no alcanza: faltan ${fmt$(total - recibido)}.`);
        }
    }

    const btn = document.querySelector('#view-pos .btn-primary-block');
    if (btn) btn.disabled = true;
    let res, data;
    try {
        res = await apiFetch('/api/caja/ventas', {
            method: 'POST',
            body: JSON.stringify({ usuario_id: user.id, metodo_pago, recibido, items: carritoPOS })
        });
        data = await res.json();
    } catch (e) {
        if (btn) btn.disabled = false;
        return alert('❌ No se pudo conectar con el servidor. ¿Está corriendo?');
    }
    if (btn) btn.disabled = false;

    if (res.ok) {
        mostrarVentaOk(data);
        vaciarCarritoPOS();
        inicializarPOS();
    } else if (res.status !== 401) {
        alert('❌ ' + data.error);
    }
};

function mostrarVentaOk(d) {
    document.getElementById('vok-titulo').textContent = `Venta #${d.ventaId} registrada`;
    let html = `<div><span>Método</span><strong>${esc(d.metodo_pago)}</strong></div><div><span>Total</span><strong>${fmt$(d.totalVenta)}</strong></div>`;
    if (d.esEfectivo) html += `<div><span>Recibido</span><strong>${fmt$(d.recibido)}</strong></div>`;
    document.getElementById('vok-lineas').innerHTML = html;
    const caja = document.getElementById('vok-cambio');
    caja.style.display = d.esEfectivo ? '' : 'none';
    document.getElementById('vok-cambio-valor').textContent = fmt$(d.cambio || 0);
    abrirModal('modal-venta-ok');
    document.getElementById('vok-btn').focus();
}

window.cerrarVentaOk = function () {
    cerrarModal('modal-venta-ok');
    enfocarEscaner();
};

// ==========================================
// 1b. LECTOR DE CÓDIGOS DE BARRAS
// Los lectores USB funcionan como un teclado: "escriben" el código y pulsan Enter.
// ==========================================
function enfocarEscaner() {
    const inp = document.getElementById('pos-scan');
    const vista = document.getElementById('view-pos');
    if (inp && vista && vista.offsetParent !== null) inp.focus();
}

function avisoScan(msg, tipo) {
    const est = document.getElementById('pos-scan-estado');
    const barra = document.getElementById('pos-scan-bar');
    if (est) { est.textContent = msg; est.className = 'scan-estado ' + (tipo || ''); }
    if (barra && tipo) {
        barra.classList.remove('flash-ok', 'flash-error');
        barra.classList.add(tipo === 'ok' ? 'flash-ok' : 'flash-error');
        setTimeout(() => barra.classList.remove('flash-ok', 'flash-error'), 450);
    }
    pitido(tipo === 'ok');
}

let audioCtx = null;
function pitido(bueno) {
    try {
        audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.value = bueno ? 880 : 220;
        gain.gain.value = 0.06;
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + (bueno ? 0.08 : 0.28));
    } catch (e) { /* sin sonido */ }
}

window.procesarCodigoBarras = async function (codigoCrudo) {
    const codigo = String(codigoCrudo || '').trim();
    if (!codigo) return;
    try {
        const res = await apiFetch('/api/inventario/codigo/' + encodeURIComponent(codigo));
        if (res.status === 404) return avisoScan(`❌ El código ${codigo} no está en el inventario.`, 'error');
        if (!res.ok) return avisoScan('❌ No se pudo consultar el código.', 'error');
        const prod = await res.json();

        // mantener la lista local al día (stock real del servidor)
        const i = inventarioLista.findIndex(p => p.id === prod.id);
        if (i >= 0) inventarioLista[i] = { ...inventarioLista[i], ...prod }; else inventarioLista.unshift(prod);

        if (prod.stock <= 0) return avisoScan(`⚠️ "${prod.nombre}" está agotado.`, 'error');
        // al escanear, el stock máximo se actualiza con el valor real
        const enCarrito = carritoPOS.find(x => x.producto_id === prod.id);
        if (enCarrito) enCarrito.maxStock = prod.stock;

        if (agregarProductoPOS(prod.id)) avisoScan(`✔ ${prod.nombre} agregado — ${fmt$(prod.precio_venta)}`, 'ok');
    } catch (e) {
        avisoScan('❌ Sin conexión con el servidor.', 'error');
    }
};

document.addEventListener('DOMContentLoaded', () => {
    const inp = document.getElementById('pos-scan');
    if (inp) {
        inp.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                const v = inp.value;
                inp.value = '';
                procesarCodigoBarras(v);
            }
        });
    }

    // Si el cajero está en el POS sin haber hecho clic en ningún campo, lo que "escriba" el lector va al campo de escaneo
    document.addEventListener('keydown', (e) => {
        const vista = document.getElementById('view-pos');
        if (!vista || vista.offsetParent === null) return;
        if (document.querySelector('.modal[style*="flex"]')) {
            if (e.key === 'Enter' && document.getElementById('modal-venta-ok').style.display === 'flex') {
                e.preventDefault();
                cerrarVentaOk();
            }
            return;
        }
        const t = e.target;
        const editable = t && (['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName) || t.isContentEditable);
        if (editable || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key.length === 1) document.getElementById('pos-scan')?.focus();
    });

    // Cámara: solo se muestra si el navegador la soporta
    if ('BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia) {
        const b = document.getElementById('btn-scan-camara');
        if (b) b.style.display = '';
    }
});

let camaraStream = null;
let camaraActiva = false;

window.abrirCamaraEscaner = async function () {
    try {
        const detector = new BarcodeDetector();
        camaraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const video = document.getElementById('camara-video');
        video.srcObject = camaraStream;
        abrirModal('modal-camara');
        camaraActiva = true;
        let ultimo = '', ultimoT = 0;
        const bucle = async () => {
            if (!camaraActiva) return;
            try {
                const hallados = await detector.detect(video);
                if (hallados.length) {
                    const codigo = hallados[0].rawValue;
                    if (codigo !== ultimo || Date.now() - ultimoT > 2000) {
                        ultimo = codigo; ultimoT = Date.now();
                        await procesarCodigoBarras(codigo);
                    }
                }
            } catch (e) { /* seguir intentando */ }
            setTimeout(bucle, 300);
        };
        bucle();
    } catch (e) {
        alert('No se pudo usar la cámara: ' + e.message);
    }
};

window.cerrarCamaraEscaner = function () {
    camaraActiva = false;
    if (camaraStream) camaraStream.getTracks().forEach(t => t.stop());
    camaraStream = null;
    cerrarModal('modal-camara');
    enfocarEscaner();
};

// ==========================================
// 1c. VENTAS DEL PERÍODO EN EL POS (solo lo vigente; lo demás se busca por fecha)
// ==========================================
window.cargarVentasPOS = async function () {
    const fecha = document.getElementById('pos-ventas-fecha')?.value || '';
    const tbody = document.getElementById('pos-ventas-tbody');
    if (!tbody) return;
    try {
        const res = await apiFetch(fecha ? `/api/reportes/tickets?fecha=${fecha}` : '/api/reportes/tickets?ventana=ciclo');
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error');

        const r = data.rango;
        document.getElementById('pos-ventas-titulo').textContent = fecha ? `del ${fecha}` : ({ DIA: 'de hoy', SEMANA: 'de esta semana', MES: 'de este mes', ANIO: 'de este año' }[r.unidad] || 'del período');
        document.getElementById('pos-ventas-sub').textContent = fecha ? 'Mostrando una fecha buscada. Use «Ver período actual» para volver.' : etiquetaVentana(r.unidad, r.desde);

        const resumen = data.resumen;
        document.getElementById('pos-ventas-resumen').innerHTML =
            `<div class="metodo-chip"><span style="color:#64748b">Tickets:</span><strong style="margin-left:4px">${resumen.cantidad}</strong></div>` +
            `<div class="metodo-chip"><span style="color:#64748b">Total:</span><strong style="margin-left:4px">${fmt$(resumen.total)}</strong></div>` +
            resumen.porMetodo.map(m => `<div class="metodo-chip"><span style="color:#64748b">${esc(m.metodo)}:</span><strong style="margin-left:4px">${fmt$(m.total)}</strong></div>`).join('');

        const varios = fecha === '' && r.unidad !== 'DIA';
        if (data.tickets.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:1.2rem; color:#64748b;">No hay ventas en este período.</td></tr>`;
            return;
        }
        tbody.innerHTML = data.tickets.map(t => `
            <tr>
                <td><strong>#${t.id}</strong></td>
                <td>${varios ? esc(t.fecha.slice(5, 16)) : soloHora(t.fecha)}</td>
                <td style="max-width:320px;">${esc(t.productos_resumen || '—')}</td>
                <td>${esc(t.metodo_pago)}</td>
                <td><strong>${fmt$(t.total)}</strong></td>
                <td>${t.cambio !== null && t.cambio !== undefined ? fmt$(t.cambio) : '—'}</td>
                <td><button type="button" class="btn-outline-sm" style="color:#dc2626; border-color:#fecaca;" title="Anular ticket (devuelve el stock)" onclick="anularTicketPOS(${t.id})"><i class="fa-solid fa-ban"></i></button></td>
            </tr>`).join('') +
            (data.truncado ? `<tr><td colspan="7" style="text-align:center; color:#64748b; padding:0.7rem;">Mostrando los ${data.limite} más recientes de ${resumen.cantidad}. Busque por fecha para ver otros.</td></tr>` : '');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#dc2626; padding:1rem;">❌ ${esc(e.message)}</td></tr>`;
    }
};

window.verVentasActualesPOS = function () {
    document.getElementById('pos-ventas-fecha').value = '';
    cargarVentasPOS();
};

window.anularTicketPOS = async function (id) {
    if (!confirm(`¿Anular el ticket #${id}?\nSe devolverán las unidades al inventario y se quitará el ingreso de la caja.`)) return;
    const res = await apiFetch(`/api/caja/ventas/${id}`, { method: 'DELETE' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return alert('❌ ' + (data.error || 'No se pudo anular'));
    inicializarPOS();
};

// ==========================================
// 2. REPORTES: EXCEL POR PERÍODO, ESTADÍSTICA MENSUAL, ARCHIVO E HISTORIAL
// ==========================================
let presetExcel = 'dia';
let filtroHistorial = { desde: '', hasta: '' };

window.cargarModuloReportes = async function () {
    const ref = document.getElementById('exp-ref');
    if (ref && !ref.value) ref.value = hoyISO();
    for (const id of ['exp-desde', 'exp-hasta']) {
        const el = document.getElementById(id);
        if (el && !el.value) el.value = hoyISO();
    }
    actualizarVistaExcel();
    cargarEstadisticaMesActual();
    buscarArchivoMensual();
    cargarHistorialTickets();
};

async function descargarArchivo(url, nombreDefecto) {
    const res = await apiFetch(url);
    if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || 'No se pudo generar el archivo.');
    }
    const cd = res.headers.get('content-disposition') || '';
    const m = /filename="?([^";]+)"?/.exec(cd);
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = m ? m[1] : nombreDefecto;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

// ---- Excel de ventas ----
function paramsExcel() {
    if (presetExcel === 'rango') {
        const d = document.getElementById('exp-desde').value, h = document.getElementById('exp-hasta').value;
        return `preset=rango&desde=${d}&hasta=${h}`;
    }
    return `preset=${presetExcel}&ref=${document.getElementById('exp-ref').value}`;
}

window.elegirPresetExcel = function (preset) {
    presetExcel = preset;
    document.querySelectorAll('#exp-seg button').forEach(b => b.classList.toggle('active', b.dataset.preset === preset));
    const esRango = preset === 'rango';
    document.getElementById('exp-ref-grupo').classList.toggle('hidden', esRango);
    document.getElementById('exp-desde-grupo').classList.toggle('hidden', !esRango);
    document.getElementById('exp-hasta-grupo').classList.toggle('hidden', !esRango);
    document.getElementById('exp-ref-label').textContent = {
        dia: 'Día a exportar', semana: 'Cualquier día de la semana', mes: 'Cualquier día del mes', anio: 'Cualquier día del año'
    }[preset] || 'Fecha';
    actualizarVistaExcel();
};

window.actualizarVistaExcel = async function () {
    const vista = document.getElementById('exp-vista');
    const btn = document.getElementById('btn-exp');
    if (!vista) return;
    try {
        const res = await apiFetch(`/api/reportes/tickets?${paramsExcel()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        vista.innerHTML = `<strong>${esc(data.rango.etiqueta)}</strong><br>${data.resumen.cantidad} ticket(s) · ${fmt$(data.resumen.total)} vendidos`;
        btn.disabled = false;
    } catch (e) {
        vista.textContent = '⚠️ ' + e.message;
        btn.disabled = true;
    }
};

window.descargarExcelVentas = async function () {
    const btn = document.getElementById('btn-exp');
    btn.disabled = true;
    try {
        await descargarArchivo(`/api/reportes/excel?${paramsExcel()}`, 'Ventas.xlsx');
    } catch (e) {
        alert('❌ ' + e.message);
    }
    btn.disabled = false;
};

// ---- Estadística del mes en curso ----
async function cargarEstadisticaMesActual() {
    try {
        const res = await apiFetch('/api/reportes/mensual/actual');
        const d = await res.json();
        if (!res.ok) throw new Error(d.error);
        document.getElementById('mes-actual-label').textContent = `(${d.mes})`;
        document.getElementById('mes-actual-kpis').innerHTML = `
            <div class="kpi-card kpi-blue-border"><span>Ingresos del mes</span><h3 class="txt-blue">${fmt$(d.ingresos_totales)}</h3></div>
            <div class="kpi-card"><span>Tickets</span><h3>${d.cantidad_ventas}</h3></div>
            <div class="kpi-card"><span>Ticket promedio</span><h3>${fmt$(d.ticket_promedio)}</h3></div>
            <div class="kpi-card"><span>Unidades vendidas</span><h3>${d.unidades_vendidas}</h3></div>`;
        document.getElementById('mes-actual-metodos').innerHTML = d.por_metodo.map(m =>
            `<div class="metodo-chip"><span style="color:#64748b">${esc(m.metodo)}:</span><strong style="margin-left:4px">${fmt$(m.total)}</strong></div>`).join('');
        document.getElementById('mes-actual-top').innerHTML = d.top_productos.length
            ? d.top_productos.map(p => `<tr><td>${esc(p.nombre)}</td><td>${p.unidades}</td><td>${fmt$(p.total)}</td></tr>`).join('')
            : `<tr><td colspan="3" style="text-align:center; color:#64748b; padding:1rem;">Todavía no hay ventas este mes.</td></tr>`;
    } catch (e) { console.error(e); }
}

// ---- Archivo mensual ----
function paramsArchivo() {
    const d = document.getElementById('arch-desde').value, h = document.getElementById('arch-hasta').value;
    return `desde=${d}&hasta=${h}`;
}

window.buscarArchivoMensual = async function () {
    const tbody = document.getElementById('arch-tbody');
    if (!tbody) return;
    try {
        const res = await apiFetch(`/api/reportes/mensual/archivo?${paramsArchivo()}`);
        const filas = await res.json();
        if (!res.ok) throw new Error(filas.error);
        tbody.innerHTML = filas.length ? filas.map(f => `
            <tr>
                <td><strong>${esc(f.mes)}</strong></td>
                <td>${f.cantidad_ventas}</td>
                <td>${f.unidades_vendidas}</td>
                <td><strong>${fmt$(f.ingresos_totales)}</strong></td>
                <td>${fmt$(f.ticket_promedio)}</td>
                <td>${f.por_metodo.map(m => `${esc(m.metodo)}: ${fmt$(m.total)}`).join(' · ')}</td>
            </tr>`).join('')
            : `<tr><td colspan="6" style="text-align:center; color:#64748b; padding:1.2rem;">No hay meses archivados en ese rango todavía. Cada mes se archiva solo al terminar.</td></tr>`;
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="6" style="color:#dc2626; text-align:center;">❌ ${esc(e.message)}</td></tr>`;
    }
};

window.limpiarBusquedaArchivo = function () {
    document.getElementById('arch-desde').value = '';
    document.getElementById('arch-hasta').value = '';
    buscarArchivoMensual();
};

window.exportarArchivoMensual = async function () {
    try {
        await descargarArchivo(`/api/reportes/mensual/excel?${paramsArchivo()}`, 'Estadistica_mensual.xlsx');
    } catch (e) {
        alert('❌ ' + e.message);
    }
};

// ---- Historial de tickets ----
window.cargarHistorialTickets = async function () {
    const tbody = document.getElementById('rep-recientes-tbody');
    if (!tbody) return;
    const { desde, hasta } = filtroHistorial;
    let url = '/api/reportes/tickets?ventana=historial';
    if (desde && hasta) url = `/api/reportes/tickets?preset=rango&desde=${desde}&hasta=${hasta}`;
    else if (desde) url = `/api/reportes/tickets?fecha=${desde}`;

    try {
        const res = await apiFetch(url);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        const r = data.rango;
        document.getElementById('hist-sub').textContent = r.modo === 'ventana'
            ? etiquetaVentana(r.unidad, r.desde).replace('Para ver otras fechas, búsquelas por fecha.', 'Los tickets anteriores siguen guardados: búsquelos por fecha.')
            : `Resultado de la búsqueda: ${r.etiqueta}.`;

        const s = data.resumen;
        document.getElementById('hist-resumen').innerHTML =
            `<div class="metodo-chip"><span style="color:#64748b">Tickets:</span><strong style="margin-left:4px">${s.cantidad}</strong></div>` +
            `<div class="metodo-chip"><span style="color:#64748b">Total:</span><strong style="margin-left:4px">${fmt$(s.total)}</strong></div>`;
        document.getElementById('hist-nota').textContent = data.truncado ? `Se muestran los ${data.limite} más recientes de ${s.cantidad}. Acote las fechas para ver el resto (el Excel sí incluye todos).` : '';

        document.getElementById('rep-usuarios-tbody').innerHTML = s.porCajero.length
            ? s.porCajero.map(u => `<tr><td>${esc(u.nombre)}</td><td>${u.ventas}</td><td><strong>${fmt$(u.total)}</strong></td></tr>`).join('')
            : `<tr><td colspan="3" style="text-align:center; color:#64748b;">Sin ventas en este rango.</td></tr>`;

        if (data.tickets.length === 0) {
            tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:1.2rem; color:#64748b;">No hay tickets en este rango.</td></tr>`;
            return;
        }
        const metodos = metodosPagoLista.length ? metodosPagoLista : [{ nombre: 'EFECTIVO' }, { nombre: 'TARJETA' }, { nombre: 'TRANSFERENCIA' }];
        tbody.innerHTML = data.tickets.map(t => {
            const opciones = [...metodos.map(m => m.nombre), ...(metodos.some(m => m.nombre === t.metodo_pago) ? [] : [t.metodo_pago])]
                .map(n => `<option value="${esc(n)}" ${n === t.metodo_pago ? 'selected' : ''}>${esc(n)}</option>`).join('');
            return `
                <tr>
                    <td><strong>#${t.id}</strong></td>
                    <td>${esc(t.fecha.slice(0, 16))}</td>
                    <td style="max-width:300px;">${esc(t.productos_resumen || '—')}</td>
                    <td>${esc(t.cajero)}</td>
                    <td><select class="cell-select" onchange="editarMetodoTicket(${t.id}, this)">${opciones}</select></td>
                    <td><strong>${fmt$(t.total)}</strong></td>
                    <td>${t.cambio !== null && t.cambio !== undefined ? fmt$(t.cambio) : '—'}</td>
                    <td><button type="button" class="btn-outline-sm" style="color:#dc2626; border-color:#fecaca;" title="Anular ticket (devuelve el stock)" onclick="anularTicketReporte(${t.id})"><i class="fa-solid fa-ban"></i></button></td>
                </tr>`;
        }).join('');
    } catch (e) {
        tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; color:#dc2626; padding:1rem;">❌ ${esc(e.message)}</td></tr>`;
    }
};

window.buscarHistorialTickets = function () {
    const desde = document.getElementById('hist-desde').value;
    const hasta = document.getElementById('hist-hasta').value;
    if (!desde) return alert('Elija al menos la fecha "Desde".');
    filtroHistorial = { desde, hasta };
    cargarHistorialTickets();
};

window.limpiarBusquedaHistorial = function () {
    filtroHistorial = { desde: '', hasta: '' };
    document.getElementById('hist-desde').value = '';
    document.getElementById('hist-hasta').value = '';
    cargarHistorialTickets();
};

window.editarMetodoTicket = async function (id, select) {
    const res = await apiFetch(`/api/caja/ventas/${id}/inline`, { method: 'PATCH', body: JSON.stringify({ metodo_pago: select.value }) });
    if (res.ok) {
        select.classList.add('cell-saved');
        setTimeout(() => select.classList.remove('cell-saved'), 600);
        cargarEstadisticaMesActual();
        cargarHistorialTickets();
    } else {
        const d = await res.json().catch(() => ({}));
        alert('❌ ' + (d.error || 'No se pudo actualizar'));
    }
};

window.anularTicketReporte = async function (id) {
    if (!confirm(`¿Anular el ticket #${id}?\nSe devolverán las unidades al inventario y se quitará el ingreso de la caja.`)) return;
    const res = await apiFetch(`/api/caja/ventas/${id}`, { method: 'DELETE' });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return alert('❌ ' + (d.error || 'No se pudo anular'));
    cargarModuloReportes();
};
