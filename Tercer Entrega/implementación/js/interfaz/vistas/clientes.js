// Lista de clientes, ficha, contactos y suscripciones.
import { html, dinero, dineroCorto, fecha, fechaHora, mesLargo, sumarDias, sumarMeses, sumar, diasEntre, diasDelMes, plural, sinTildes, iniciales, porNombre } from '../formato.js';
import { api } from '../../api/api.js';
import { ajustes, esAdmin, hoy, mesActual, sesion } from '../entorno.js';
import * as C from '../componentes.js';
import { tablaIncidencias } from './incidencias.js';

// lo que el usuario tiene seleccionado en estas pantallas
export const estado = { filtro: 'todos', busqueda: '', pestaña: 'resumen', filtroHistorial: 'todo' };

const conEstado = (clientes, valor) => clientes.filter(c => c.estado === valor);

/* ---------- Lista ---------- */
function tablaClientes() {
  let clientes = api.get('/clientes');
  if (estado.filtro !== 'todos') clientes = conEstado(clientes, estado.filtro);
  const q = sinTildes(estado.busqueda);
  if (q) clientes = clientes.filter(c => sinTildes(`${c.nombre} ${c.nif} ${c.email}`).includes(q));
  if (!clientes.length) return C.vacio('Sin resultados', 'Prueba con otro filtro o búsqueda.');

  const filas = [...clientes].sort(porNombre).map(c => html`
    <tr data-href="#/clientes/${c.id}">
      <td>${C.persona(c.nombre, c.nif)}</td>
      <td>${c.sub.plan}</td>
      <td>${c.responsableNombre}</td>
      <td class="num">${dineroCorto(c.sub.tarifa)}</td>
      <td class="num">${c.deuda ? dinero(c.deuda) : html`<span class="muted">—</span>`}</td>
      <td>${C.etiqueta('cliente', c.estado)}</td>
    </tr>`);
  return C.tabla(['Cliente', 'Plan', 'Responsable', C.num('Tarifa'), C.num('Deuda'), 'Estado'], filas);
}

function vistaClientes() {
  const clientes = api.get('/clientes');
  const enBaja = clientes.filter(c => c.estado.startsWith('baja')).length;
  const botones = html`
    <button class="btn ghost" data-act="exportar" data-lista="clientes">${C.icono('down')}Exportar</button>
    <button class="btn blue" data-act="nuevoCliente">${C.icono('plus')}Nuevo cliente</button>`;
  const opciones = [['todos', 'Todos'], ['activo', 'Activos'], ['pausa', 'En pausa'], ['baja_deuda', 'Baja con deuda'], ['baja', 'Baja']];

  return html`
    ${C.cabecera('Clientes', `${conEstado(clientes, 'activo').length} clientes activos · ${enBaja} en baja`, botones)}
    <div class="card">
      <div class="toolbar">
        ${C.filtros('clientes', estado.filtro, opciones)}
        <div class="spacer"></div>
        ${C.cajaBusqueda('clientes', estado.busqueda, 'Buscar cliente…')}
      </div>
      <div id="tabla">${tablaClientes()}</div>
    </div>`;
}

/* ---------- Ficha ---------- */
function proximoCobro(c) {
  if (c.estado === 'activo') return fecha(sumarMeses(mesActual(), 1) + '-01');
  if (c.estado === 'pausa') return `Reanuda el ${fecha(sumarDias(c.sub.pausaHasta, 1))}`;
  return 'Sin recurrencia';
}

