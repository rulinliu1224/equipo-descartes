// Historial, planes, usuarios, estado del sistema y ajustes personales.
import { html, dinero, dineroCorto, fechaHora, sinTildes, plural } from '../formato.js';
import { api } from '../../api/api.js';
import { ajustes, sesion } from '../entorno.js';
import * as C from '../componentes.js';

export const estado = { busqueda: '' };

export const INACTIVIDAD = [[0, 'Nunca'], [5, '5 minutos'], [15, '15 minutos'], [30, '30 minutos'], [60, '1 hora']];

/* ---------- Historial general ---------- */
function tablaHistorial() {
  let lista = api.get('/historial');
  const q = sinTildes(estado.busqueda);
  if (q) lista = lista.filter(l => sinTildes(`${l.accion} ${l.usuarioNombre} ${l.clienteNombre ?? ''}`).includes(q));
  if (!lista.length) return C.vacio('Sin resultados');

  const filas = lista.slice(0, 80).map(l => html`
    <tr>
      <td>${fechaHora(l.fecha)}</td>
      <td>${l.usuarioNombre}</td>
      <td class="ajustado">${l.accion}</td>
      <td>${l.clienteId ? C.enlaceCliente(l.clienteId, l.clienteNombre) : html`<span class="muted">—</span>`}</td>
    </tr>`);
  return C.tabla(['Fecha', 'Usuario', 'Operación', 'Cliente'], filas);
}

const vistaHistorial = () => html`
  ${C.cabecera('Historial', 'Registro de operaciones del sistema')}
  <div class="card">
    <div class="toolbar">${C.cajaBusqueda('historial', estado.busqueda, 'Buscar en el historial…')}</div>
    <div id="tabla">${tablaHistorial()}</div>
  </div>`;

/* ---------- Planes ---------- */
function vistaPlanes() {
  const { planes, clientesConPlan, ingresoRecurrente } = api.get('/planes');
  const activos = planes.filter(p => p.activo);

  const fila = p => html`
    <tr>
      <td><b class="medio">${p.nombre}</b></td>
      <td class="ajustado tenue">${p.desc || '—'}</td>
      <td class="num">${dinero(p.precio)}</td>
      <td class="num">${p.nClientes}</td>
      <td class="num">${dineroCorto(p.ingreso)}</td>
      <td>${p.activo ? html`<span class="tag ok">Activo</span>` : html`<span class="tag gris">Archivado</span>`}</td>
      <td>
        <div class="row-actions">
          <button class="btn ghost sm" data-act="editarPlan" data-id="${p.id}">Editar</button>
          <button class="btn ghost sm" data-act="archivarPlan" data-id="${p.id}">${p.activo ? 'Archivar' : 'Activar'}</button>
          <button class="btn ghost sm" data-act="borrarPlan" data-id="${p.id}" ${p.nClientes > 0 && html`disabled title="Tiene clientes asignados"`}>Eliminar</button>
        </div>
      </td>
    </tr>`;

  return html`
    ${C.cabecera('Planes', 'Catálogo de planes de suscripción', html`<button class="btn blue" data-act="nuevoPlan">${C.icono('plus')}Nuevo plan</button>`)}
    <div class="stats-row">
      ${C.indicador('Planes activos', activos.length, C.marca('flat', `${planes.length - activos.length} archivados`))}
      ${C.indicador('Clientes con plan', clientesConPlan, C.marca('flat', 'activos o en pausa'))}
      ${C.indicador('Ingreso recurrente', dineroCorto(ingresoRecurrente), C.marca('up', 'base imponible / mes'))}
    </div>
    <div class="note aviso">Cambiar el precio de un plan solo afecta a las nuevas suscripciones. Los clientes actuales conservan su tarifa pactada, salvo que marques la opción de actualizarlos al editar.</div>
    <div class="card">
      ${C.tabla(['Plan', 'Descripción', C.num('Precio / mes'), C.num('Clientes'), C.num('Ingreso mensual'), 'Estado', ''], planes.map(fila))}
    </div>`;
}

