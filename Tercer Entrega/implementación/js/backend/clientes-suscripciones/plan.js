// Catálogo de planes de suscripción.
import { baseDatos } from '../../comun/base-datos.js';
import { dineroCorto } from '../../comun/dinero.js';
import { sinTildes, aNumero } from '../../comun/numeros.js';
import { ErrorDominio, ErrorNoEncontrado } from '../../comun/errores.js';
import { historial } from '../control-seguimiento/index.js';

const conSuscripcion = c => c.estado === 'activo' || c.estado === 'pausa';
const registrarSistema = accion => historial.registrar(accion, null, { tipo: 'datos' });

export class Plan {
  constructor(registro) { this.registro = registro; }

  static todos() { return baseDatos.db.planes; }
  static activos() { return baseDatos.db.planes.filter(p => p.activo); }

  static buscar(id) {
    const registro = baseDatos.db.planes.find(p => p.id === id);
    if (!registro) throw new ErrorNoEncontrado('El plan no existe');
    return new Plan(registro);
  }

  static #validar({ nombre, precio }, salvoId) {
    const repetido = baseDatos.db.planes.some(p => p.id !== salvoId && sinTildes(p.nombre) === sinTildes(nombre));
    if (repetido) throw new ErrorDominio(salvoId ? 'Ya existe otro plan con ese nombre' : 'Ya existe un plan con ese nombre');
    if (precio <= 0) throw new ErrorDominio('El precio debe ser mayor que 0');
  }

  static crear({ nombre, precio, desc }) {
    const datos = { nombre: nombre.trim(), precio: aNumero(precio), desc: desc.trim() };
    Plan.#validar(datos);
    baseDatos.db.planes.push({ id: 'p' + baseDatos.db.seq.plan++, ...datos, activo: true });
    registrarSistema(`Plan «${datos.nombre}» creado (${dineroCorto(datos.precio)}/mes)`);
  }

  // actualizarClientes: pasa también a los clientes actuales del plan al precio nuevo
  editar({ nombre, precio, desc, actualizarClientes }) {
    const plan = this.registro;
    const nuevo = { nombre: nombre.trim(), precio: aNumero(precio), desc: desc.trim() };
    Plan.#validar(nuevo, plan.id);

    const antes = { nombre: plan.nombre, precio: plan.precio };
    const clientes = baseDatos.db.clientes;
    const suscritos = clientes.filter(c => c.sub.plan === antes.nombre && conSuscripcion(c));
    clientes.filter(c => c.sub.plan === antes.nombre).forEach(c => c.sub.plan = nuevo.nombre);
    Object.assign(plan, nuevo);

    if (actualizarClientes && nuevo.precio !== antes.precio) {
      suscritos.forEach(c => {
        c.sub.tarifa = nuevo.precio;
        historial.registrar(`Tarifa actualizada a ${dineroCorto(nuevo.precio)}/mes por el cambio de precio del plan ${nuevo.nombre}`, c.id);
      });
    }
    const cambioPrecio = nuevo.precio !== antes.precio ? `: ${dineroCorto(antes.precio)} → ${dineroCorto(nuevo.precio)}` : '';
    const cambioNombre = nuevo.nombre !== antes.nombre ? ` (antes «${antes.nombre}»)` : '';
    registrarSistema(`Plan «${nuevo.nombre}» editado${cambioPrecio}${cambioNombre}`);
  }

  // activa o archiva; devuelve el estado en que queda
  alternarArchivado() {
    const plan = this.registro;
    if (plan.activo && Plan.activos().length < 2) throw new ErrorDominio('Debe quedar al menos un plan activo');
    plan.activo = !plan.activo;
    registrarSistema(`Plan «${plan.nombre}» ${plan.activo ? 'activado' : 'archivado'}`);
    return plan.activo;
  }

  eliminar() {
    const plan = this.registro;
    if (baseDatos.db.clientes.some(c => c.sub.plan === plan.nombre)) throw new ErrorDominio('No se puede eliminar: hay clientes con este plan');
    baseDatos.db.planes = baseDatos.db.planes.filter(p => p !== plan);
    registrarSistema(`Plan «${plan.nombre}» eliminado`);
  }
}
