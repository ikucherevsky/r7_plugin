'use strict';

Asc.plugin.init = function () {
  const host = window.parent;
  const doc = host.document;
  const api = host.Asc?.editor;
  if (!api?.wb || doc.getElementById('r7-operation-progress')) return;

  const sheet = doc.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = new URL('progress.css', location.href).href;
  doc.head.append(sheet);
  const bar = doc.createElement('div');
  bar.id = 'r7-operation-progress';
  bar.className = 'r7-operation';
  bar.setAttribute('role', 'progressbar');
  const label = doc.createTextNode('');
  bar.append(label, doc.createElement('div'));
  bar.hidden = true;
  doc.body.append(bar);

  const undo = [];
  const active = new Map();
  const names = {
    csvImport:'Импорт CSV',csvSave:'Сохранение CSV',copy:'Копирование данных',
    undoPaste: 'Отмена вставки', paste: 'Вставка данных', calculate: 'Пересчёт формул',
    open: 'Открытие файла', save: 'Сохранение файла'
  };
  let pendingSave;
  function render(success=false) {
    const kind = active.values().next().value;
    if (kind) {
      label.data = names[kind];
      bar.setAttribute('aria-label', names[kind]);
    }
    bar.hidden = !kind;
    host.r7Operation?.(kind || null, success === true);
    doc.documentElement.classList.toggle('r7-operation-active', !!kind && !!sheet.sheet);
  }
  sheet.onload = render;
  function start(kind) {
    const token = {};
    active.set(token, kind);
    render();
    return success => { if (active.delete(token)) render(success); };
  }
  function listen(event, callback) {
    api.asc_registerCallback(event, callback);
    undo.push(() => api.asc_unregisterCallback(event, callback));
  }
  const action = host.Asc.c_oAscAsyncAction;
  const actions = new Map();
  listen('asc_onStartAction', (type, id) => {
    const kind = id === action.Open ? 'open' :
      [action.Save, action.ForceSaveButton, action.ForceSaveTimeout].includes(id) ? (host.r7CsvSave ? 'csvSave' : 'save') : null;
    if (!kind || id == null) return;
    const key = type + '/' + id;
    if (!actions.has(key)) actions.set(key, []);
    actions.get(key).push(start(kind));
    if ((kind === 'save' || kind === 'csvSave') && pendingSave) pendingSave();
  });
  listen('asc_onEndAction', (type, id) => {
    const key = type + '/' + id;
    const stack = actions.get(key);
    if (!stack) return;
    const finish = stack.pop();
    // В Р7 завершение подготовки и начало нативной записи — разные события.
    // Держим владельца до следующей задачи очереди, чтобы не обнулить полосу.
    if (type === host.Asc.c_oAscAsyncActionType.Information && id === action.Save) {
      pendingSave?.();
      const timer = host.setTimeout(() => pendingSave?.(), 100);
      pendingSave = () => {
        host.clearTimeout(timer);
        pendingSave = null;
        finish();
      };
    } else finish();
    if (!stack.length) actions.delete(key);
  });

  // В этой версии SDK нет отдельных пар событий вставки и пересчёта.
  function wrap(target, name, around) {
    const original = target?.[name];
    if (typeof original !== 'function') return;
    const own = Object.prototype.hasOwnProperty.call(target, name);
    function wrapped(...args) {
      return around(() => original.apply(this, args), args);
    }
    if (!Reflect.set(target, name, wrapped)) return;
    undo.push(() => {
      if (target[name] !== wrapped) return;
      if (own) target[name] = original;
      else delete target[name];
    });
  }
  // Два кадра оставляют браузеру время на вывод полосы до синхронной
  // работы SDK. Таймер страхует переход на фоновую вкладку.
  function afterPaint(run) {
    let pending = true;
    function execute() {
      if (!pending) return;
      pending = false;
      host.clearTimeout(timer);
      run();
    }
    const timer = host.setTimeout(execute, 100);
    host.requestAnimationFrame(() => host.requestAnimationFrame(execute));
  }

  wrap(api.wb, 'checkCopyToClipboard', run => {
    if (active.size) return run();
    const done = start('copy');
    try { const result = run(); done(true); return result; }
    catch (error) { done(); throw error; }
  });
  let importing = false;
  wrap(api, 'asc_TextToColumns', (run,args) => {
    if (!args[1] || !args[2]) return run();
    // Передаём измерителю размеры и длины значений только для оценки объёма.
    const rows = args[1];
    let length = 0, sampled = 0;
    for (let i=0; i<Math.min(32,rows.length); ++i) {
      if (!Array.isArray(rows[i])) continue;
      for (const cell of rows[i]) length += typeof cell === 'string' ? cell.length : 0;
      sampled++;
    }
    host.r7ImportRows = rows.length;
    host.r7ImportWidth = sampled ? length / sampled : 0;
    importing = true;
    try { return run(); } finally { importing = false; delete host.r7ImportRows; delete host.r7ImportWidth; }
  });
  const helper = host.AscCommon.g_specialPasteHelper;
  // Объект точки сохраняется при повторе и меняется при новой правке.
  // Слабые ссылки не удерживают удалённые из истории диапазоны.
  const history = host.AscCommon.History;
  const pasted = new WeakSet();
  const currentPoint = () => history?.Points?.[history.Index];
  let beforePaste, beforeCount;
  wrap(history, 'Undo', (run, args) => {
    if (active.size || args[0]?.All || !pasted.has(currentPoint())) return run();
    const finish = start('undoPaste');
    try {
      const result = run();
      finish(result === true);
      return result;
    } catch (error) { finish(); throw error; }
  });
  let endPaste;
  let largePaste = false;
  function finishPaste(success=false) {
    const point = currentPoint();
    if (success && endPaste && point?.Items?.length &&
        (point !== beforePaste || point.Items.length > beforeCount)) pasted.add(point);
    beforePaste = null;
    endPaste?.(success === true);
    endPaste = null;
    largePaste = false;
  }
  if (helper) {
    // Объект помощника запечатан. Его прототип принадлежит окну книги.
    const proto = Object.getPrototypeOf(helper);
    wrap(proto, 'Paste_Process_Start', run => {
      const result = run();
      if (!endPaste) {
        beforePaste = currentPoint();
        beforeCount = beforePaste?.Items?.length || 0;
        endPaste = start(importing ? 'csvImport' : 'paste');
      }
      return result;
    });
    wrap(proto, 'Paste_Process_End', run => {
      try { const result = run(); finishPaste(true); return result; }
      catch (error) { finishPaste(); throw error; }
    });
    wrap(api.wb, 'pasteData', (run, args) => {
      const data = args[1];
      largePaste = (typeof data === 'string' ? data.length : data?.textContent?.length) >= 32768;
      try { return run(); } catch (error) { finishPaste(); throw error; }
    });
    // Оставляем чтение буфера синхронным. У большой вставки ждём кадр
    // в уже асинхронном этапе подготовки шрифтов под блокировкой Р7.
    wrap(api, '_loadFonts', (run, args) => {
      const ready = args[1];
      if (largePaste && endPaste && api.isLongAction() && typeof ready === 'function') {
        largePaste = false;
        args[1] = function (...values) {
          afterPaint(() => ready.apply(this, values));
        };
      }
      return run();
    });
    listen('asc_onError', () => finishPaste());
  }

  function calculate(run, finish = start('calculate')) {
    try { const result = run(); finish(true); return result; }
    catch (error) { finish(); throw error; }
  }
  wrap(api.wb, 'calculate', run => {
    const event = host.event;
    // Только команда интерфейса возвращает void. Перед тяжёлой работой
    // даём Chromium вывести кадр. Программные вызовы остаются синхронными.
    if (!event?.isTrusted || !['keydown', 'click', 'mouseup'].includes(event.type) ||
        doc.hidden || active.size) return calculate(run);
    const finish = start('calculate');
    afterPaint(() => calculate(run,finish));
  });
  // В 4051 команда интерфейса откладывает фактический расчёт до следующего кадра.
  // Оборачиваем вызов модели целиком, включая перестроение зависимостей.
  wrap(api.wbModel, 'calculate', run => active.size ? run() : calculate(run));
  wrap(api.wbModel?.dependencyFormulas, 'calcTree', run =>
    active.size ? run() : calculate(run));

  window.addEventListener('unload', () => {
    pendingSave?.();
    host.r7Operation?.(null);
    for (const restore of undo.reverse()) restore();
    doc.documentElement.classList.remove('r7-operation-active');
    bar.remove();
    sheet.remove();
  }, {once: true});
};