const camposPlan = (p = {}) => html`
  ${C.campo('Nombre del plan', 'nombre', p.nombre, { required: true })}
  ${C.campo('Precio mensual (€, sin IVA)', 'precio', p.precio, { type: 'number', min: 1, step: '0.01', required: true })}
  ${C.areaTexto('Descripción', 'desc', p.desc, 2)}`;

const buscarPlan = id => api.get('/planes').planes.find(p => p.id === id);

function nuevoPlan() {
  C.modal({
    titulo: 'Nuevo plan', boton: 'Crear plan', cuerpo: camposPlan(),
    alEnviar: d => {
      if (C.intentar(() => api.post('/planes', { nombre: d.nombre, precio: d.precio, desc: d.desc })) === false) return false;
      C.confirmarCambio('Plan creado');
    },
  });
}

function editarPlan({ id }) {
  const plan = buscarPlan(id);

  C.modal({
    titulo: `Editar plan · ${plan.nombre}`, boton: 'Guardar cambios',
    cuerpo: html`
      ${camposPlan(plan)}
      ${C.selector(`Clientes actuales (${plan.suscritos})`, 'aplicar', [['no', 'Mantener su tarifa pactada'], ['si', 'Actualizar su tarifa al nuevo precio']], 'no')}`,
    alEnviar: d => {
      const cambios = { nombre: d.nombre, precio: d.precio, desc: d.desc, actualizarClientes: d.aplicar === 'si' };
      if (C.intentar(() => api.put('/planes/' + id, cambios)) === false) return false;
      C.confirmarCambio('Plan actualizado');
    },
  });
}

function archivarPlan({ id }) {
  const resultado = C.intentar(() => api.post(`/planes/${id}/archivado`));
  if (resultado === false) return;
  C.confirmarCambio(resultado.activo ? 'Plan activado' : 'Plan archivado: ya no se ofrece a nuevos clientes');
}

function borrarPlan({ id }) {
  const plan = buscarPlan(id);
  C.preguntar('Eliminar plan', html`¿Eliminar el plan <b>${plan.nombre}</b>?`, 'Eliminar', () => {
    if (C.intentar(() => api.delete('/planes/' + id)) !== false) C.confirmarCambio('Plan eliminado');
  }, true);
}

/* ---------- Usuarios ---------- */
const rolesQuePuedoDar = () => sesion.usuario.rol === 'superadmin' ? Object.entries(C.ROLES) : [['operativo', 'Operativo']];

function vistaUsuarios() {
  const yo = sesion.usuario;
  const soySuper = yo.rol === 'superadmin';
  const fila = u => {
    const soyYo = u.id === yo.id;
    const rol = soySuper && !soyYo
      ? html`<select class="btn ghost sm rol-select" data-cambio="rolUsuario" data-id="${u.id}">${C.opciones(Object.entries(C.ROLES), u.rol)}</select>`
      : C.ROLES[u.rol];
    const puedoDesactivar = !soyYo && (soySuper || u.rol === 'operativo');
    return html`
      <tr>
        <td>${C.persona(u.nombre, u.email)}</td>
        <td>${rol}</td>
        <td>${u.rol === 'operativo' ? u.clientesAsignados : 'Todos'}</td>
        <td>${C.etiqueta('usuario', u.activo)}</td>
        <td><div class="row-actions">${puedoDesactivar && html`<button class="btn ghost sm" data-act="activarUsuario" data-id="${u.id}">${u.activo ? 'Desactivar' : 'Activar'}</button>`}</div></td>
      </tr>`;
  };

  return html`
    ${C.cabecera('Usuarios y permisos', 'Cuentas corporativas y roles', html`<button class="btn blue" data-act="nuevoUsuario">${C.icono('plus')}Invitar usuario</button>`)}
    <div class="card">${C.tabla(['Usuario', 'Rol', 'Clientes asignados', 'Estado', ''], api.get('/usuarios').map(fila))}</div>`;
}

