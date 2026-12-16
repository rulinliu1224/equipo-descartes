// Errores que el backend lanza con un mensaje pensado para el usuario. La API los convierte en códigos HTTP.
export class ErrorDominio extends Error {}            // 422: una regla de negocio no se cumple
export class ErrorAutenticacion extends ErrorDominio {} // 401: credenciales no válidas
export class ErrorPermiso extends ErrorDominio {}       // 403: el usuario no puede hacerlo
export class ErrorNoEncontrado extends ErrorDominio {}  // 404
