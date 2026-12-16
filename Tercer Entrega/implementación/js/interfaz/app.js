// Arranque: navegación, sesión, cabecera y eventos.
import { html, dinero, plural, sinTildes, iniciales } from './formato.js';
import { api, iniciarApi } from '../api/api.js';
import { ajustes, esAdmin, sesion } from './entorno.js';
import * as C from './componentes.js';
import inicio from './vistas/inicio.js';
import clientes, { estado as estadoClientes } from './vistas/clientes.js';
import facturas, { estado as estadoFacturas } from './vistas/facturas.js';
import aprobaciones from './vistas/aprobaciones.js';
import incidencias, { estado as estadoIncidencias } from './vistas/incidencias.js';
import informes from './vistas/informes.js';
import administracion, { estado as estadoHistorial } from './vistas/administracion.js';
import parametros from './vistas/parametros.js';

const { $, $$ } = C;
const SESION = 'turbineh-usuario';

// cada archivo de vistas aporta sus pantallas, tablas, acciones y cambios
const modulos = [inicio, clientes, facturas, aprobaciones, incidencias, informes, administracion, parametros];
const juntar = parte => Object.assign({}, ...modulos.map(m => m[parte]));
const vistas = juntar('vistas');
const tablas = juntar('tablas');
const cambios = juntar('cambios');
const estados = { clientes: estadoClientes, facturas: estadoFacturas, incidencias: estadoIncidencias, historial: estadoHistorial };

/* ---------- Navegación ---------- */
let pantallaActual = '';

const permitido = rol => !rol || (rol === 'admin' ? esAdmin() : sesion.usuario.rol === rol);

function pintar() {
  if (!sesion.usuario) return;
  // si el foco está dentro de la vista, se suelta antes de borrarla
  if ($('#vista').contains(document.activeElement)) document.activeElement.blur();

  const [ruta = 'dashboard', id] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const enlace = $(`#nav a[href="#/${ruta}"]`);
  if (!permitido(enlace?.dataset.rol)) {
    location.hash = '#/dashboard';
    return;
  }

  const pantalla = `${ruta}/${id || ''}`;
  const esNueva = pantalla !== pantallaActual;
  if (esNueva && ruta === 'clientes') Object.assign(estadoClientes, { pestaña: 'resumen', filtroHistorial: 'todo' });
  pantallaActual = pantalla;

  const contenido = $('#contenido');
  const desplazamiento = contenido.scrollTop;
  $('#vista').innerHTML = (vistas[ruta] || vistas.dashboard)(id);
  contenido.scrollTop = esNueva ? 0 : desplazamiento;

  $$('#nav a').forEach(a => a.classList.toggle('on', a === enlace));
  pintarMarco();
}

// menú según el rol, contadores y punto de avisos
function pintarMarco() {
  $$('#nav a[data-rol]').forEach(a => a.hidden = !permitido(a.dataset.rol));
  const contador = (selector, n) => {
    $(selector).textContent = n;
    $(selector).hidden = !n;
  };
  const resumen = api.get('/avisos');
  contador('#cnt-aprobaciones', resumen.aprobacionesPendientes);
  contador('#cnt-incidencias', resumen.incidenciasActivas);
  $('#punto-avisos').hidden = avisos(resumen).length === 0;
}

/* ---------- Avisos y menú "Crear" ---------- */
function avisos(resumen = api.get('/avisos')) {
  const lista = [];
  const aviso = (n, uno, varios, texto, enlace) => { if (n) lista.push([plural(n, uno, varios), texto, enlace]); };

  if (esAdmin()) {
    aviso(resumen.aprobacionesPendientes, 'aprobación pendiente', 'aprobaciones pendientes', 'Requieren tu decisión', '#/aprobaciones');
  }
  aviso(resumen.incidenciasSinAsignar, 'incidencia sin asignar', 'incidencias sin asignar', 'Asígnalas a un usuario', '#/incidencias');

  const fallando = resumen.serviciosFallando;
  if (fallando.length) {
    const como = fallando[0].estado === 'caido' ? 'caído' : 'degradado';
    lista.push([`${fallando.map(s => s.nombre).join(', ')}: ${como}`, 'Revisa el estado del sistema', '#/sistema']);
  }

  aviso(resumen.borradores, 'borrador sin emitir', 'borradores sin emitir', 'Termina y emite tus facturas', '#/facturas');
  aviso(resumen.vencidas, 'factura vencida', 'facturas vencidas', 'Recobro pendiente', '#/cobros');
  return lista;
}