function vistaCliente(id) {
  const ficha = C.opcional(() => api.get('/clientes/' + id));
  if (!ficha) {
    return html`
      <div class="crumb"><a href="#/clientes">Clientes</a></div>
      ${C.vacio('Cliente no disponible', 'No existe o no tienes acceso a él.')}`;
  }

  const { cliente: c, incidencias, historial } = ficha;
  const todas = [...ficha.facturas].sort((a, b) => b.emision.localeCompare(a.emision) || b.num.localeCompare(a.num));

  const pestañas = [
    ['resumen', 'Resumen', '', () => pestañaResumen(c, todas.filter(f => f.emitida))],
    ['facturas', 'Facturas', todas.length, () => pestañaFacturas(todas)],
    ['contactos', 'Contactos', c.contactos.length, () => pestañaContactos(c)],
    ['incidencias', 'Incidencias', incidencias.length, () => pestañaIncidencias(incidencias)],
    ['historial', 'Historial', historial.length, () => pestañaHistorial(c, historial)],
  ];
  const [, , , contenido] = pestañas.find(p => p[0] === estado.pestaña);

  return html`
    <div class="crumb"><a href="#/clientes">Clientes</a><span>/</span><span class="actual">${c.nombre}</span></div>
    <div class="detail-head">
      <div class="avatar">${iniciales(c.nombre)}</div>
      <div>
        <h1>${c.nombre}</h1>
        <p>${C.etiqueta('cliente', c.estado)}<span>Plan ${c.sub.plan} · cliente desde ${fecha(c.alta)}</span></p>
      </div>
      <div class="actions">
        <button class="btn ghost" data-act="nuevaIncidencia" data-id="${id}">${C.icono('alert')}Registrar incidencia</button>
        <button class="btn ghost" data-act="menuSuscripcion" data-id="${id}">${C.icono('repeat')}Gestionar suscripción</button>
        <button class="btn blue" data-act="nuevaFactura" data-id="${id}" ${c.estado === 'baja' && 'disabled'}>${C.icono('plus')}Nueva factura</button>
      </div>
    </div>
    <div class="tabs">
      ${pestañas.map(([clave, texto, n]) => html`<a class="${estado.pestaña === clave && 'on'}" data-act="pestaña" data-valor="${clave}">${texto}${n !== '' && html`<sup>${n}</sup>`}</a>`)}
    </div>
    <div>${contenido()}</div>`;
}

function botonesSuscripcion(c) {
  const cambiar = ['cambiarPlan', 'Cambiar plan'];
  const baja = ['baja', 'Dar de baja', 'danger'];
  if (c.estado === 'activo') return [cambiar, ['pausar', 'Pausar'], ['descuento', 'Descuento'], baja];
  if (c.estado === 'pausa') return [cambiar, ['reanudar', 'Reanudar'], baja];
  return [['reactivar', 'Reactivar cliente']];
}

