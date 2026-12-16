// Lo que la interfaz sabe de la sesión y del entorno. Todo lo demás se lo pide a la API.
import { api } from '../api/api.js';

export const sesion = { usuario: null };   // el usuario con la sesión iniciada, tal como lo devuelve la API

export const esAdmin = () => sesion.usuario?.esAdmin ?? false;
export const ajustes = () => api.get('/parametros');

// "Hoy" está fijado en los datos para que la demo sea siempre igual
export const hoy = () => api.get('/reloj').hoy;
export const mesActual = () => api.get('/reloj').mes;
