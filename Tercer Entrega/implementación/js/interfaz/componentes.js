// Piezas de pantalla que usan varias vistas.
import { html, iniciales, sumar, dineroCorto, conComa } from './formato.js';
import { ErrorApi } from '../api/api.js';
import { NOMBRES, nombreEstado } from '../comun/nombres-estado.js';

export const $ = (selector, raiz = document) => raiz.querySelector(selector);
export const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];

// app.js escucha este evento y vuelve a dibujar la pantalla
export const repintar = () => document.dispatchEvent(new Event('repintar'));

// tras un cambio en el servidor: se vuelve a dibujar la pantalla y se avisa
export function confirmarCambio(mensaje) {
  repintar();
  if (mensaje) toast(mensaje);
}

// Hace una llamada a la API. Si el servidor la rechaza, avisa y devuelve false (el formulario sigue abierto).
export function intentar(llamada) {
  try {
    return llamada();
  } catch (e) {
    if (e instanceof ErrorApi) return error(e.message);
    throw e;
  }
}

// Como intentar, pero sin avisar: devuelve { resultado } o { error: mensaje } (para la pantalla de acceso)
export function intentarSilencioso(llamada) {
  try {
    return { resultado: llamada() };
  } catch (e) {
    if (e instanceof ErrorApi) return { error: e.message };
    throw e;
  }
}

// Lee algo que puede no existir o no estar permitido: devuelve null en lugar de fallar
export function opcional(llamada) {
  try {
    return llamada();
  } catch (e) {
    if (e instanceof ErrorApi) return null;
    throw e;
  }
}

export function toast(mensaje, esError = false) {
  const caja = document.createElement('div');
  caja.className = esError ? 'toast err' : 'toast';
  caja.textContent = mensaje;
  $('#toasts').appendChild(caja);
  setTimeout(() => caja.remove(), 3600);
}

// para usar dentro de una validación: avisa y deja el formulario abierto
export function error(mensaje) {
  toast(mensaje, true);
  return false;
}

/* ---------- Elementos ---------- */
export const icono = (nombre, clase = 's16') => html`<svg class="ico ${clase}"><use href="iconos.svg#i-${nombre}"/></svg>`;

// El color de cada estado; cómo se llama lo pone js/comun/nombres-estado.js
const COLORES = {
  factura: { cobrada: 'ok', pendiente: 'pend', mora: 'mora', borrador: 'gris', aprobacion: 'azul', parcial: 'pend', disputa: 'azul' },
  cliente: { activo: 'ok', pausa: 'azul', baja_deuda: 'mora', baja: 'gris' },
  incidencia: { abierta: 'azul', curso: 'pend', resuelta: 'ok', cerrada: 'gris' },
  prioridad: { alta: 'mora', media: 'pend', baja: 'gris' },
  aprobacion: { pendiente: 'pend', aprobada: 'ok', rechazada: 'mora' },
  servicio: { operativo: 'ok', degradado: 'pend', caido: 'mora' },
  proceso: { ok: 'ok', aviso: 'pend', error: 'mora' },
  usuario: { true: 'ok', false: 'gris' },
};

export { nombreEstado };
export const opcionesEstado = grupo => Object.entries(NOMBRES[grupo]);
export const etiqueta = (grupo, valor) => html`<span class="tag ${COLORES[grupo][valor]}">${nombreEstado(grupo, valor)}</span>`;

export const ROLES = NOMBRES.rol;

export const cabecera = (titulo, subtitulo, botones = '') => html`
  <div class="head">
    <div><h1>${titulo}</h1><p>${subtitulo}</p></div>
    <div class="actions">${botones}</div>
  </div>`;

export const tarjeta = (titulo, contenido, { extra = '', clase = '' } = {}) => html`
  <div class="card ${clase}">
    <div class="card-h"><h3>${titulo}</h3>${extra}</div>
    <div class="card-b">${contenido}</div>
  </div>`;

// cifra destacada: título, valor, etiqueta de color y nota
export const indicador = (titulo, valor, marca = '', nota = '') => html`
  <div class="card kpi">
    <div class="lbl">${titulo}</div>
    <div class="val">${valor}</div>${marca}${nota && html`<small>${nota}</small>`}
  </div>`;