function pestañaResumen(c, facturas) {
  const pagadas = facturas.filter(f => f.estado === 'cobrada' && f.pagadaEn);
  const plazo = pagadas.length ? Math.round(sumar(pagadas, f => diasEntre(f.emision, f.pagadaEn)) / pagadas.length) : null;
  const porCobrar = facturas.filter(f => f.estado !== 'cobrada');
  const [año, mes, dia] = hoy().split('-').map(Number);
  const diasMes = diasDelMes(año, mes);
  const verPestaña = (valor, texto) => html`<a class="link-act" data-act="pestaña" data-valor="${valor}">${texto}</a>`;

  const datos = html`
    <dl class="dl">
      <dt>Razón social</dt><dd>${c.nombre}</dd>
      <dt>NIF</dt><dd>${c.nif}</dd>
      <dt>Dirección</dt><dd>${c.direccion || '—'}</dd>
      <dt>Email fact.</dt><dd>${c.email}</dd>
      <dt>Teléfono</dt><dd>${c.telefono || '—'}</dd>
      <dt>Responsable</dt><dd>${c.responsableNombre}</dd>
      <dt>Método de pago</dt><dd>${c.metodoPago}</dd>
      <dt>Alta</dt><dd>${fecha(c.alta)}</dd>
    </dl>`;

  const contactos = c.contactos.slice(0, 3).map(k => html`
    <div class="contact">
      <div class="avatar">${iniciales(k.nombre)}</div>
      <div class="grow"><b>${k.nombre}</b><span>${k.cargo}</span></div>
      ${k.principal && html`<span class="tag azul">Principal</span>`}
    </div>`);

  const descuento = c.sub.descuento;
  const suscripcion = html`
    <div class="plan-box">
      <div>
        <div class="big">${c.sub.plan}</div>
        <span class="tenue">${dinero(c.sub.tarifa)} / mes + IVA · próximo cobro: ${proximoCobro(c)}</span>
        ${descuento && html`<div class="mt6"><span class="tag azul">Descuento ${descuento.pct} % · ${plural(descuento.meses, 'mes restante', 'meses restantes')}</span></div>`}
      </div>
      <div class="botonera">
        ${botonesSuscripcion(c).map(([accion, texto, clase]) => html`<button class="btn ${clase || 'ghost'}" data-act="${accion}" data-id="${c.id}">${texto}</button>`)}
      </div>
    </div>
    ${c.estado === 'activo' && html`
      <div class="bar mt16"><i style="width:${Math.round(dia / diasMes * 100)}%"></i></div>
      <div class="ciclo"><span>Ciclo actual · ${mesLargo(mesActual())}</span><span>Día ${dia} de ${diasMes}</span></div>`}`;

  const ultimas = facturas.slice(0, 4).map(f => html`
    <tr data-href="#/facturas/${f.id}">
      <td>${f.num}</td>
      <td>${fecha(f.emision)}</td>
      <td class="num">${dinero(f.total)}</td>
      <td>${C.etiqueta('factura', f.estado)}</td>
    </tr>`);

  return html`
    <div class="cols">
      <div class="stack">
        ${C.tarjeta('Datos del cliente', datos, { extra: html`<a class="link-act" data-act="editarCliente" data-id="${c.id}">Editar</a>` })}
        ${C.tarjeta('Contactos', contactos, { extra: verPestaña('contactos', 'Ver todos') })}
      </div>
      <div class="stack">
        <div class="stats-row sin-margen">
          ${C.indicador('Facturado en total', dineroCorto(sumar(facturas, f => f.total)), C.marca('up', plural(facturas.length, 'factura', 'facturas')))}
          ${C.indicador('Pendiente de cobro', dineroCorto(sumar(porCobrar, f => f.total)),
            C.marca(porCobrar.length ? 'flat' : 'up', porCobrar.length ? plural(porCobrar.length, 'factura', 'facturas') : 'al corriente'))}
          ${C.indicador('Plazo medio de pago', plazo === null ? '—' : `${plazo} días`, C.marca('flat', 'desde la emisión'))}
        </div>
        ${c.estado === 'baja_deuda' && html`<div class="note bad sin-margen">Baja con deuda: no se generan más facturas, pero el recobro de las pendientes sigue activo.</div>`}
        ${C.tarjeta('Suscripción', suscripcion, { extra: html`<a class="link-act" data-act="menuSuscripcion" data-id="${c.id}">Gestionar</a>` })}
        <div class="card">
          <div class="card-h"><h3>Últimas facturas</h3>${verPestaña('facturas', 'Ver todas')}</div>
          <div class="card-tabla">
            ${facturas.length
              ? C.tabla(['Nº', 'Emisión', C.num('Importe'), 'Estado'], ultimas)
              : C.vacio('Sin facturas todavía', 'La primera se generará con la facturación recurrente.')}
          </div>
        </div>
      </div>
    </div>`;
}

function pestañaFacturas(facturas) {
  const filas = facturas.map(f => html`
    <tr data-href="#/facturas/${f.id}">
      <td>${f.numero}</td>
      <td>${fecha(f.emision)}</td>
      <td>${fecha(f.vence)}</td>
      <td class="num">${dinero(f.total)}</td>
      <td>${C.etiqueta('factura', f.estado)}</td>
    </tr>`);
  return html`<div class="card">${facturas.length ? C.tabla(['Nº', 'Emisión', 'Vencimiento', C.num('Importe'), 'Estado'], filas) : C.vacio('Sin facturas')}</div>`;
}

function pestañaContactos(c) {
  const ficha = k => html`
    <div class="card contact-card">
      <div class="avatar">${iniciales(k.nombre)}</div>
      <b>${k.nombre}</b>
      <span class="rol">${k.cargo || '—'} ${k.principal && html`· <span class="tag azul fina">Principal</span>`}</span>
      <div>${C.icono('mail', 's14')} ${k.email}</div>
      <div>${C.icono('phone', 's14')} ${k.tel || '—'}</div>
      <div class="row-actions mt10">
        ${!k.principal && html`<button class="btn ghost sm" data-act="contactoPrincipal" data-id="${c.id}" data-contacto="${k.id}">Hacer principal</button>`}
        <button class="btn ghost sm" data-act="borrarContacto" data-id="${c.id}" data-contacto="${k.id}" ${c.contactos.length < 2 && 'disabled'}>Eliminar</button>
      </div>
    </div>`;

  return html`
    <div class="barra-derecha"><button class="btn ghost" data-act="nuevoContacto" data-id="${c.id}">${C.icono('plus')}Añadir contacto</button></div>
    <div class="contact-grid">${c.contactos.map(ficha)}</div>`;
}

