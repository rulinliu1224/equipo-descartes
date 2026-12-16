// Aprobacion es el invocador del patrón Command: guarda el comando y lo ejecuta si se aprueba.
import { baseDatos } from '../../comun/base-datos.js';
import { ahoraISO } from '../../comun/reloj.js';
import { conCeros } from '../../comun/numeros.js';
import { SujetoObservable } from '../../comun/sujeto-observable.js';
import { ErrorDominio, ErrorNoEncontrado } from '../../comun/errores.js';
import { registroComandos } from './comando.js';
import { historial } from './historial.js';

export class Aprobacion extends SujetoObservable {
  constructor(registro) {
    super();
    this.registro = registro;
    this.agregarObservador(historial);
  }

  static solicitar(comando, usuario) {
    const registro = {
      id: 'AP-' + conCeros(baseDatos.db.seq.ap++),
      tipo: comando.tipo, clienteId: comando.clienteId, detalle: comando.detalle, payload: comando.payload,
      solicitadaPor: usuario.id, fecha: ahoraISO(), estado: 'pendiente',
    };
    baseDatos.db.aprobaciones.unshift(registro);
    return new Aprobacion(registro);
  }

  static buscar(id) {
    const registro = baseDatos.db.aprobaciones.find(a => a.id === id);
    if (!registro) throw new ErrorNoEncontrado('La solicitud no existe');
    return new Aprobacion(registro);
  }

  get comando() { return registroComandos.crear(this.registro); }

  estaPendiente() { return this.registro.estado === 'pendiente'; }

  aprobar(usuario) {
    this.#exigirPendiente();
    this.comando.ejecutar();
    this.#resolver('aprobada', usuario, 'Aprobó');
  }

  rechazar(usuario, comentario) {
    this.#exigirPendiente();
    this.comando.descartar();
    this.#resolver('rechazada', usuario, 'Rechazó');
    if (comentario) this.agregarComentario(comentario);
  }

  agregarComentario(comentario) { this.registro.comentario = comentario; }

  #exigirPendiente() {
    if (!this.estaPendiente()) throw new ErrorDominio('La solicitud ya estaba resuelta');
  }

  #resolver(estado, usuario, verbo) {
    Object.assign(this.registro, { estado, resueltaPor: usuario.id, resueltaEn: ahoraISO() });
    this.notificarObservadores({ accion: `${verbo} la solicitud ${this.registro.id}: ${this.registro.detalle}`, clienteId: this.registro.clienteId });
  }

  // alcance: { verTodo, usuarioId }
  static visibles({ verTodo, usuarioId }) {
    return baseDatos.db.aprobaciones.filter(a => verTodo || a.solicitadaPor === usuarioId);
  }
}
