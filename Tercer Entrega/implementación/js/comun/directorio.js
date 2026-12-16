// Búsquedas de solo lectura por id que usan todos los componentes para poner nombre a los datos.
import { baseDatos } from './base-datos.js';

export const nombreUsuario = id => id ? (baseDatos.db.usuarios.find(u => u.id === id)?.nombre ?? '—') : 'Sistema';
export const nombreCliente = id => baseDatos.db.clientes.find(c => c.id === id)?.nombre ?? '—';