function pestañaIncidencias(incidencias) {
  return html`<div class="card">${incidencias.length ? tablaIncidencias(incidencias, false) : C.vacio('Sin incidencias', 'Este cliente no tiene incidencias registradas.')}</div>`;
}

function pestañaHistorial(c, historial) {
  const FILTROS = [['todo', 'Todo'], ['comentario', 'Comentarios'], ['facturacion', 'Facturación'], ['suscripcion', 'Suscripción'], ['incidencia', 'Incidencias'], ['aprobacion', 'Aprobaciones'], ['datos', 'Datos']];
  const visibles = historial.filter(l => estado.filtroHistorial === 'todo' || l.tipo === estado.filtroHistorial);

  const comentario = l => html`
    <li class="h-item h-coment">
      <div class="avatar">${iniciales(l.usuarioNombre)}</div>
      <div class="h-body">
        <div class="h-meta"><b>${l.usuarioNombre}</b> · comentario<small>${fechaHora(l.fecha)}</small></div>
        <div class="h-text">${l.accion}</div>
      </div>
    </li>`;
  const evento = l => html`
    <li class="h-item h-${l.tipo}">
      <i class="h-dot"></i>
      <div class="h-body">
        <div class="h-text">${l.accion}</div>
        <div class="h-meta">${l.usuarioNombre}<small>${fechaHora(l.fecha)}</small></div>
      </div>
    </li>`;

  return html`
    <div class="cols-h">
      <div class="card">
        <div class="card-h"><h3>Historial de ${c.nombre}</h3><span class="muted">${plural(historial.length, 'entrada', 'entradas')}</span></div>
        <div class="toolbar sin-linea">
          <div class="chips varias-lineas">
            ${FILTROS.map(([valor, texto]) => html`<span class="chip ${estado.filtroHistorial === valor && 'on'}" data-act="filtrarHistorial" data-valor="${valor}">${texto}</span>`)}
          </div>
        </div>
        <div class="card-b">
          ${visibles.length
            ? html`<ul class="hist">${visibles.map(l => l.tipo === 'comentario' ? comentario(l) : evento(l))}</ul>`
            : C.vacio('Sin entradas', 'No hay nada registrado con este filtro.')}
        </div>
      </div>
      <div class="card comment-box">
        <div class="card-h"><h3>Añadir comentario</h3></div>
        <div class="card-b">
          <textarea id="nuevo-comentario" rows="5" placeholder="Anota una llamada, un acuerdo con el cliente, una duda… Quedará guardado en su historial."></textarea>
          <button class="btn blue mt10" data-act="comentar" data-id="${c.id}">${C.icono('plus')}Añadir al historial</button>
          <p class="seg-note">Todo lo que ocurre con el cliente (facturas, pagos, cambios de suscripción, incidencias) se registra aquí automáticamente.</p>
        </div>
      </div>
    </div>`;
}

/* ---------- Suscripciones ---------- */
function vistaSuscripciones() {
  const clientes = api.get('/clientes');
  const activos = conEstado(clientes, 'activo');
  const filas = [...clientes].sort(porNombre).map(c => html`
    <tr data-href="#/clientes/${c.id}">
      <td>${C.persona(c.nombre)}</td>
      <td>${c.sub.plan}${c.sub.descuento && html` <span class="tag azul">−${c.sub.descuento.pct} %</span>`}</td>
      <td class="num">${dinero(c.sub.tarifa)}</td>
      <td>${fecha(c.sub.inicio)}</td>
      <td>${proximoCobro(c)}</td>
      <td>${C.etiqueta('cliente', c.estado)}</td>
    </tr>`);

  return html`
    ${C.cabecera('Suscripciones', 'Planes, tarifas y recurrencia', html`<button class="btn blue" data-act="nuevoCliente">${C.icono('plus')}Nueva suscripción</button>`)}
    <div class="stats-row">
      ${C.indicador('Ingreso recurrente mensual', dineroCorto(sumar(activos, c => c.sub.tarifa)), C.marca('up', 'base imponible'))}
      ${C.indicador('Suscripciones activas', activos.length, C.marca('flat', `${conEstado(clientes, 'pausa').length} en pausa`))}
      ${C.indicador('Próxima facturación', fecha(sumarMeses(mesActual(), 1) + '-01'), C.marca('flat', plural(activos.length, 'factura', 'facturas')))}
    </div>
    <div class="card">${C.tabla(['Cliente', 'Plan', C.num('Tarifa mensual'), 'Inicio', 'Próximo cobro', 'Estado'], filas)}</div>`;
}