const ocultarDesplegables = () => $$('.pop, .results').forEach(p => p.hidden = true);

function alternar(selector, contenido) {
  const caja = $(selector);
  const abrir = caja.hidden;
  ocultarDesplegables();
  if (!abrir) return;
  caja.innerHTML = contenido;
  caja.hidden = false;
}

function verAvisos() {
  const lista = avisos();
  alternar('#pop-avisos', html`
    <h6>Notificaciones</h6>
    ${lista.length
      ? lista.map(([titulo, texto, enlace]) => html`<a class="item" href="${enlace}"><i></i><div>${titulo}<small>${texto}</small></div></a>`)
      : html`<div class="empty">Sin novedades</div>`}`);
}

function verCrear() {
  const opcion = (accion, icono, texto) => html`<a class="item" data-act="${accion}">${C.icono(icono)}${texto}</a>`;
  alternar('#pop-crear', html`
    ${opcion('nuevaFactura', 'file', 'Nueva factura')}
    ${opcion('nuevoCliente', 'users', 'Nuevo cliente')}
    ${opcion('nuevaIncidencia', 'alert', 'Nueva incidencia')}`);
}

/* ---------- Buscador ---------- */
function buscar(texto) {
  const caja = $('#resultados');
  if (sinTildes(texto.trim()).length < 2) {
    caja.hidden = true;
    return;
  }
  const hallado = api.get('/busqueda', { q: texto });

  const clientesHallados = hallado.clientes.map(c => html`
    <a class="res" href="#/clientes/${c.id}">
      <div class="avatar">${iniciales(c.nombre)}</div>
      <div>${c.nombre}<small>${c.nif} · ${C.nombreEstado('cliente', c.estado)}</small></div>
    </a>`);
  const facturasHalladas = hallado.facturas.map(f => html`
    <a class="res" href="#/facturas/${f.id}">
      ${C.icono('file')}<div>${f.numero}<small>${f.clienteNombre} · ${dinero(f.total)}</small></div>
    </a>`);
  const incidenciasHalladas = hallado.incidencias.map(i => html`
    <a class="res" data-act="abrirIncidencia" data-id="${i.id}">
      ${C.icono('alert')}<div>${i.id} · ${i.titulo}<small>${i.clienteNombre}</small></div>
    </a>`);

  const grupo = (titulo, lista) => lista.length > 0 && html`<h6>${titulo}</h6>${lista}`;
  const hay = clientesHallados.length + facturasHalladas.length + incidenciasHalladas.length;
  caja.innerHTML = hay
    ? html`${grupo('Clientes', clientesHallados)}${grupo('Facturas', facturasHalladas)}${grupo('Incidencias', incidenciasHalladas)}`
    : html`<div class="empty">Sin resultados para «${texto}»</div>`;
  caja.hidden = false;
}

/* ---------- Sesión ---------- */
let temporizador;

// cierra la sesión tras un rato sin actividad
function reiniciarTemporizador() {
  clearTimeout(temporizador);
  if (!sesion.usuario) return;
  const minutos = ajustes().inactividad;
  if (minutos) temporizador = setTimeout(() => salir('Sesión cerrada por inactividad.'), minutos * 60000);
}

function mostrarErrorAcceso(mensaje) {
  $('#login-err').textContent = mensaje || '';
  $('#login-err').hidden = !mensaje;
}

function abrirSesion(usuario) {
  sesion.usuario = usuario;
  sessionStorage.setItem(SESION, usuario.id);
  $('#login').classList.add('out');
  $('#app').hidden = false;
  $('#yo-nombre').textContent = usuario.nombre;
  $('#yo-rol').textContent = C.ROLES[usuario.rol];
  $('#yo-iniciales').textContent = iniciales(usuario.nombre);
  if (!location.hash) location.hash = '#/dashboard';
  pantallaActual = '';
  pintar();
  reiniciarTemporizador();
}

function entrar(evento) {
  evento.preventDefault();
  const acceso = C.intentarSilencioso(() => api.post('/sesion', { email: $('#l-email').value, clave: $('#l-pass').value }));
  if (acceso.error) return mostrarErrorAcceso(acceso.error);

  mostrarErrorAcceso();
  // cada sesión empieza sin filtros
  Object.assign(estadoClientes, { filtro: 'todos', busqueda: '' });
  Object.assign(estadoFacturas, { filtro: 'todas', busqueda: '' });
  Object.assign(estadoIncidencias, { filtro: 'todas', busqueda: '' });
  estadoHistorial.busqueda = '';
  abrirSesion(acceso.resultado);
}

