// Rutas de clientes, contactos, suscripciones y planes.
import { PERMISOS } from '../comun/permisos.js';
import { sumar } from '../comun/numeros.js';
import { Cliente, Plan, comandoCambioDePlan, comandoDescuento } from '../backend/clientes-suscripciones/index.js';
import { Incidencia, historial } from '../backend/control-seguimiento/index.js';
import { historialDTO, incidenciaDTO } from './dtos.js';

const conSuscripcion = c => c.estado === 'activo' || c.estado === 'pausa';
const gestionarPlanes = { permiso: PERMISOS.GESTIONAR_PLANES };

function planDTO(registro) {
  const conPlan = Cliente.todos().filter(c => c.sub.plan === registro.nombre);
  return {
    ...registro,
    nClientes: conPlan.length,
    suscritos: conPlan.filter(conSuscripcion).length,
    ingreso: sumar(conPlan.filter(c => c.estado === 'activo'), c => c.sub.tarifa),
  };
}

export function rutasDeClientes(def) {
  const cliente = ({ usuario, params }) => Cliente.buscar(params.id, usuario);

  /* ---------- Clientes ---------- */
  def('GET', '/clientes', ({ usuario }) => Cliente.visibles(usuario).map(r => new Cliente(r).aDTO()));

  // la ficha: el cliente con todo lo suyo
  def('GET', '/clientes/:id', ctx => {
    const c = cliente(ctx);
    return {
      cliente: c.aDTO(),
      facturas: c.consultarFacturas().map(f => f.aDTO()),
      incidencias: Incidencia.deCliente(c.id).map(incidenciaDTO),
      historial: historial.deCliente(c.id).map(historialDTO),
    };
  });

  def('POST', '/clientes', ({ usuario, cuerpo }) => {
    // un operativo solo puede crear clientes a su nombre
    const responsable = usuario.esAdministrador() ? cuerpo.responsable : usuario.id;
    return { id: Cliente.crear({ ...cuerpo, responsable }).id };
  });

  def('PUT', '/clientes/:id', ctx => {
    const { usuario, cuerpo } = ctx;
    cliente(ctx).editar({ ...cuerpo, responsable: usuario.esAdministrador() ? cuerpo.responsable : undefined });
  });

  def('POST', '/clientes/:id/comentarios', ctx => cliente(ctx).comentar(ctx.cuerpo.texto));

  /* ---------- Contactos ---------- */
  def('POST', '/clientes/:id/contactos', ctx => cliente(ctx).agregarContacto(ctx.cuerpo));
  def('DELETE', '/clientes/:id/contactos/:contacto', ctx => cliente(ctx).eliminarContacto(ctx.params.contacto));
  def('POST', '/clientes/:id/contactos/:contacto/principal', ctx => cliente(ctx).hacerPrincipal(ctx.params.contacto));

  /* ---------- Suscripción ---------- */
  // un administrador aplica el cambio; un operativo lo pide (y devuelve false)
  def('POST', '/clientes/:id/cambio-plan', ctx => {
    const comando = comandoCambioDePlan(cliente(ctx), ctx.cuerpo.plan, ctx.cuerpo.tarifa);
    return { aplicado: ctx.usuario.solicitarOAplicar(comando) };
  });

  def('POST', '/clientes/:id/descuento', ctx => {
    const comando = comandoDescuento(cliente(ctx), ctx.cuerpo.pct, ctx.cuerpo.meses);
    return { aplicado: ctx.usuario.solicitarOAplicar(comando) };
  });

  def('POST', '/clientes/:id/pausa', ctx => cliente(ctx).suscripcion.pausar(ctx.cuerpo.desde, ctx.cuerpo.hasta, ctx.cuerpo.motivo));
  def('POST', '/clientes/:id/reanudacion', ctx => cliente(ctx).suscripcion.reanudar());
  def('POST', '/clientes/:id/baja', ctx => ({ conDeuda: cliente(ctx).darDeBaja({ fechaBaja: ctx.cuerpo.fecha, motivo: ctx.cuerpo.motivo }) }));
  def('POST', '/clientes/:id/reactivacion', ctx => cliente(ctx).reactivar());

  /* ---------- Planes ---------- */
  def('GET', '/planes', () => {
    const clientes = Cliente.todos();
    return {
      planes: Plan.todos().map(planDTO),
      clientesConPlan: clientes.filter(conSuscripcion).length,
      ingresoRecurrente: sumar(clientes.filter(c => c.estado === 'activo'), c => c.sub.tarifa),
    };
  });

  def('POST', '/planes', ({ cuerpo }) => Plan.crear(cuerpo), gestionarPlanes);
  def('PUT', '/planes/:id', ({ params, cuerpo }) => Plan.buscar(params.id).editar(cuerpo), gestionarPlanes);
  def('POST', '/planes/:id/archivado', ({ params }) => ({ activo: Plan.buscar(params.id).alternarArchivado() }), gestionarPlanes);
  def('DELETE', '/planes/:id', ({ params }) => Plan.buscar(params.id).eliminar(), gestionarPlanes);
}