/* ---------- Alta y edición ---------- */
const planesActivos = () => api.get('/planes').planes.filter(p => p.activo);
const opcionesResponsable = () => api.get('/usuarios/directorio').filter(u => u.activo).map(u => [u.id, u.nombre]);

// planes que se pueden elegir; incluye el actual aunque esté archivado
function opcionesPlan(actual) {
  const planes = planesActivos();
  const lista = planes.map(p => [p.nombre, `${p.nombre} · ${dineroCorto(p.precio)}`]);
  if (actual && !planes.some(p => p.nombre === actual)) lista.unshift([actual, `${actual} · archivado`]);
  return lista;
}

function nuevoCliente() {
  const { nombre: plan, precio } = planesActivos()[0];
  const yo = sesion.usuario;
  const responsable = esAdmin()
    ? C.selector('Responsable', 'responsable', opcionesResponsable(), yo.id)
    : html`<input type="hidden" name="responsable" value="${yo.id}">`;

  C.modal({
    titulo: 'Nuevo cliente', ancho: true, boton: 'Crear cliente',
    cuerpo: html`
      <div class="frow">${C.campo('Razón social', 'nombre', '', { required: true })}${C.campo('NIF', 'nif', '', { required: true })}</div>
      ${C.campo('Dirección', 'direccion')}
      <div class="frow">${C.campo('Email de facturación', 'email', '', { type: 'email', required: true })}${C.campo('Teléfono', 'telefono')}</div>
      <div class="frow">
        ${C.selector('Plan', 'plan', opcionesPlan(), plan, { 'data-cambio': 'precioDelPlan' })}
        ${C.campo('Tarifa mensual (€)', 'tarifa', precio, { type: 'number', min: 1, step: '0.01', required: true })}
      </div>
      <div class="frow">${responsable}${C.campo('Fecha de alta', 'alta', hoy(), { type: 'date', required: true })}</div>
      <div class="frow">${C.campo('Contacto principal', 'kNombre', '', { required: true })}${C.campo('Cargo', 'kCargo')}</div>
      <div class="frow">${C.campo('Email del contacto', 'kEmail', '', { type: 'email', required: true })}${C.campo('Teléfono del contacto', 'kTel')}</div>`,
    alEnviar: d => {
      const creado = C.intentar(() => api.post('/clientes', d));
      if (creado === false) return false;
      estado.pestaña = 'resumen';
      location.hash = '#/clientes/' + creado.id;
      C.confirmarCambio('Cliente creado');
    },
  });
}

function editarCliente({ id }) {
  const c = api.get('/clientes/' + id).cliente;
  C.modal({
    titulo: 'Editar cliente', ancho: true,
    cuerpo: html`
      <div class="frow">${C.campo('Razón social', 'nombre', c.nombre, { required: true })}${C.campo('NIF', 'nif', c.nif, { required: true })}</div>
      ${C.campo('Dirección', 'direccion', c.direccion)}
      <div class="frow">${C.campo('Email de facturación', 'email', c.email, { type: 'email', required: true })}${C.campo('Teléfono', 'telefono', c.telefono)}</div>
      <div class="frow">
        ${C.selector('Método de pago', 'metodoPago', ajustes().metodosPago.map(m => [m, m]), c.metodoPago)}
        ${esAdmin() && C.selector('Responsable', 'responsable', opcionesResponsable(), c.responsable)}
      </div>`,
    alEnviar: d => {
      if (C.intentar(() => api.put('/clientes/' + id, d)) === false) return false;
      C.confirmarCambio('Datos actualizados');
    },
  });
}