export const marca = (color, texto) => html`<span class="delta ${color}">${texto}</span>`;

export const vacio = (titulo, texto = '') => html`<div class="empty"><b>${titulo}</b>${texto}</div>`;

export const persona = (nombre, detalle = '') => html`
  <div class="who">
    <div class="avatar">${iniciales(nombre)}</div>
    <div>${nombre}${detalle && html`<small>${detalle}</small>`}</div>
  </div>`;

export const enlaceCliente = (id, nombre) => id ? html`<a class="linkc" href="#/clientes/${id}">${nombre}</a>` : '—';

// columnas: ['Nombre', { texto: 'Importe', num: true }]; filas: <tr> ya montados
export const tabla = (columnas, filas, clase = '') => html`
  <table class="${clase}">
    <thead><tr>${columnas.map(c => typeof c === 'string' ? html`<th>${c}</th>` : html`<th class="num">${c.texto}</th>`)}</tr></thead>
    <tbody>${filas}</tbody>
  </table>`;

export const num = texto => ({ texto, num: true });

// filtros en forma de botones redondos
export const filtros = (pantalla, activo, opciones) => html`
  <div class="chips">
    ${opciones.map(([valor, texto]) => html`<span class="chip ${activo === valor && 'on'}" data-act="filtrar" data-pantalla="${pantalla}" data-valor="${valor}">${texto}</span>`)}
  </div>`;

export const cajaBusqueda = (pantalla, valor, ayuda) => html`
  <label class="search corta">${icono('search')}<input data-q="${pantalla}" placeholder="${ayuda}" value="${valor}"></label>`;

export const botonesAprobar = (id, orden) => {
  const botones = {
    no: html`<button class="no" title="Rechazar" data-act="resolver" data-id="${id}" data-valor="rechazada">${icono('x', 's14')}</button>`,
    si: html`<button class="yes" title="Aprobar" data-act="resolver" data-id="${id}" data-valor="aprobada">${icono('check', 's14')}</button>`,
  };
  return html`<div class="mini">${botones.no}${botones.si}</div>`;
};

/* ---------- Campos de formulario ---------- */
// extra: atributos HTML, por ejemplo { type: 'date', required: true }
const atributos = extra => Object.entries(extra)
  .filter(([, v]) => v !== false && v !== undefined)
  .map(([k, v]) => v === true ? html` ${k}` : html` ${k}="${v}"`);

export const opciones = (lista, actual) =>
  lista.map(([valor, texto]) => html`<option value="${valor}" ${String(valor) === String(actual) && 'selected'}>${texto}</option>`);

export const campo = (etiqueta, nombre, valor = '', extra = {}) => html`
  <label class="field"><span>${etiqueta}</span><input name="${nombre}" value="${valor}"${atributos(extra)}></label>`;

export const selector = (etiqueta, nombre, lista, actual = '', extra = {}) => html`
  <label class="field"><span>${etiqueta}</span><select name="${nombre}"${atributos(extra)}>${opciones(lista, actual)}</select></label>`;

export const areaTexto = (etiqueta, nombre, valor = '', filas = 3) => html`
  <label class="field"><span>${etiqueta}</span><textarea name="${nombre}" rows="${filas}">${valor}</textarea></label>`;

/* ---------- Ventanas ---------- */
export function cerrarModal() {
  $$('.modal-back').forEach(m => m.remove());
}

// alEnviar recibe los campos; si devuelve false la ventana no se cierra
export function modal({ titulo, cuerpo, boton = 'Guardar', peligro = false, ancho = false, cancelar = 'Cancelar', otroBoton, alEnviar }) {
  cerrarModal();
  const fondo = document.createElement('div');
  fondo.className = 'modal-back';
  fondo.innerHTML = html`
    <form class="modal ${ancho && 'wide'}" autocomplete="off">
      <h2>${titulo}</h2>
      <div class="m-body">${cuerpo}</div>
      <div class="m-foot">
        <button type="button" class="btn ghost" data-act="cerrarModal">${cancelar}</button>
        ${otroBoton && html`<button type="submit" value="${otroBoton.valor}" class="btn ghost">${otroBoton.texto}</button>`}
        ${boton && html`<button type="submit" value="principal" class="btn ${peligro ? 'danger' : 'blue'}">${boton}</button>`}
      </div>
    </form>`;

  fondo.addEventListener('mousedown', e => { if (e.target === fondo) cerrarModal(); });
  $('form', fondo).addEventListener('submit', e => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.target));
    datos.boton = e.submitter?.value ?? 'principal';
    if (alEnviar?.(datos) !== false) cerrarModal();
  });

  document.body.appendChild(fondo);
  $('input:not([readonly]), select, textarea', fondo)?.focus();
}

