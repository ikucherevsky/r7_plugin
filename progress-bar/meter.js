// Процент относится ко всей команде. Границы — оценка по замерам Р7,
// счётчики внутри каждого интервала поступают из циклов табличного SDK.
(() => {
  function painter() {
    let ctx, job, timer, last = -1;
    let atlas;
    function draw(pct) {
      if (pct === last) return;
      last = pct;
      ctx.clearRect(0, 0, 368, 120);
      if (pct < 0) return;
      function box(x,y,w,h,r,color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x,y,w,h,r);
        ctx.fill();
      }
      box(24,23,320,74,12,'rgba(18,18,18,.76)');
      if (atlas) {
        const k = atlas.width / 280;
        ctx.drawImage(atlas,0,job.row*24*k,280*k,24*k,44,39,280,24);
      } else {
        ctx.fillStyle = '#fff';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(job.title,184,56);
      }
      box(46,73,276,4,2,'rgba(255,255,255,.25)');
      if (pct) box(46,73,276*pct/100,4,2,'#fff');
    }
    function tick() {
      const now = performance.now();
      if (job.paused || (!job.long && now-job.start < 2000)) return;
      // При отсутствии новых событий приближаемся к границе, не пересекая её.
      const elapsed = Math.max(0, now - job.at + (job.kind === 'copy' ? 4 : 0)) / job.ms;
      // До 90 % бюджета идём по прогнозу времени. Остаток оставляем
      // на случай медленного носителя и изменений скорости конвертера.
      const portion = elapsed <= 0.9 ? elapsed : 1 - 0.1 * Math.exp(-10*(elapsed-0.9));
      // После двухсекундной задержки не показываем сразу полную
      // полосу на коротком CSV. Догоняем текущую оценку плавно.
      let ceiling = job.csv ? 96 : 99;
      if (job.csv && !job.long && !job.measured) {
        job.shownAt ??= now;
        const visible = now-job.shownAt;
        ceiling = Math.floor(Math.min(96,60 + visible*0.4,88 + visible*0.02));
      }
      draw(Math.max(last, Math.min(ceiling, Math.round(job.base + (job.limit-job.base)*portion))));
    }
    onmessage = ({data}) => {
      if (data.canvas) {
        atlas = data.atlas;
        ctx = data.canvas.getContext('2d');
        ctx.scale(data.dpr,data.dpr);
        ctx.clearRect(0,0,1,1);
      } else if (data.kind) {
        clearInterval(timer);
        draw(-1);
        job = {...data, start:data.started - performance.timeOrigin, at:data.started - performance.timeOrigin, base:0};
        timer = setInterval(tick, data.kind === 'copy' ? 8 : 16);
        tick();
      } else if (job && data.end) {
        clearInterval(timer);
        if (data.success && last >= 0) {
          draw(100);
          timer = setTimeout(() => draw(-1),140);
        } else draw(-1);
        job = null;
      } else if (job && data.paused != null) {
        job.paused = data.paused;
        if (!job.paused) {
          job.start += data.skip;
          job.at += data.skip;
        }
      } else if (job) {
        const visible = job.long || data.long === true;
        Object.assign(job, data, {at:data.origin == null ? performance.now() : data.origin - performance.timeOrigin});
        job.long = visible;
        tick();
      }
    };
  }
  const canvas = document.createElement('canvas');
  canvas.className = 'r7-meter-canvas';
  canvas.style.cssText = 'pointer-events:none;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:368px;height:120px;z-index:2147483601';
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = 368 * dpr;
  canvas.height = 120 * dpr;
  canvas.setAttribute('aria-hidden', 'true');
  const titles = {undoPaste:'Отмена вставки',csvOpen:'Импорт CSV',csvImport:'Импорт CSV',csvSave:'Сохранение CSV',copy:'Копирование данных',paste:'Вставка данных', calculate:'Пересчёт формул',
      open:'Открытие файла', save:'Сохранение файла'};
  const labels = [...new Set(Object.values(titles))];
  let worker;
  function stop() {
    worker?.terminate();
    canvas.remove();
    document.documentElement.classList.remove('r7-meter');
    delete window.r7Operation;
    delete window.r7NativeSave;
    document.removeEventListener?.('visibilitychange',csvVisibility);
    delete window.r7Measure;
    delete window.r7SheetRows;
    delete window.r7WatchCsv;
  }
  try {
    const url = URL.createObjectURL(new Blob(['(' + painter.toString() + ')()'], {type:'text/javascript'}));
    try { worker = new Worker(url); } finally { URL.revokeObjectURL(url); }
    worker.onerror = stop;
    document.body.append(canvas);
    const offscreen = canvas.transferControlToOffscreen();
    let atlas;
    try {
      const k = Math.ceil(dpr);
      const surface = new OffscreenCanvas(280*k,24*k*labels.length);
      const pen = surface.getContext('2d');
      pen.scale(k,k);
      pen.font = '14px sans-serif';
      pen.fillStyle = '#fff';
      pen.textAlign = 'center';
      labels.forEach((text,i) => pen.fillText(text,140,i*24+17));
      atlas = surface.transferToImageBitmap();
    } catch { /* Обычное рисование текста остаётся доступным. */ }
    worker.postMessage({canvas:offscreen,dpr,atlas}, atlas ? [offscreen,atlas] : [offscreen]);
  } catch { stop(); return; }

  document.documentElement.classList.add('r7-meter');
  const limits = {
    open: {read:[20,55], deps:[55,70], calc:[70,98]},
    undoPaste: {undo:[0,80],calc:[80,99]},
    paste: {scan:[0,99],paste:[35,97], formulas:[97,98], calc:[98,99]},
    calculate: {deps:[3,76], calc:[82,99]},
    save: {save:[0,1]},
    csvOpen: {read:[75,95], deps:[95,96], calc:[96,98]},
    csvImport: {paste:[35,97],formulas:[97,98],calc:[98,99]},
    copy: {text:[0,14],binary:[14,49],html:[56,99]}
  };
  limits.csvSave = limits.save;
  // У сборки 4051 изменились чтение CSV, пересчёт и запись XLSX.
  // Старую модель сохраняем для 3199. Признак задаётся установщиком.
  const modern = document.currentScript?.dataset?.r7Build === '4051';
  if (modern) limits.undoPaste.paste = [0,80];
  const writes = {};
  let volatileChecks = 0, conversionFactor = 1, csvFactor = 1;
  // Никаких имён файлов и содержимого книги. Только накопленные в этой
  // сессии счётчики работы и скорость обработки завершённых частей.
  function csvDuration() {
    // Декодирование зависит от объёма байтов, заполнение ячеек — от
    // длины текста и числа строк. Разделяем их для многобайтного UTF-8.
    if (!openedMB) return 12000;
    const decodedMB = openedMB / bytesPerChar;
    return 1400 + 9*openedMB + 61*decodedMB + 0.00000008*previewRows*previewRows;
  }
  function csvWriteMs(rows,cells,size) {
    // Помимо обхода ячеек конвертер кодирует многобайтные символы.
    const extraBytesMB = size * Math.max(0, 1 - 1/bytesPerChar);
    const work = rows*0.235 + cells*0.0025 + 12*size + 30*extraBytesMB;
    // Сглаживаем секундный шаг подтверждений конвертера. Округление
    // до целой секунды сильно меняет оценку для соседних объёмов.
    return Math.max(3050,work*csvFactor + Math.min(2140,work));
  }
  function undoTail() {
    // При отмене диапазона после восстановления строк Р7 обновляет
    // представление и пересчитывает зависимые ячейки.
    const refresh = Math.min(440, (job?.restoredCells || 0)*0.002);
    return 80 + refresh + volatileChecks*0.0022 + Math.min(formulaCount,volatileChecks*2)*0.00045;
  }
  let job, formulaCount = 0, openedMB = 0, extraChecks = 0, fullCalculation = false;
  let bytesPerChar = 1;
  // До окончания конвертации LocalFileGetSourcePath может быть пустым.
  // Храним только числа. Оцениваем плотность строк по началу готового буфера.
  let previewMB = 0, previewRows = 0;
  window.r7WatchCsv = api => {
    if (job?.kind !== 'open') return;
    function inspect(id, options) {
      if (job?.kind !== 'open' || id !== window.Asc?.c_oAscAdvancedOptionsID?.CSV) return;
      try {
        const data = options?.asc_getData?.();
        if (!data?.byteLength) return;
        previewMB = data.byteLength / 1e6;
        const length = Math.min(32768, data.byteLength);
        const sample = new Uint8Array(data.buffer || data, data.byteOffset || 0, length);
        let breaks = 0, chars = 0;
        for (const byte of sample) {
          if (byte === 10) breaks++;
          if ((byte & 192) !== 128) chars++;
        }
        bytesPerChar = length / Math.max(1,chars);
        previewRows = Math.min(1048576, breaks * data.byteLength / length);
      } catch { /* Нет предварительного просмотра. */ }
    }
    try {
      api.asc_registerCallback('asc_onAdvancedOptions', inspect);
      delete window.r7WatchCsv;
    } catch { /* Оставляем оценку без размера. */ }
  };
  function localMB() {
    try {
      const desktop = window.AscDesktopEditor;
      const source = desktop?.LocalFileGetSourcePath?.();
      if (source) {
        const bytes = desktop.getLocalFileSize?.(source);
        if (Number.isFinite(bytes) && bytes > 0) return bytes / 1e6;
      }
    } catch { /* Нет локального файла, например у новой книги. */ }
    return 0;
  }
  function send(data) {
    try { worker.postMessage(data); } catch { stop(); }
  }
  // При уточнении длительности прогноз пересчитывается с начала команды.
  // Отображённый процент назад не движется, завершение приходит только из SDK.
  function forecast(ms, limit=99) {
    if (!job || !Number.isFinite(ms) || ms <= 0) return;
    job.duration = ms;
    send({base:0,limit,ms:ms*limit/100,origin:job.started,measured:!!job.measured,long:ms>2000 && !job.short});
  }
  function age() { return performance.now() - job.start; }
  function advance(base,limit=base,ms=800) {
    if (!job || !Number.isFinite(base) || base < job.base) return;
    job.base = base;
    send({base,limit,ms});
  }
  function selection() {
    try {
      const sheet = window.Asc?.editor?.wbModel?.getActiveWs?.();
      const range = sheet?.selectionRange?.getLast?.();
      return {rows:range ? range.r2-range.r1+1 : 0,cols:range ? range.c2-range.c1+1 : 0};
    } catch { return {rows:0,cols:0}; }
  }
  function copyTime(count,cols) {
    const perRow = 0.036 + cols*(modern && formulaCount ? 0.0117 : 0.0085);
    // Ширина и кодировка текста влияют на создание HTML и двоичного буфера.
    const width = previewRows ? openedMB * 1e6 / previewRows : 0;
    const wide = Math.max(0,width-500) * Math.max(0,bytesPerChar-1);
    const pressure = Math.max(0,openedMB/bytesPerChar-65) * Math.max(0,previewRows-120000);
    return 12 + count * (perRow + Math.min(width,550)*0.000043 + wide*0.000085 + pressure*0.000000115);
  }
  function pasteTime(count) {
    if (formulaCount) return 80 + count*0.355 + extraChecks*0.0059;
    const pressure = Math.max(0,openedMB/bytesPerChar-65) * Math.max(0,previewRows-120000);
    return 80 + count*0.14 + pressure*0.000225;
  }
  window.r7Operation = (kind, success=false) => {
    if (kind === job?.kind) return;
    if (['open','csvOpen'].includes(job?.kind) && kind === 'calculate') return;
    if (job) {
      // Часы чтения запускаются после подтверждения параметров CSV.
      // Используем только успешное чтение с известным объёмом.
      if (modern && job.kind === 'csvOpen' && success && openedMB) {
        csvFactor = Math.max(0.94,Math.min(1.08,age()/csvDuration()));
      }
      if (job.kind === 'calculate' && success && job.full) fullCalculation = true;
      send({end:true, success:['save','csvSave'].includes(job.kind) ? job.saved === true : success});
      job = null;
    }
    if (!kind || !limits[kind]) return;
    const started = performance.timeOrigin + performance.now();
    job = {kind,base:0,started,start:started-performance.timeOrigin};
    // В настольном «Сохранить как» формат выбирают уже после запуска
    // команды. До выбора оставляем общее название, объём берём из CSV.
    job.csvSource = modern && kind === 'save' && window.Asc?.editor?.documentFormat === 'csv';
    job.csvWrite = modern && (kind === 'csvSave' || job.csvSource);
    if (modern && kind === 'paste') volatileChecks = 0;
    if (kind === 'open') openedMB = localMB();
    if (kind === 'csvOpen') openedMB = localMB() || previewMB;
    const rows = window.r7ImportRows || 0;
    const width = window.r7ImportWidth || 0;
    const range = kind === 'copy' ? selection() : {};
    const ms = modern && kind === 'csvOpen' ? csvDuration() :
      modern && kind === 'open' ? 11000 + openedMB*50 :
      kind === 'csvOpen' ? 1400 + (53+15*(bytesPerChar-1))*openedMB + 0.00000039*previewRows*previewRows :
      modern && kind === 'csvImport' ? 50 + rows*(0.075 + 0.00000023*rows + 0.00000000000032*rows*rows + Math.max(0,width-500)*0.00038) :
      kind === 'csvImport' ? Math.max(110, 30 + rows*(0.095 + 0.00000014*rows + Math.max(0,width-500)*0.0008)) :
      kind === 'open' ? 12500 + 45*openedMB :
      kind === 'copy' ? copyTime(range.rows||1,range.cols||1) :
      kind === 'paste' ? pasteTime(1800) :
      kind === 'calculate' ? Math.max(500,formulaCount*0.023) : 18000;
    job.duration = ms;
    // До получения потока XLSX размер часто неизвестен. Оставляем
    // основную часть шкалы на чтение листов и выполнение формул.
    const limit = {undoPaste:30,copy:60,csvOpen:modern ? 97 : 99,csvImport:50,csvSave:1,open:modern ? 29 : 90,
      paste:formulaCount ? 60 : 46,calculate:12,save:1}[kind];
    // Для записи, отмены и вставки стартовые значения служат запасным
    // бюджетом. Настоящий прогноз появляется, когда известен объём.
    const known = kind === 'open' || (kind === 'csvOpen' && openedMB>0) ||
      (kind === 'csvImport' && rows>0) || (kind === 'copy' && range.rows>0);
    // Короткий начальный прогноз проверяется по фактическим часам.
    // Для неизвестной длительности ждём первой оценки SDK.
    job.short = known && ms<=2000;
    send({kind,long:known && ms>2000,csv:job.csvSource || (modern && kind.startsWith("csv")),title:titles[kind],row:labels.indexOf(titles[kind]),started,limit,ms:ms*limit/100});
  };
  // В Р7 4051 вызов LocalFileSave предшествует системному диалогу CSV.
  // При его открытии редактор скрывается. Не начисляем прогресс за
  // ожидание выбора пользователя. Смена вкладки после начала записи
  // не должна повторно запускать этот механизм.
  function csvVisibility() {
    if (!job?.csvWrite || job.write == null || job.dialogDone) return;
    if (document.hidden) {
      if (job.hiddenAt != null || performance.now()-job.write > 1500) return;
      job.hiddenAt = performance.now();
      send({paused:true});
    } else if (job.hiddenAt != null) {
      job.dialogDone = true;
      // В модели уже заложена секунда на запуск и закрытие окна.
      job.wait = job.csvSource ? performance.now()-job.hiddenAt :
        Math.max(0,performance.now()-job.write-1000);
      send({paused:false,skip:job.wait});
    }
  }
  document.addEventListener?.('visibilitychange',csvVisibility);
  window.r7NativeSave = (success) => {
    if (!['save','csvSave'].includes(job?.kind)) return;
    const historyKey = job.csvSource ? 'fromCsv' : job.kind;
    const lastWrite = writes[historyKey];
    if (success === undefined) {
      job.write = performance.now();
      // Учитываем объём изменений и время последней успешной записи этой книги.
      const count = job.changes || 0;
      const size = localMB() || openedMB;
      const sheet = window.Asc?.editor?.wbModel?.getActiveWs?.();
      const cells = (sheet?.nRowsCount || 0) * (sheet?.nColsCount || 0);
      // Нативный конвертер переписывает и неизменённые листы. Оцениваем
      // полную работу по размеру источника и уже просмотренным формулам.
      const estimate = job.csvSource ? Math.max(2050,csvWriteMs(sheet?.nRowsCount || 0,cells,size)-1000)
        : modern && job.kind === 'save' && formulaCount
        ? (1200 + size*196 + formulaCount*0.0139 - Math.min(extraChecks,formulaCount)*0.0016)*conversionFactor + Math.min(count,300000)*0.009
        : modern && job.kind === 'csvSave' && window.Asc?.editor?.documentFormat === 'csv' && cells
        ? csvWriteMs(sheet.nRowsCount,cells,size)
        : job.kind === 'csvSave'
        ? 2280 + (window.Asc?.editor?.documentFormat === 'csv' && cells
            ? 0.208*sheet.nRowsCount + 0.0035*cells + 16*size : cells*0.032 + size*5)
        : 1200 + size*143 + formulaCount*(fullCalculation ? 0.0288 : 0.0154) + Math.min(count,300000)*0.009;
      job.expected = estimate;
      if (job.csvWrite) {
        // Скорость предыдущей записи применима к новому объёму лишь
        // как ограниченная поправка. Подготовка уже заняла часть времени.
        const factor = lastWrite?.expected ? Math.max(0.9,Math.min(1.1,lastWrite.ms/lastWrite.expected)) : 1;
        forecast(age() + Math.max(500,estimate*factor),97);
        csvVisibility();
      } else {
        const duration = lastWrite ? lastWrite.ms * 0.65 + estimate * 0.35 : estimate;
        forecast(Math.max(500,duration));
      }
    } else {
      job.saved = success;
      if (success && job.write != null)
        writes[historyKey] = {ms:performance.now()-job.write-(job.wait||0),expected:job.expected};
    }
  };
  window.r7Measure = (stage,total,index=0,sheets=1,columns=0) => {
    if (job?.kind === 'paste') {
      // Размер блока известен до числа строк. После первых строк используем
      // реальную плотность отложенных формул вместо размера книги на диске.
      if (stage === 'payload' && total>1000000) {
        job.payload = total;
        forecast(Math.max(job.duration,total*(modern ? (formulaCount ? 0.00108 : 0.00015) : 0.00125)),45);
        return;
      }
      if (modern && stage === 'calc' && job.queued)
        volatileChecks = Math.max(0,total-job.queued);
      if (stage === 'scan') total = job.queued || 0;
      if (stage === 'formulas') job.queued = total;
    }
    const range = limits[job?.kind]?.[stage];
    if (!range || !Number.isSafeInteger(total) || total < 1 || sheets < 1) return;
    const owner = job;
    const kind = owner.kind;
    const began = age();
    const [lo,hi] = range;
    const span = (hi-lo)/sheets;
    const start = lo+span*index;
    if (stage === 'save') {
      owner.changes = total;
      if (owner.csvWrite && owner.write == null) {
        // Большой импорт порождает много записей истории. Отслеживаем
        // их сериализацию до передачи файла нативному конвертеру.
        owner.prepareMs = Math.max(150,total*0.008);
        forecast(began + owner.prepareMs + 500,45);
      }
    }
    // Повторные проверки при открытии отражают нагрузку от формул,
    // требующих пересчёта и после локальной вставки.
    if (kind === 'open') {
      if (stage === 'deps') formulaCount = Math.max(formulaCount,total);
      if (stage === 'calc') {
        extraChecks = Math.max(extraChecks,total-formulaCount);
        forecast(began + total*0.0004 + 420);
      }
    }
    const ratio = formulaCount ? Math.min(1,extraChecks/formulaCount) : 0;
    const dependencyCost = modern ? 0.00012 : Math.max(0.007,0.026-0.036*ratio);
    const tail = total*(modern ? 0.00485 : 0.005);
    if (kind === 'calculate' && stage === 'deps') {
      owner.full = true;
      formulaCount = total;
      forecast(began+total*dependencyCost+tail,90);
    }
    if (kind === 'paste' && stage === 'paste') {
      owner.binaryCells = columns*total;
      if (owner.payload && columns) forecast(Math.max(owner.duration,pasteTime(total)),45);
      else forecast(pasteTime(total),formulaCount ? 86 : 98);
    }
    if (kind === 'copy' && stage === 'text') {
      owner.cols = selection().cols || 1;
      owner.textStart = began;
      forecast(copyTime(total,owner.cols),65);
    }
    if (kind === 'copy' && stage === 'binary' && owner.textStart != null) {
      // Учитываем время фактической выгрузки текста. Длинные строки и
      // паузы сборщика мусора влияют на последующее кодирование по-разному.
      const perRow = 0.006 + owner.cols*0.0008;
      const chars = previewRows ? openedMB*1e6 / (previewRows*bytesPerChar) : 0;
      const expected = total*(perRow + chars*0.000018);
      const ratio = (began-owner.textStart) / Math.max(1,expected);
      if (modern && formulaCount) {
        const cells = total*owner.cols;
        owner.htmlBudget = cells*0.0039;
        forecast(began + cells*0.0101,75);
      } else if (owner.duration > total*0.19 && began-owner.textStart > 0) {
        // У больших текстовых листов задержки памяти сильно меняются
        // между запусками. Измеренная скорость надёжнее априорной.
        const textMs = began-owner.textStart;
        owner.htmlBudget = Math.max(total*0.038, textMs*2.22);
        forecast(Math.max(total*0.09, textMs*5.72),64);
      } else {
        forecast(owner.duration*(1 + 0.72*(Math.max(0.82,Math.min(1.38,ratio))-1)),64);
      }
    }
    if (kind === 'csvImport' && stage === 'paste') {
      // Теперь известна фактическая длительность подготовки строк.
      const rowCost = modern ? 0.047 + total*0.00000026 : 0.059+total*0.00000010;
      owner.wideMs = modern ? Math.max(0,(window.r7ImportWidth || 0)-500)*0.00019 : 0;
      forecast(began + total*(rowCost + owner.wideMs),98);
    }
    if (modern && kind === 'undoPaste' && stage === 'paste' && columns) {
      owner.restoring = true;
      owner.restoredCells = columns*total;
      forecast(began + total*columns*0.012 + undoTail());
    }
    const rowBudget = owner.duration;
    let last = -1;
    return (done,queued) => {
      if (owner !== job || last === Infinity) return;
      if (done == null) {
        last = Infinity;
        return;
      }
      if (done < 0 || done > total) return;
      const fraction = done / total;
      if (done>0 && done<total) owner.measured = true;
      // Ограничиваем число сообщений и чтений часов на больших листах.
      const bucket = Math.floor(fraction*200);
      if (bucket <= last) return;
      last = bucket;
      const elapsed = age();
      const left = total-done;
      // Не заменяем прогноз по объёму буфера прогнозом по одной строке
      // заголовков, пока не накопилось достаточно данных.
      if (owner.csvWrite && stage === 'save' && owner.write == null) {
        const rate = (elapsed-began + owner.prepareMs*0.1)/(done+total*0.1);
        forecast(elapsed + left*rate + 500,45);
        return;
      }
      if (kind === 'paste' && stage === 'paste' && owner.payload && columns &&
          !queued && fraction<0.02) return;
      if (kind === 'paste' && stage === 'paste' && queued>0 && owner.binaryCells && done>0) {
        const formulas = Math.min(owner.binaryCells,queued/fraction);
        const transfer = (elapsed-began)/done;
        // Ранние строки содержат накладные расходы и заголовки.
        const cost = modern ? (elapsed-began + owner.binaryCells*0.003)/(done+total*0.12) : transfer;
        const formulaMs = modern ? 0.049 : 0.074;
        forecast(elapsed + left*cost + formulas*formulaMs + extraChecks*0.006,75);
      } else if (kind === 'paste' && stage === 'scan') {
        const scanRate = (elapsed-began+0.05*total*0.001)/(done+0.05*total);
        forecast(elapsed+left*scanRate+(total+extraChecks)*0.003+20,98);
      } else if (modern && kind === 'undoPaste' && stage === 'paste' && columns) {
        // Одна запись истории может восстанавливать целый диапазон.
        const rate = (elapsed-began + total*columns*0.0015)/(done+total*0.1);
        forecast(elapsed + left*rate + undoTail());
      } else if (kind === 'undoPaste' && stage === 'undo') {
        if (owner.restoring) return;
        // После восстановления остаются пересчёт и обновление представления.
        const rate = (elapsed-began + total*0.05*0.001)/(done+total*0.05);
        owner.refresh = total*0.0011 + 30;
        forecast(elapsed + left*rate + owner.refresh + extraChecks*0.0059);
      } else if (kind === 'undoPaste' && stage === 'calc') {
        forecast(elapsed + left*0.0019 + (owner.refresh || 60)*0.7);
      } else if (kind === 'calculate' && stage === 'deps') {
        const rate = (elapsed-began + total*0.05*dependencyCost)/(done+total*0.05);
        forecast(elapsed + left*rate + tail,90);
      } else if (stage === 'calc' && (kind === 'calculate' || kind === 'paste' || kind === 'open')) {
        const cost = kind === 'open' ? (modern ? 0.00075 : 0.0004) : kind === 'paste' ? (owner.queued ? 0.003 : 0.0019) : 0.0036;
        if (modern && kind === 'calculate') {
          const rate = (elapsed-began + total*0.00115)/(done+total*0.30);
          forecast(elapsed + left*rate + 16);
        } else forecast(elapsed + left*cost + (kind === 'open' ? 400 : kind === 'paste' ? 12 : 65));
      } else if (kind === 'open' && stage === 'deps') {
        // На открытии SDK уже построил связи при чтении.
        forecast(elapsed + total*(modern ? 0.00185 : 0.002) + 400,96);
      } else if (kind === 'open' && stage === 'read') {
        if (total > 100 && bucket%20 === 0) {
          // Если чтение дольше прогноза, резервируем время на оставшиеся
          // строки по текущей скорости. Листы разного размера не равновесны.
          const leftMs = done ? left*(elapsed-began)/done : 0;
          forecast(Math.max(owner.duration,elapsed+leftMs+400),92);
        }
      } else if (kind === 'copy') {
        // Когда SDK перешёл к HTML, долю оставшейся работы уточняем
        // по скорости обработки строк. Начало HTML дороже конца.
        if (modern && formulaCount && stage === 'text' && done>0) {
          const cells = total*(owner.cols||1);
          const unit = (elapsed-began + cells*0.00055)/(done+total*0.33);
          forecast(elapsed + left*unit + cells*0.0102,65);
        } else if (stage === 'html') {
          const perRow = 0.017 + (owner.cols||1)*0.003;
          const budget = owner.htmlBudget || total*perRow;
          // После последней строки Р7 ещё упаковывает разметку и
          // отправляет её в системный буфер обмена.
          const packaging = modern ? total*(owner.cols||1)*0.0040 : 0;
          const remaining = budget*(1-fraction) + packaging + 3;
          forecast(elapsed+remaining);
        } else if (stage === 'binary' && bucket===200) {
          // Ряды сериализованы, но ещё предстоят упаковка строк и HTML.
          forecast(Math.max(elapsed + total*0.055,owner.duration),65);
        }
      } else if (kind === 'csvImport' && stage === 'paste') {
        // После заполнения ячеек остаётся обновить импортированный диапазон.
        const prior = modern ? 0.037 + total*0.00000021 + owner.wideMs : 0.059+total*0.00000010;
        const rate = (elapsed-began+0.3*total*prior)/(done+total*0.3);
        forecast(elapsed+left*rate+(modern ? total*(0.01+total*0.000000055) : Math.min(250,total*0.002)));
      } else if (modern && kind === 'csvImport') {
        // Вложенный пересчёт не должен переводить импорт сразу к 98 %.
        const rate = (elapsed-began+20)/(done+total*0.05);
        forecast(Math.max(owner.duration,elapsed+left*rate+150),97);
      } else if (kind === 'paste' && stage === 'formulas') {
        const rate = (elapsed-began+0.08*total*(modern ? 0.032 : 0.064))/(done+0.08*total);
        const remaining = left*rate + extraChecks*0.0059 + total*0.012;
        forecast(elapsed+remaining,96);
      } else if (kind === 'paste' && stage === 'paste') {
        if (formulaCount) {
          const remaining = left*0.155 + total*0.19 + extraChecks*0.0059;
          forecast(elapsed+remaining,90);
        } else {
          const remaining = (rowBudget-began)*(1-fraction)*0.93+12;
          const projected = elapsed + Math.max(0,remaining);
          forecast(0.65*rowBudget+0.35*projected);
        }
      } else if (kind === 'csvOpen') {
        if (stage === 'read' && modern) {
          // Чтение может начаться в любой момент. Оценку оставшихся
          // строк привязываем к часам операции без скачка к 75 %.
          const estimate = Math.max(0,owner.duration-began);
          const rate = (elapsed-began+0.15*estimate)/(done+total*0.15);
          forecast(Math.max(owner.duration,elapsed+left*rate+250),97);
        } else if (stage === 'read') advance(start+span*fraction,99,Math.max(100,owner.duration*0.12));
      } else if (stage !== 'save') {
        advance(start+span*fraction,99,Math.max(100,owner.duration*(1-fraction)));
      }
    };
  };
  window.r7SheetRows = (stream, types, index, sheets) => {
    if (!['open','csvOpen'].includes(job?.kind)) return;
    if (job.kind === 'open' && !job.binaryMB && Number.isFinite(stream.size)) {
      job.binaryMB = stream.size / 1e6;
      // Влияние объёма конвертированных листов до подсчёта формул.
      const duration = Math.max(age()+600, Math.min(9450,3800+job.binaryMB*135) + 26*job.binaryMB);
      const bookMB = job.binaryMB;
      // До первого листа работает нативный конвертер. Учитываем его
      // скорость при первой записи книги. Ограничиваем влияние пауз запуска.
      if (modern && bookMB > 0) {
        const relative = age() / (3000 + 5*bookMB);
        conversionFactor = Math.max(0.95,Math.min(1.17,relative));
      }
      const readMs = Math.min(3700,bookMB*43) + 20*bookMB + bookMB*bookMB*0.029;
      forecast(modern ? age() + readMs*conversionFactor + 580 : duration,90);
    }
    // У копии только собственный курсор. Читаем заголовки записей, пропуская
    // содержимое. Основной курсор SDK и данные книги не меняются.
    try {
      const cursor = Object.create(stream);
      cursor.cur = stream.GetCurPos();
      cursor.XlsbSkipRecord();
      let count = 0;
      while (cursor.cur < cursor.size) {
        const before = cursor.cur;
        const type = cursor.XlsbReadRecordType();
        cursor.XlsbSkipRecord();
        if (cursor.cur <= before || cursor.cur > cursor.size) return;
        if (type === types.rt_ROW_HDR) count++;
        if (type === types.rt_END_SHEET_DATA) return window.r7Measure('read', count, index, sheets);
      }
    } catch { /* При неизвестном формате продолжаем стандартное открытие. */ }
  };
  window.addEventListener('pagehide', stop, {once:true});
})();