/* ---------- Contactos ---------- */
function nuevoContacto({ id }) {
  C.modal({
    titulo: 'Añadir contacto',
    cuerpo: html`
      ${C.campo('Nombre', 'nombre', '', { required: true })}
      ${C.campo('Cargo', 'cargo')}
      <div class="frow">${C.campo('Email', 'email', '', { type: 'email', required: true })}${C.campo('Teléfono', 'tel')}</div>`,
    alEnviar: d => {
      if (C.intentar(() => api.post(`/clientes/${id}/contactos`, d)) === false) return false;
      C.confirmarCambio('Contacto añadido');
    },
  });
}

function borrarContacto({ id, contacto }) {
  const c = api.get('/clientes/' + id).cliente;
  const k = c.contactos.find(x => x.id === contacto);
  C.preguntar('Eliminar contacto', html`¿Eliminar a <b>${k.nombre}</b> de los contactos de ${c.nombre}?`, 'Eliminar', () => {
    if (C.intentar(() => api.delete(`/clientes/${id}/contactos/${contacto}`)) !== false) C.confirmarCambio('Contacto eliminado');
  }, true);
}

function contactoPrincipal({ id, contacto }) {
  if (C.intentar(() => api.post(`/clientes/${id}/contactos/${contacto}/principal`)) !== false) C.confirmarCambio('Contacto principal actualizado');
}

/* ---------- Cambios de suscripción ---------- */
// un administrador aplica el cambio; un operativo lo pide
function enviarCambio(ruta, cuerpo) {
  const respuesta = C.intentar(() => api.post(ruta, cuerpo));
  if (respuesta === false) return false;
  C.confirmarCambio(respuesta.aplicado ? 'Cambio aplicado' : 'Solicitud enviada a aprobaciones');
}

function menuSuscripcion({ id }) {
  const c = api.get('/clientes/' + id).cliente;
  const cambiar = ['cambiarPlan', 'repeat', 'Cambiar plan o tarifa'];
  const baja = ['baja', 'x', 'Dar de baja'];
  const acciones = c.estado === 'activo' ? [cambiar, ['pausar', 'clock', 'Pausar la suscripción'], ['descuento', 'card', 'Aplicar un descuento'], baja]
    : c.estado === 'pausa' ? [cambiar, ['reanudar', 'clock', 'Reanudar la suscripción'], baja]
    : [['reactivar', 'repeat', 'Reactivar al cliente']];

  C.modal({
    titulo: `Suscripción de ${c.nombre}`, boton: null, cancelar: 'Cerrar',
    cuerpo: html`<div class="bigbtns">${acciones.map(([accion, icono, texto]) => html`<button type="button" class="btn ghost" data-act="${accion}" data-id="${id}">${C.icono(icono)}${texto}</button>`)}</div>`,
  });
}

function cambiarPlan({ id }) {
  const c = api.get('/clientes/' + id).cliente;
  C.modal({
    titulo: 'Cambiar plan o tarifa', boton: esAdmin() ? 'Aplicar cambio' : 'Solicitar aprobación',
    cuerpo: html`
      ${!esAdmin() && html`<div class="note">El cambio se enviará a la bandeja de aprobaciones y no se aplicará hasta que lo apruebe un administrador.</div>`}
      ${C.selector('Plan', 'plan', opcionesPlan(c.sub.plan), c.sub.plan, { 'data-cambio': 'precioDelPlan' })}
      ${C.campo('Tarifa mensual (€)', 'tarifa', c.sub.tarifa, { type: 'number', min: 1, step: '0.01', required: true })}`,
    alEnviar: d => enviarCambio(`/clientes/${id}/cambio-plan`, { plan: d.plan, tarifa: d.tarifa }),
  });
}

