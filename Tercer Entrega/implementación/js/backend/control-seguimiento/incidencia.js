// Incidencia con el patrón State: cada estado dice qué transiciones permite.
// Los cambios solo se hacen a través de los métodos de la incidencia (nadie escribe el estado a mano).
import { baseDatos } from '../../comun/base-datos.js';
import { contexto } from '../../comun/contexto.js';
import { ahoraISO } from '../../comun/reloj.js';
import { conCeros } from '../../comun/numeros.js';
import { nombreUsuario } from '../../comun/directorio.js';
import { nombreEstado } from '../../comun/nombres-estado.js';
import { SujetoObservable } from '../../comun/sujeto-observable.js';
import { ErrorDominio, ErrorNoEncontrado } from '../../comun/errores.js';
import { historial } from './historial.js';

/* ---------- Estados ---------- */
class EstadoIncidencia {
  constructor(clave) { this.clave = clave; }

  ponerEnCurso(incidencia) { throw new ErrorDominio('Solo se puede poner en curso una incidencia abierta'); }
  cerrar(incidencia) { throw new ErrorDominio('Solo se puede cerrar una incidencia en curso o resuelta'); }
  reabrir(incidencia) { throw new ErrorDominio('Solo se puede reabrir una incidencia resuelta o cerrada'); }
}

class IncidenciaAbierta extends EstadoIncidencia {
  ponerEnCurso(i) { i.cambiarEstado(ESTADOS.curso); }
}

class IncidenciaEnCurso extends EstadoIncidencia {
  cerrar(i) { i.cambiarEstado(ESTADOS.cerrada); }
}

class IncidenciaResuelta extends EstadoIncidencia {
  cerrar(i) { i.cambiarEstado(ESTADOS.cerrada); }
  reabrir(i) { i.cambiarEstado(ESTADOS.abierta); }
}

class IncidenciaCerrada extends EstadoIncidencia {
  reabrir(i) { i.cambiarEstado(ESTADOS.abierta); }
}

const ESTADOS = {
  abierta: new IncidenciaAbierta('abierta'),
  curso: new IncidenciaEnCurso('curso'),
  resuelta: new IncidenciaResuelta('resuelta'),
  cerrada: new IncidenciaCerrada('cerrada'),
};

/* ---------- Incidencia ---------- */
export class Incidencia extends SujetoObservable {
  constructor(registro) {
    super();
    this.registro = registro;
    this.agregarObservador(historial);
  }

  static crear({ titulo, desc, clienteId, prioridad, asignadaA }) {
    const registro = {
      id: 'INC-' + conCeros(baseDatos.db.seq.inc++), titulo: titulo.trim(), desc: desc.trim(),
      clienteId, prioridad, estado: 'abierta', creada: ahoraISO(), asignadaA: asignadaA || null, comentarios: [],
    };
    baseDatos.db.incidencias.unshift(registro);
    const incidencia = new Incidencia(registro);
    incidencia.notificarObservadores({ accion: `Abrió la incidencia ${registro.id}`, clienteId });
    return incidencia;
  }

  static buscar(id) {
    const registro = baseDatos.db.incidencias.find(i => i.id === id);
    if (!registro) throw new ErrorNoEncontrado('La incidencia no existe');
    return new Incidencia(registro);
  }

  static deCliente(clienteId) { return baseDatos.db.incidencias.filter(i => i.clienteId === clienteId); }

  static visibles({ verTodo, usuarioId, clienteIds }) {
    return baseDatos.db.incidencias.filter(i => verTodo || clienteIds.has(i.clienteId) || i.asignadaA === usuarioId);
  }

  get estado() { return ESTADOS[this.registro.estado]; }

  ponerEnCurso() { this.estado.ponerEnCurso(this); }
  cerrar() { this.estado.cerrar(this); }
  reabrir() { this.estado.reabrir(this); }

  cambiarEstado(estado) {
    this.registro.estado = estado.clave;
    this.registro.resueltaEn = ['resuelta', 'cerrada'].includes(estado.clave) ? ahoraISO() : null;
  }

  // El formulario de la pantalla permite elegir cualquier estado: aquí pasa por cambiarEstado
  actualizarEstado(clave) {
    if (!ESTADOS[clave]) throw new ErrorDominio('Estado no válido');
    this.cambiarEstado(ESTADOS[clave]);
  }

  // Guarda los cambios del formulario y deja una sola línea en el historial
  actualizar({ estado, prioridad, asignadaA, comentario }) {
    const r = this.registro;
    const asignada = asignadaA || null;
    const cambios = [];

    if (estado !== r.estado) {
      cambios.push(`estado → ${nombreEstado('incidencia', estado)}`);
      this.actualizarEstado(estado);
    }
    if (prioridad !== r.prioridad) cambios.push(`prioridad → ${nombreEstado('prioridad', prioridad)}`);
    if (asignada !== r.asignadaA) cambios.push(`asignada a ${asignada ? nombreUsuario(asignada) : 'nadie'}`);
    Object.assign(r, { prioridad, asignadaA: asignada });
    if (comentario.trim()) {
      r.comentarios.push({ por: contexto.usuario.id, fecha: ahoraISO(), texto: comentario.trim() });
      cambios.push('nuevo comentario');
    }

    if (cambios.length) this.notificarObservadores({ accion: `Incidencia ${r.id}: ${cambios.join(', ')}`, clienteId: r.clienteId });
    return cambios.length > 0;
  }
}
