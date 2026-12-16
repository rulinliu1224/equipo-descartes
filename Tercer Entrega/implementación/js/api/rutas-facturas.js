// Rutas de facturas, cobros y facturación recurrente.
import { PERMISOS } from '../comun/permisos.js';
import { Cliente } from '../backend/clientes-suscripciones/index.js';
import { ComprobantePago, Factura } from '../backend/facturacion-cobros/index.js';
import { TareasProgramadas } from '../backend/tareas-programadas.js';

export function rutasDeFacturas(def) {
  const factura = ({ usuario, params }) => Factura.buscar(params.id, usuario);

  // lo que la interfaz necesita saber de una factura recién guardada
  const resultado = (f, estado) => ({ id: f.registro.id, numero: f.numero, resultado: estado });

  // un usuario solo factura a clientes que puede ver
  const datosDeFactura = ({ usuario, cuerpo }) => {
    Cliente.buscar(cuerpo.clienteId, usuario);
    return { clienteId: cuerpo.clienteId, emision: cuerpo.emision, vence: cuerpo.vence, lineas: cuerpo.lineas };
  };

  def('GET', '/facturas', ({ usuario }) => Factura.visibles(usuario).map(f => f.aDTO()));
  def('GET', '/facturas/:id', ctx => factura(ctx).aDTO());

  // emitir: true emite la factura (o la envía a aprobación); false la deja en borrador
  def('POST', '/facturas', ctx => {
    const { usuario, cuerpo } = ctx;
    const datos = datosDeFactura(ctx);
    const f = usuario.generarFactura(Cliente.buscar(datos.clienteId), datos.emision, datos.vence, datos.lineas, cuerpo.emitir);
    return resultado(f, cuerpo.emitir ? f.emitir() : 'borrador');
  });

  def('PUT', '/facturas/:id', ctx => {
    const f = factura(ctx);
    f.editarBorrador(datosDeFactura(ctx), ctx.cuerpo.emitir);
    return resultado(f, ctx.cuerpo.emitir ? f.emitir() : 'borrador');
  });

  def('POST', '/facturas/:id/emision', ctx => {
    const f = factura(ctx);
    return resultado(f, f.emitir());
  });

  def('DELETE', '/facturas/:id', ctx => factura(ctx).descartar());

  def('POST', '/facturas/:id/pagos', ctx => {
    const f = factura(ctx);
    f.registrarPago(new ComprobantePago({ importe: f.importePendiente(), fecha: ctx.cuerpo.fecha, medio: ctx.cuerpo.metodo }));
  });

  def('POST', '/facturas/:id/recordatorios', ctx => {
    const f = factura(ctx);
    f.enviarRecordatorio();
    return { destino: f.cliente.registro.email };
  });

  def('POST', '/facturacion/recurrente', () => ({ generadas: new TareasProgramadas().generarFacturasRecurrentes() }),
    { permiso: PERMISOS.GENERAR_RECURRENTES });
}