function descuento({ id }) {
  C.modal({
    titulo: 'Aplicar descuento', boton: esAdmin() ? 'Aplicar descuento' : 'Solicitar aprobación',
    cuerpo: html`
      ${!esAdmin() && html`<div class="note">Los descuentos necesitan la aprobación de un administrador.</div>`}
      <div class="frow">
        ${C.campo('Descuento (%)', 'pct', 10, { type: 'number', min: 1, max: 100, required: true })}
        ${C.campo('Durante (meses)', 'meses', 3, { type: 'number', min: 1, max: 24, required: true })}
      </div>`,
    alEnviar: d => enviarCambio(`/clientes/${id}/descuento`, { pct: d.pct, meses: d.meses }),
  });
}

function pausar({ id }) {
  C.modal({
    titulo: 'Pausar suscripción', boton: 'Pausar',
    cuerpo: html`
      <p>Durante la pausa no se generan facturas recurrentes. Se reactiva automáticamente al terminar.</p>
      <div class="frow">
        ${C.campo('Desde', 'desde', hoy(), { type: 'date', required: true })}
        ${C.campo('Hasta', 'hasta', '', { type: 'date', required: true })}
      </div>
      ${C.campo('Motivo', 'motivo')}`,
    alEnviar: d => {
      if (C.intentar(() => api.post(`/clientes/${id}/pausa`, { desde: d.desde, hasta: d.hasta, motivo: d.motivo })) === false) return false;
      C.confirmarCambio('Suscripción pausada');
    },
  });
}

function reanudar({ id }) {
  C.preguntar('Reanudar suscripción', '¿Reanudar la suscripción ahora?', 'Reanudar', () => {
    if (C.intentar(() => api.post(`/clientes/${id}/reanudacion`)) !== false) C.confirmarCambio('Suscripción reanudada');
  });
}

function baja({ id }) {
  const { deuda } = api.get('/clientes/' + id).cliente;
  C.modal({
    titulo: 'Dar de baja', peligro: true, boton: 'Confirmar baja',
    cuerpo: html`
      ${deuda
        ? html`<div class="note warn">Este cliente tiene <b>${dinero(deuda)}</b> pendientes de pago. Se dejarán de generar facturas, pero el recobro seguirá activo y quedará en estado «Baja con deuda».</div>`
        : html`<div class="note">Se dejarán de generar facturas recurrentes para este cliente.</div>`}
      ${C.campo('Fecha efectiva', 'fecha', hoy(), { type: 'date', required: true })}
      ${C.areaTexto('Motivo de la baja', 'motivo', '', 2)}`,
    alEnviar: d => {
      const registrada = C.intentar(() => api.post(`/clientes/${id}/baja`, { fecha: d.fecha, motivo: d.motivo }));
      if (registrada === false) return false;
      C.confirmarCambio(registrada.conDeuda ? 'Baja registrada con deuda pendiente' : 'Baja registrada');
    },
  });
}

function reactivar({ id }) {
  C.preguntar('Reactivar cliente', 'El cliente volverá a estado Activo y se retomará la facturación recurrente.', 'Reactivar', () => {
    if (C.intentar(() => api.post(`/clientes/${id}/reactivacion`)) !== false) C.confirmarCambio('Cliente reactivado');
  });
}

export default {
  vistas: {
    clientes: id => id ? vistaCliente(id) : vistaClientes(),
    suscripciones: vistaSuscripciones,
  },
  tablas: { clientes: tablaClientes },
  acciones: {
    nuevoCliente, editarCliente, nuevoContacto, borrarContacto, contactoPrincipal,
    menuSuscripcion, cambiarPlan, descuento, pausar, reanudar, baja, reactivar,
    pestaña: ({ valor }) => { estado.pestaña = valor; C.repintar(); },
    filtrarHistorial: ({ valor }) => { estado.filtroHistorial = valor; C.repintar(); },
    comentar: ({ id }) => {
      const texto = C.$('#nuevo-comentario')?.value.trim();
      if (!texto) return C.toast('Escribe el comentario antes de añadirlo', true);
      if (C.intentar(() => api.post(`/clientes/${id}/comentarios`, { texto })) !== false) C.confirmarCambio('Comentario añadido al historial');
    },
  },
  cambios: {
    // al elegir un plan se rellena su precio
    precioDelPlan: select => {
      const plan = planesActivos().find(p => p.nombre === select.value);
      if (plan) select.form.elements.tarifa.value = plan.precio;
    },
  },
};
