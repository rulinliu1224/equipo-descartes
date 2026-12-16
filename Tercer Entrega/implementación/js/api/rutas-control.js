// Rutas de control y seguimiento (aprobaciones, incidencias, informes, historial, estado del sistema)
// y las consultas que reúnen datos de varios componentes (panel, búsqueda, avisos).
import { PERMISOS } from '../comun/permisos.js';
import { hoy, mesActual, horaActual } from '../comun/reloj.js';
import { sinTildes } from '../comun/numeros.js';
import { nombreCliente } from '../comun/directorio.js';
import { ErrorDominio, ErrorPermiso } from '../comun/errores.js';
import { Cliente } from '../backend/clientes-suscripciones/index.js';
import { Factura } from '../backend/facturacion-cobros/index.js';
import { Aprobacion, Incidencia, Informe, estadoSistema, generarPanel, historial } from '../backend/control-seguimiento/index.js';
import { alcance, aprobacionDTO, historialDTO, incidenciaDTO } from './dtos.js';

const consultarSistema = { permiso: PERMISOS.CONSULTAR_SISTEMA };

export function rutasDeControl(def) {
  const facturasEmitidas = usuario => Factura.emitidasVisibles(usuario).map(f => f.aDTO());
  const incidenciasVisibles = usuario => Incidencia.visibles(alcance(usuario));

  /* ---------- Aprobaciones ---------- */
  def('GET', '/aprobaciones', ({ usuario }) => Aprobacion.visibles(alcance(usuario)).map(aprobacionDTO));

  // valor: 'aprobada' o 'rechazada'. Nadie resuelve su propia solicitud: lo comprueba el Proxy con "solicitante".
  def('POST', '/aprobaciones/:id/resolucion', ({ usuario, params, cuerpo }) => {
    const aprobacion = Aprobacion.buscar(params.id);
    if (cuerpo.valor === 'aprobada') aprobacion.aprobar(usuario);
    else aprobacion.rechazar(usuario, cuerpo.comentario);
  }, { permiso: PERMISOS.RESOLVER_APROBACIONES, solicitante: ({ params }) => Aprobacion.buscar(params.id).registro.solicitadaPor });

  /* ---------- Incidencias ---------- */
  def('GET', '/incidencias', ({ usuario }) => incidenciasVisibles(usuario).map(incidenciaDTO));

  def('POST', '/incidencias', ({ usuario, cuerpo }) => {
    Cliente.buscar(cuerpo.clienteId, usuario);
    return { id: Incidencia.crear(cuerpo).registro.id };
  });

  def('PUT', '/incidencias/:id', ({ usuario, params, cuerpo }) => {
    const incidencia = Incidencia.buscar(params.id);
    if (!incidenciasVisibles(usuario).includes(incidencia.registro)) throw new ErrorPermiso('No tienes acceso a esta incidencia');
    return { cambiado: incidencia.actualizar(cuerpo) };
  });

  /* ---------- Informes ---------- */
  const generar = ({ usuario, consulta }) => new Informe(consulta.parametros).generar(facturasEmitidas(usuario));

  def('GET', '/informes/resultado', generar);
  def('GET', '/informes/periodo', ({ consulta }) => new Informe(consulta.parametros).periodo());

  def('GET', '/informes/csv', ctx => {
    const informe = generar(ctx);
    if (informe.error) throw new ErrorDominio(informe.error);
    if (!informe.facturas.length) throw new ErrorDominio('Sin registros para los criterios seleccionados');
    return new Informe(ctx.consulta.parametros).exportarCSV(ctx.consulta.tipo, informe);
  });

  def('GET', '/informes/guardados', ({ usuario }) => Informe.guardados(usuario));

  def('POST', '/informes', ({ usuario, cuerpo }) => {
    const nombre = cuerpo.nombre.trim();
    if (!nombre) throw new ErrorDominio('Ponle un nombre al informe');
    new Informe(cuerpo.parametros).guardar(nombre, usuario.esAdministrador() && cuerpo.compartido);
  });

  def('DELETE', '/informes/:id', ({ usuario, params }) => {
    const informe = Informe.guardados(usuario).find(r => r.id === params.id);
    if (!informe || (informe.creadoPor !== usuario.id && !usuario.esAdministrador())) throw new ErrorPermiso('No puedes eliminar este informe');
    Informe.eliminar(params.id);
  });

  // listados completos de lo que el usuario puede ver
  def('GET', '/exportaciones/facturas', ({ usuario }) => Informe.exportarFacturas(facturasEmitidas(usuario)));
  def('GET', '/exportaciones/clientes', ({ usuario }) => Informe.exportarClientes(Cliente.visibles(usuario).map(r => new Cliente(r).aDTO())));

  /* ---------- Historial ---------- */
  def('GET', '/historial', ({ usuario }) => historial.visibles(alcance(usuario)).map(historialDTO));
  def('GET', '/parametros/cambios', () => historial.cambiosDeParametros(6).map(historialDTO));

  /* ---------- Estado del sistema ---------- */
  def('GET', '/sistema', () => {
    const estado = estadoSistema.consultar();
    const conNombres = d => ({ ...d, clienteNombre: nombreCliente(d.clienteId) });
    return { ...estado, procesos: estado.procesos.map(p => ({ ...p, detalle: p.detalle.map(conNombres) })) };
  }, consultarSistema);

  def('POST', '/sistema/comprobacion', () => estadoSistema.comprobar(), consultarSistema);

  def('POST', '/sistema/procesos/:proceso/incidencias/:detalle/resolucion',
    ({ params }) => estadoSistema.resolverIncidencia(params.proceso, params.detalle), consultarSistema);

  /* ---------- Consultas que reúnen varios componentes ---------- */
  def('GET', '/reloj', () => ({ hoy: hoy(), mes: mesActual(), hora: horaActual() }));

  def('GET', '/panel', ({ usuario }) => {
    const entorno = alcance(usuario);
    return generarPanel({
      facturas: facturasEmitidas(usuario),
      clientes: Cliente.visibles(usuario),
      aprobaciones: Aprobacion.visibles(entorno).map(aprobacionDTO),
      actividad: historial.visibles(entorno).map(historialDTO),
    });
  });

  // buscador de la cabecera: hasta 4 resultados de cada tipo
  def('GET', '/busqueda', ({ usuario, consulta }) => {
    const q = sinTildes(consulta.q.trim());
    const coincide = (...campos) => sinTildes(campos.join(' ')).includes(q);
    const primeros = lista => lista.slice(0, 4);

    return {
      clientes: primeros(Cliente.visibles(usuario).filter(c => coincide(c.nombre, c.nif))).map(c => ({ id: c.id, nombre: c.nombre, nif: c.nif, estado: c.estado })),
      facturas: primeros(Factura.visibles(usuario).map(f => f.aDTO()).filter(f => coincide(f.numero) || coincide(f.cliente.nombre)))
        .map(f => ({ id: f.id, numero: f.numero, clienteNombre: f.cliente.nombre, total: f.total })),
      incidencias: primeros(incidenciasVisibles(usuario).filter(i => coincide(i.id, i.titulo)))
        .map(i => ({ id: i.id, titulo: i.titulo, clienteNombre: nombreCliente(i.clienteId) })),
    };
  });

  // números para el menú y las notificaciones
  def('GET', '/avisos', ({ usuario }) => {
    const incidencias = incidenciasVisibles(usuario);
    const facturas = Factura.visibles(usuario);
    return {
      aprobacionesPendientes: Aprobacion.visibles(alcance(usuario)).filter(a => a.estado === 'pendiente').length,
      incidenciasActivas: incidencias.filter(i => i.estado === 'abierta' || i.estado === 'curso').length,
      incidenciasSinAsignar: incidencias.filter(i => !i.asignadaA && i.estado === 'abierta').length,
      serviciosFallando: usuario.esAdministrador() ? estadoSistema.serviciosFallando().map(s => ({ nombre: s.nombre, estado: s.estado })) : [],
      borradores: facturas.filter(f => f.estado.clave === 'borrador').length,
      vencidas: facturas.filter(f => f.estado.clave === 'mora').length,
    };
  });
}
