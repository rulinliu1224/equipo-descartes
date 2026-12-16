// Base de Datos: lo que hay en datos.json más los cambios, que se guardan en el navegador.
const CLAVE = 'turbineh-datos';

class BaseDatos {
  db = null;       // todo el contenido de datos.json
  #original = '';  // texto de datos.json, para detectar si lo han editado

  async cargar(url = 'datos.json') {
    this.#original = await (await fetch(url, { cache: 'no-store' })).text();
    const guardado = JSON.parse(localStorage.getItem(CLAVE) || 'null');
    this.db = guardado?.original === this.#original ? guardado.db : JSON.parse(this.#original);
  }

  guardar() {
    localStorage.setItem(CLAVE, JSON.stringify({ original: this.#original, db: this.db }));
  }

  restablecer() {
    this.db = JSON.parse(this.#original);
    this.guardar();
  }
}

export const baseDatos = new BaseDatos();
