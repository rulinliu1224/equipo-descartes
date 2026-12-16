// Almacén de PDF: guarda una vez el PDF original de cada factura emitida (FR8.3) y no lo vuelve a generar.
// El prototipo no maqueta el PDF: guarda la ficha y "Descargar PDF" imprime el documento de la pantalla.
import { baseDatos } from './base-datos.js';
import { ahoraISO } from './reloj.js';

export class AlmacenPdf {
  get #pdfs() { return (baseDatos.db.pdfs ??= {}); }

  guardar(numero, importe) {
    return (this.#pdfs[numero] ??= { numero, importe, generado: ahoraISO() });
  }

  obtener(numero) { return this.#pdfs[numero] ?? null; }
}

export const almacenPdf = new AlmacenPdf();
