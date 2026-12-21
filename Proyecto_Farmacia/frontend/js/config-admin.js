// ==========================================
// CONFIGURACIÓN (solo ADMIN / SUPERADMIN): ciclos automáticos, copias y borrado de datos
// ==========================================
const NOMBRE_CICLO = { DIA: 'cada día', SEMANA: 'cada semana', MES: 'cada mes', ANIO: 'cada año' };

window.cargarConfigAdmin = async function () {
    try {
        const res = await apiFetch('/api/config');
        const c = await res.json();
        if (!res.ok) throw new Error(c.error);
        document.getElementById('cfg-ciclo').value = c.ciclo_reinicio;
        document.getElementById('cfg-hora').value = String(c.hora_reinicio).padStart(5, '0');
        document.getElementById('cfg-historial').value = c.ocultar_historial;
        document.getElementById('cfg-estado').textContent =
            `Ciclo vigente desde ${c.inicioCiclo.slice(0, 16)}. El próximo reinicio ocurre ${NOMBRE_CICLO[c.ciclo_reinicio]} a las ${c.hora_reinicio}.`;
    } catch (e) {
        document.getElementById('cfg-estado').textContent = '❌ ' + e.message;
    }
    cargarListaBackups();
    actualizarAvisoBorrado();
};

window.guardarConfigCiclos = async function () {
    const body = {
        ciclo_reinicio: document.getElementById('cfg-ciclo').value,
        hora_reinicio: document.getElementById('cfg-hora').value || '00:00',
        ocultar_historial: document.getElementById('cfg-historial').value
    };
    const res = await apiFetch('/api/config', { method: 'PUT', body: JSON.stringify(body) });
    const d = await res.json();
    if (!res.ok) return alert('❌ ' + d.error);
    cargarConfigAdmin();
    alert('✅ Configuración guardada.');
};

async function cargarListaBackups() {
    try {
        const res = await apiFetch('/api/admin/backups');
        const d = await res.json();
        if (!res.ok) throw new Error(d.error);
        document.getElementById('cfg-carpeta-backups').textContent = `Carpeta: ${d.carpeta}`;
        document.getElementById('cfg-lista-backups').innerHTML = d.copias.length
            ? d.copias.map(b => `<li><span>${esc(b.nombre)}</span><span>${(b.bytes / 1024).toFixed(0)} KB</span></li>`).join('')
            : '<li>Todavía no hay copias. Se crean solas en cada reinicio de ciclo y antes de borrar datos.</li>';
    } catch (e) {
        document.getElementById('cfg-lista-backups').innerHTML = `<li style="color:#dc2626">❌ ${esc(e.message)}</li>`;
    }
}

window.crearBackupAhora = async function () {
    const res = await apiFetch('/api/admin/backup', { method: 'POST' });
    const d = await res.json();
    if (!res.ok) return alert('❌ ' + d.error);
    cargarListaBackups();
};

// ---------- Borrado ----------
window.actualizarAvisoBorrado = function () {
    const alcance = document.getElementById('del-alcance').value;
    const rango = document.getElementById('del-rango').value;
    document.getElementById('del-fechas-grupo').classList.toggle('hidden', rango !== 'fechas');

    const que = { ambos: 'los tickets y los movimientos de caja', ventas: 'los tickets de venta', caja: 'los movimientos de caja' }[alcance];
    const cuando = {
        ciclo_actual: 'del período que se ve ahora',
        anterior_ciclo: 'anteriores al período actual',
        fechas: 'del rango de fechas elegido',
        todo: 'de todas las fechas'
    }[rango];
    let txt = `Se borrarán ${que} ${cuando}. Antes se crea una copia de seguridad automática. ` +
        `Borrar NO devuelve el stock al inventario (para eso use «Anular ticket» en el Punto de Venta o en Reportes). ` +
        `La estadística de los meses ya terminados se conserva; la del mes en curso se recalcula con los tickets que queden.`;
    document.getElementById('del-aviso').textContent = txt;

    const ok = document.getElementById('del-confirmacion').value === 'BORRAR';
    const fechasOk = rango !== 'fechas' || (document.getElementById('del-desde').value && document.getElementById('del-hasta').value);
    document.getElementById('btn-borrar').disabled = !(ok && fechasOk);
};

document.addEventListener('DOMContentLoaded', () => {
    ['del-desde', 'del-hasta'].forEach(id => document.getElementById(id)?.addEventListener('change', actualizarAvisoBorrado));
});

window.ejecutarBorrado = async function () {
    const body = {
        alcance: document.getElementById('del-alcance').value,
        rango: document.getElementById('del-rango').value,
        desde: document.getElementById('del-desde').value,
        hasta: document.getElementById('del-hasta').value,
        borrarEstadisticas: document.getElementById('del-estadisticas').checked,
        confirmacion: document.getElementById('del-confirmacion').value
    };
    if (!confirm('Esta acción no se puede deshacer desde el programa (solo restaurando la copia de seguridad). ¿Continuar?')) return;

    const btn = document.getElementById('btn-borrar');
    btn.disabled = true;
    const res = await apiFetch('/api/admin/borrar', { method: 'POST', body: JSON.stringify(body) });
    const d = await res.json();
    const out = document.getElementById('del-resultado');
    if (!res.ok) {
        out.style.color = '#dc2626';
        out.textContent = '❌ ' + d.error;
        return actualizarAvisoBorrado();
    }
    out.style.color = '#059669';
    out.textContent = `✅ Listo: ${d.ventasBorradas} ticket(s), ${d.movimientosBorrados} movimiento(s) de caja y ${d.estadisticasBorradas} mes(es) de estadística borrados. Copia previa: ${d.backup}`;
    document.getElementById('del-confirmacion').value = '';
    actualizarAvisoBorrado();
    cargarListaBackups();
};