function nuevoUsuario() {
  C.modal({
    titulo: 'Invitar usuario', boton: 'Enviar invitación',
    cuerpo: html`
      ${C.campo('Nombre completo', 'nombre', '', { required: true })}
      ${C.campo('Correo corporativo', 'email', '', { type: 'email', required: true, placeholder: 'nombre@turbineh.com' })}
      ${C.selector('Rol', 'rol', rolesQuePuedoDar(), 'operativo')}
      <p class="seg-note">La contraseña inicial de la demo es <b>demo1234</b>.</p>`,
    alEnviar: d => {
      const creado = C.intentar(() => api.post('/usuarios', { nombre: d.nombre, email: d.email, rol: d.rol }));
      if (creado === false) return false;
      C.confirmarCambio(`Invitación enviada a ${creado.email}`);
    },
  });
}

function activarUsuario({ id }) {
  const resultado = C.intentar(() => api.put(`/usuarios/${id}/activo`));
  if (resultado !== false) C.confirmarCambio(resultado.activo ? 'Usuario activado' : 'Usuario desactivado');
}

/* ---------- Estado del sistema ---------- */
function vistaSistema() {
  const { servicios, procesos, comprobado } = api.get('/sistema');
  const fallando = servicios.filter(s => s.estado !== 'operativo');
  const [clase, mensaje] = fallando.some(s => s.estado === 'caido') ? ['caido', 'Hay servicios caídos']
    : fallando.length ? ['degradado', 'Funcionando con incidencias']
    : ['operativo', 'Todo funciona correctamente'];

  const servicio = s => html`
    <div class="card sys-card">
      <div class="sys-top"><b>${s.nombre}</b>${C.etiqueta('servicio', s.estado)}</div>
      <p>${s.detalle}</p>
      <div class="sys-stats">
        <div><small>Respuesta</small><b>${s.latencia}</b></div>
        <div><small>Uptime 30 días</small><b>${s.uptime}</b></div>
        <div><small>Comprobado</small><b>${fechaHora(s.ultima).split(' · ')[1]}</b></div>
      </div>
    </div>`;

  const proceso = p => html`
    <tr class="click" data-act="verProceso" data-id="${p.id}">
      <td><b class="medio">${p.nombre}</b></td>
      <td>${p.programa}</td>
      <td>${fechaHora(p.ultima)}</td>
      <td>${p.duracion}</td>
      <td>${C.etiqueta('proceso', p.resultado)}</td>
      <td class="ajustado tenue">${p.resumen}${p.sinResolver > 0 && html` · <b class="fuerte">${plural(p.sinResolver, 'incidencia', 'incidencias')}</b>`}</td>
    </tr>`;

  return html`
    ${C.cabecera('Estado del sistema', 'Salud de los servicios conectados y de los procesos automáticos',
      html`<button class="btn blue" data-act="comprobarSistema">${C.icono('repeat')}Comprobar ahora</button>`)}
    <div class="card sys-banner ${clase}">
      <i class="sys-dot"></i>
      <div><b>${mensaje}</b><span>${plural(servicios.length - fallando.length, 'servicio operativo', 'servicios operativos')} de ${servicios.length} · última comprobación ${fechaHora(comprobado)}</span></div>
    </div>
    <div class="sys-grid">${servicios.map(servicio)}</div>
    <div class="card mt14">
      <div class="card-h"><h3>Procesos automáticos</h3><span class="muted">Última ejecución y resultado</span></div>
      ${C.tabla(['Proceso', 'Programación', 'Última ejecución', 'Duración', 'Resultado', 'Resumen'], procesos.map(proceso))}
      <p class="seg-note pie-tabla">Pulsa un proceso para ver su detalle por cliente.</p>
    </div>`;
}

function comprobarSistema() {
  const comprobacion = C.intentar(() => api.post('/sistema/comprobacion'));
  if (comprobacion !== false) C.confirmarCambio(`Comprobación completada: ${comprobacion.operativos} de ${comprobacion.total} servicios operativos`);
}

