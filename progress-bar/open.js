// Этот код работает только в локальной копии страницы табличного редактора.
(() => {
  const panel = document.createElement('div');
  panel.className = 'r7-operation';
  panel.setAttribute('role', 'progressbar');
  panel.setAttribute('aria-label', 'Открытие файла');
  panel.append('Открытие файла', document.createElement('div'));
  const root = document.documentElement;
  window.r7Operation?.('open');
  const observer = new MutationObserver(update);

  function update() {
    root.classList.toggle('r7-options', !!document.querySelector('.asc-window.modal, .asc-window .dlg-btn'));
    const splash = document.getElementById('loading-mask');
    const mask = document.querySelector('#viewport > .asc-loadmask-body');
    const ready = window.SSE?.getController?.('Main')?._isDocReady;
    if (document.getElementById('r7-operation-progress') || (ready && !splash && !mask)) {
      observer.disconnect();
      root.classList.remove('r7-options');
      window.r7Operation?.(null, !!ready);
      panel.remove();
      root.classList.remove('r7-opening');
      return;
    }
    if (!splash && !mask) {
      panel.remove();
      root.classList.remove('r7-opening');
      return;
    }
    if (!panel.isConnected) document.body.append(panel);
    root.classList.toggle('r7-opening', !!mask);
  }
  observer.observe(document.body, {subtree: true, childList: true});
  update();
})();