export function preguntar(titulo, texto, boton, alAceptar, peligro = false) {
  modal({ titulo, cuerpo: html`<p>${texto}</p>`, boton, peligro, alEnviar: () => { alAceptar(); } });
}

/* ---------- Descarga CSV ---------- */
export function descargarCSV(filas, nombre) {
  const texto = filas.map(fila => fila.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
  const enlace = document.createElement('a');
  enlace.href = URL.createObjectURL(new Blob(['﻿' + texto], { type: 'text/csv;charset=utf-8' }));
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

/* ---------- Gráficos ---------- */
export const leyenda = html`
  <div class="legend">
    <span><i class="azul"></i>Facturado</span>
    <span><i class="negro"></i>Cobrado</span>
  </div>`;

// barras: [{ nombre, titulo, facturado, cobrado }]
export function graficoBarras(barras) {
  const bruto = Math.max(...barras.map(b => b.facturado), 1) / 4;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map(k => k * potencia).find(p => p >= bruto);
  const y = valor => 200 - valor / (paso * 4) * 180;
  const hueco = 660 / barras.length;
  const grueso = Math.min(22, hueco / 3);

  const lineas = [0, 1, 2, 3, 4].map(i => {
    const valor = paso * i;
    const texto = valor >= 1000 ? conComa(valor / 1000) + 'k' : valor;
    return html`<line x1="40" x2="700" y1="${y(valor)}" y2="${y(valor)}" stroke="${i ? '#17171712' : '#17171730'}"/><text x="0" y="${y(valor) + 4}">${texto}</text>`;
  });

  const barra = (x, valor, color, titulo) =>
    html`<rect x="${x}" y="${y(valor)}" width="${grueso}" height="${200 - y(valor)}" rx="3" fill="${color}"><title>${titulo}</title></rect>`;

  const columnas = barras.map((b, i) => {
    const centro = 40 + hueco * (i + 0.5);
    return html`
      ${barra(centro - grueso - 1, b.facturado, '#1976fe', `${b.titulo} · facturado ${dineroCorto(b.facturado)}`)}
      ${barra(centro + 1, b.cobrado, '#171717', `${b.titulo} · cobrado ${dineroCorto(b.cobrado)}`)}
      <text x="${centro}" y="220" text-anchor="middle">${b.nombre}</text>`;
  });

  return html`<svg class="chart" viewBox="0 0 700 230" preserveAspectRatio="none">${lineas}${columnas}</svg>`;
}

// partes: [{ nombre, n, color }]
export function graficoAnillo(partes, subtitulo) {
  const suma = sumar(partes, p => p.n);
  const todo = suma || 1;
  const vuelta = 2 * Math.PI * 46;
  let recorrido = 0;

  const arcos = partes.filter(p => p.n).map(p => {
    const largo = p.n / todo * vuelta;
    const arco = html`<circle cx="60" cy="60" r="46" fill="none" stroke="${p.color}" stroke-width="14" stroke-dasharray="${largo} ${vuelta - largo}" stroke-dashoffset="${-recorrido}" transform="rotate(-90 60 60)"/>`;
    recorrido += largo;
    return arco;
  });

  return html`
    <svg class="donut" viewBox="0 0 120 120" width="150" height="150">
      <circle cx="60" cy="60" r="46" fill="none" stroke="#edf4ff" stroke-width="14"/>
      ${arcos}
      <text x="60" y="60" text-anchor="middle" class="donut-center">${suma}</text>
      <text x="60" y="76" text-anchor="middle" class="donut-sub">${subtitulo}</text>
    </svg>
    <ul class="donut-list">
      ${partes.map(p => html`<li><span><i style="background:${p.color}"></i>${p.nombre}</span><span>${p.n} · ${Math.round(p.n / todo * 100)} %</span></li>`)}
    </ul>`;
}
