// HTML no permite que una fila de tabla sea un enlace: se une aquí.
document.querySelectorAll('[data-ir]').forEach(fila => {
  fila.addEventListener('click', e => {
    if (!e.target.closest('a')) location.href = fila.dataset.ir;
  });
});