function verProceso({ id }) {
  const p = api.get('/sistema').procesos.find(x => x.id === id);
  const incidencia = d => html`
    <li>
      <div class="grow"><b>${C.enlaceCliente(d.clienteId, d.clienteNombre)}</b><span class="ajustado">${d.msg}</span></div>
      ${d.resuelto
        ? html`<span class="tag ok">Resuelto</span>`
        : html`
          <span class="tag ${d.nivel === 'error' ? 'mora' : 'pend'}">${d.nivel === 'error' ? 'Error' : 'Aviso'}</span>
          <button type="button" class="btn ghost sm" data-act="resolverProceso" data-proceso="${p.id}" data-id="${d.id}">Marcar como resuelto</button>`}
    </li>`;

  C.modal({
    titulo: p.nombre, ancho: true, boton: null, cancelar: 'Cerrar',
    cuerpo: html`
      <p>Última ejecución: <b>${fechaHora(p.ultima)}</b> · duración ${p.duracion} · ${p.resumen}</p>
      ${p.detalle.length
        ? html`<ul class="list">${p.detalle.map(incidencia)}</ul>`
        : C.vacio('Sin incidencias', 'La última ejecución terminó correctamente para todos los clientes.')}`,
  });
}

function resolverProceso({ proceso, id }) {
  if (C.intentar(() => api.post(`/sistema/procesos/${proceso}/incidencias/${id}/resolucion`)) === false) return;
  C.confirmarCambio('Incidencia resuelta');
  verProceso({ id: proceso });
}

/* ---------- Ajustes personales ---------- */
function vistaAjustes() {
  const yo = sesion.usuario;
  return html`
    ${C.cabecera('Ajustes', 'Cuenta y preferencias')}
    <div class="split">
      ${C.tarjeta('Mi cuenta', html`
        <dl class="dl">
          <dt>Nombre</dt><dd>${yo.nombre}</dd>
          <dt>Correo</dt><dd>${yo.email}</dd>
          <dt>Rol</dt><dd>${C.ROLES[yo.rol]}</dd>
        </dl>
        <div class="mt16"><button class="btn ghost" data-act="cambiarClave">Cambiar contraseña</button></div>`)}
      ${C.tarjeta('Seguridad y datos', html`
        <label class="field"><span>Cierre de sesión por inactividad</span><select data-cambio="inactividad">${C.opciones(INACTIVIDAD, ajustes().inactividad)}</select></label>
        <p class="seg-note mb14">Los datos de esta demostración se guardan solo en este navegador.</p>
        <button class="btn danger" data-act="restablecer">Restablecer datos de demostración</button>`)}
    </div>`;
}

function cambiarClave() {
  const clave = (etiqueta, nombre) => C.campo(etiqueta, nombre, '', { type: 'password', required: true });
  C.modal({
    titulo: 'Cambiar contraseña', boton: 'Cambiar contraseña',
    cuerpo: html`${clave('Contraseña actual', 'actual')}${clave('Nueva contraseña (mín. 8 caracteres)', 'nueva')}${clave('Repite la nueva contraseña', 'repetida')}`,
    alEnviar: d => {
      if (C.intentar(() => api.put('/sesion/clave', { actual: d.actual, nueva: d.nueva, repetida: d.repetida })) === false) return false;
      C.confirmarCambio('Contraseña actualizada');
    },
  });
}

function restablecer() {
  C.preguntar('Restablecer datos', 'Se borrarán todos los cambios y se recuperarán los datos de demostración originales.', 'Restablecer', () => {
    api.post('/datos/restablecimiento');
    location.hash = '#/dashboard';
    C.repintar();
    C.toast('Datos de demostración restablecidos');
  }, true);
}

export default {
  vistas: { historial: vistaHistorial, planes: vistaPlanes, usuarios: vistaUsuarios, sistema: vistaSistema, ajustes: vistaAjustes },
  tablas: { historial: tablaHistorial },
  acciones: {
    nuevoPlan, editarPlan, archivarPlan, borrarPlan,
    nuevoUsuario, activarUsuario,
    comprobarSistema, verProceso, resolverProceso,
    cambiarClave, restablecer,
  },
  cambios: {
    rolUsuario: select => {
      if (C.intentar(() => api.put(`/usuarios/${select.dataset.id}/rol`, { rol: select.value })) === false) return C.repintar();
      C.confirmarCambio('Rol actualizado');
    },
    inactividad: select => {
      api.put('/preferencias/inactividad', { minutos: +select.value });
      C.toast('Preferencia guardada');
    },
  },
};