function salir(mensaje) {
  if (sesion.usuario) api.delete('/sesion');
  sesion.usuario = null;
  clearTimeout(temporizador);
  sessionStorage.removeItem(SESION);
  C.cerrarModal();
  ocultarDesplegables();
  $('#app').hidden = true;
  $('#login').classList.remove('out');
  $('#l-pass').value = '';
  mostrarErrorAcceso(mensaje);
  history.replaceState(null, '', location.pathname);
}

/* ---------- Acciones generales ---------- */
function recuperarClave() {
  C.modal({
    titulo: 'Recuperar contraseña', boton: 'Enviar enlace',
    cuerpo: html`
      <p>Te enviaremos un enlace de restablecimiento con caducidad a tu correo corporativo.</p>
      ${C.campo('Correo corporativo', 'email', '', { type: 'email', required: true, placeholder: 'nombre@turbineh.com' })}`,
    alEnviar: d => {
      if (C.intentar(() => api.post('/sesion/recuperacion', { email: d.email })) === false) return false;
      C.toast('Si la cuenta existe, recibirás un enlace en unos minutos');
    },
  });
}

function exportar({ lista }) {
  const archivo = api.get('/exportaciones/' + lista);
  C.descargarCSV(archivo.filas, archivo.nombre);
  C.toast('Archivo CSV descargado');
}

const acciones = {
  ...juntar('acciones'),
  cerrarModal: C.cerrarModal,
  verAvisos,
  verCrear,
  exportar,
  olvidada: recuperarClave,
  salir: () => salir(),
  filtrar: ({ pantalla, valor }) => { estados[pantalla].filtro = valor; pintar(); },
  accesoDemo: ({ email }) => {
    $('#l-email').value = email;
    $('#l-pass').value = 'demo1234';
    $('#login-form').requestSubmit();
  },
};

/* ---------- Eventos ---------- */
function alPulsar(e) {
  const boton = e.target.closest('[data-act]');
  if (boton) {
    const accion = boton.dataset.act;
    if (accion !== 'verAvisos' && accion !== 'verCrear') ocultarDesplegables();
    e.preventDefault();
    acciones[accion](boton.dataset);
    return;
  }

  const fila = e.target.closest('[data-href]');
  if (fila && !e.target.closest('a, button')) {
    location.hash = fila.dataset.href;
  } else if (e.target.closest('.res')) {
    ocultarDesplegables();
    $('#buscador').value = '';
  } else if (!e.target.closest('.anchor, .search-wrap')) {
    ocultarDesplegables();
  }
}

function alEscribir(e) {
  const pantalla = e.target.dataset.q;
  if (pantalla) {
    estados[pantalla].busqueda = e.target.value;
    $('#tabla').innerHTML = tablas[pantalla]();
  }
  if (e.target.id === 'buscador') buscar(e.target.value);
}

function alTeclear(e) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && sesion.usuario) {
    e.preventDefault();
    $('#buscador').focus();
  }
  if (e.key === 'Escape') {
    C.cerrarModal();
    ocultarDesplegables();
  }
  if (e.key === 'Enter' && e.target.id === 'buscador') $('#resultados .res')?.click();
}

async function arrancar() {
  try {
    await iniciarApi();
  } catch {
    mostrarErrorAcceso('No se han podido leer los datos. Abre la aplicación desde un servidor (ver LEEME.md).');
    return;
  }

  $('#login-form').addEventListener('submit', entrar);
  document.addEventListener('click', alPulsar);
  document.addEventListener('input', alEscribir);
  document.addEventListener('keydown', alTeclear);
  document.addEventListener('change', e => cambios[e.target.dataset.cambio]?.(e.target));
  document.addEventListener('repintar', () => { pintar(); reiniciarTemporizador(); });
  window.addEventListener('hashchange', pintar);
  ['click', 'keydown', 'mousemove'].forEach(tipo => document.addEventListener(tipo, reiniciarTemporizador, { passive: true }));

  // recargar la página mantiene la sesión
  const guardada = sessionStorage.getItem(SESION);
  const restaurada = guardada && C.intentarSilencioso(() => api.post('/sesion/restauracion', { usuarioId: guardada }));
  if (restaurada?.resultado) abrirSesion(restaurada.resultado);
}

arrancar();
