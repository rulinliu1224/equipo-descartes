// Patrón Observer: el sujeto avisa a sus observadores sin conocer sus detalles.
// Un observador es cualquier objeto con actualizar(origen, evento).
export class SujetoObservable {
  #observadores = [];

  agregarObservador(observador) {
    if (!this.#observadores.includes(observador)) this.#observadores.push(observador);
  }

  eliminarObservador(observador) {
    this.#observadores = this.#observadores.filter(o => o !== observador);
  }

  // evento: { accion, clienteId, ... }. accion es el texto que quedará en el historial.
  notificarObservadores(evento) {
    this.#observadores.forEach(o => o.actualizar(this, evento));
  }
}
