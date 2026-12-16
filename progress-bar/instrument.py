"""Локальные вставки счётчиков для проверенной сборки табличного SDK."""
from hashlib import sha256
from pathlib import Path

SDK_HASH = '4093e284b41a5ea9e62985b35b7c18ebc556d8119281b019b2be3c1164804261'


def instrument(data):
    from launch import current, sdk
    digest = sha256(data).hexdigest()
    if digest not in (SDK_HASH, current[sdk]):
        raise ValueError('Неизвестный SDK Р7. Счётчики рассчитаны на 2026.3.1-3199 и 2026.4.1-4051.')
    source = data.decode()

    def replace(old, new):
        nonlocal source
        if source.count(old) != 1:
            raise ValueError('Неоднозначная точка измерения ' + old[:45])
        source = source.replace(old, new)

    if digest == current[sdk]:
        from instrument4051 import apply
        apply(replace)
        return source

    # Временная книга буфера не всегда содержит листы, на которые
    # ссылается формула. Не объединяем самостоятельные формулы при чтении
    # буфера. Настоящие общие формулы с индексом si обрабатывает сам SDK.
    condition = 'n&&r.t!==aR.cellformulatypeArray&&n.t!==aR.cellformulatypeArray'
    replace(condition, 'n&&!(this.copyPasteObj?.isCopyPaste&&r.si===null)&&' + condition[3:])

    # Добавление/удаление ключа — те же две точки, где SDK сбрасывает rangesTop.
    # При изменении списка слушателей существующая запись остаётся живой.
    index = Path(__file__).with_name('range-index.js').read_text()
    replace('(function(){var cst={1184:', '(function(){' + index + '\nvar cst={1184:')
    for change in ('o.areaMap[c]=h', 'delete o.areaMap[c]'):
        replace(change + ',o.rangesTop=null', change + ',r7Areas.invalidate(o.areaMap),o.rangesTop=null')
    replace('for(var l in a.areaMap)if(a.areaMap[l].bbox.contains(this.nCol,this.nRow))return R1t(o,a.areaMap[l])?null:a.areaMap[l]',
            'var r7hit=r7Areas.first(a.areaMap,this.nCol,this.nRow);if(r7hit)return R1t(o,r7hit)?null:r7hit')

    # Считаем только записи отменяемой точки, не меняя порядок восстановления.
    start = 'l=function(){for(var p=c.Items.length-1;p>=0;p--){var f=c.Items[p];'
    replace(start, 'l=function(){var r7undo=window.r7Measure?.("undo",c.Items.length);' + start.removeprefix('l=function(){'))
    replace('a._addRedoObjectParam(o,f)}a.fillFormulaRangeHistoryController.onUndoPoint(c)',
            'a._addRedoObjectParam(o,f);r7undo?.(c.Items.length-p)}r7undo?.();a.fillFormulaRangeHistoryController.onUndoPoint(c)')

    # Вставка текста/HTML. Цикл подготовки диапазона не входит в счётчик.
    start = 'for(var ne=0;ne<bt;++ne)for(var pe=0;pe<Bt;++pe)for(var kt=0;kt<l;++kt)'
    replace(start, 'var r7p=window.r7Measure?.("paste",bt*Bt*l);try{' + start + '{')
    end = 'this.putInsertedCellIntoRange(Nt,fe,be)}}'
    replace(end, end + 'r7p?.((ne*Bt+pe)*l+kt+1)}}finally{r7p?.()}')

    # Старт оценки до распаковки внутреннего блока, без передачи данных ячеек.
    start = 'window.AscCommon.g_specialPasteHelper.Paste_Process_Start(a),!o&&!h.getCellEditMode()'
    replace(start, 'window.AscCommon.g_specialPasteHelper.Paste_Process_Start(a),typeof r==="string"&&e===AscCommon.c_oAscClipboardDataFormat.Internal&&window.r7Measure?.("payload",r.length),!o&&!h.getCellEditMode()')

    # Вставка собственного диапазона Р7 с возможными повторами и объединениями.
    start = 'for(var wi={},Vi=0;Vi<er;++Vi)for(var yi=0;yi<cr;++yi){'
    replace(start, 'var r7rows=w-o.r1,r7p=window.r7Measure?.("paste",er*cr*r7rows,0,1,M-o.c1);try{' + start)
    replace('for(var $r=0;$r<w-o.r1;++$r)for(var di=0;di<M-o.c1;++di)',
            'for(var $r=0;$r<w-o.r1;++$r){for(var di=0;di<M-o.c1;++di)')
    replace('di===M&&($r=kt.bbox.r2-yi*Ur-o.r1)}}}',
            'di===M&&($r=kt.bbox.r2-yi*Ur-o.r1)}}r7p?.((Vi*cr+yi)*r7rows+$r+1,this.arrFormula.formulas.length)}}}finally{r7p?.()}')

    # В первом проходе SDK собирает формулы, во втором проверяет их состояние.
    # Не обходим книгу повторно. При итерационном расчёте каждый проход отдельный.
    replace('_calculateDirty:function(e){var r=this;if(this._foreachChanged(function(n){if(n&&n.isFormula()){',
            '_calculateDirty:function(e){var r=this,r7n=0,r7i=0,r7p,r7scan=window.r7Measure?.("scan",0);try{if(this._foreachChanged(function(n){if(n&&n.isFormula()){r7n++;if(r7scan&&!(r7n%512))r7scan(r7n);')
    replace('this._foreachChanged(function(n){if(n){n._checkDirty(e);var o=n.getFormulaParsed();',
            'r7scan?.(),r7p=window.r7Measure?.("calc",r7n),this._foreachChanged(function(n){if(n){n._checkDirty(e);var o=n.getFormulaParsed();if(r7p&&n.isFormula())r7p(++r7i);')
    replace('Ja.setShowCycleWarn(!0)},_foreachChanged:', 'Ja.setShowCycleWarn(!0)}finally{r7p?.()}},_foreachChanged:')
    start = 'if(t===Asc.c_oAscCalculateType.All)for(var o=0;o<r.length;++o){var a=r[o];'
    replace(start, 'if(t===Asc.c_oAscCalculateType.All){var r7p=window.r7Measure?.("deps",r.length);try{' + start.split('All)')[1])
    replace('a.buildDependencies()}this.dependencyFormulas.notifyChanged(r)',
            'a.buildDependencies();r7p?.(o+1)}}finally{r7p?.()}}this.dependencyFormulas.notifyChanged(r)')

    # При открытии XLSX Р7 хранит в таблице листов только указатель
    # на блок XLSB. Считаем строки самого блока, без пустых промежутков.
    replace('var M={pos:null,len:null,bNoBuildDep:l,ws:w,row:new AscCommonExcel.Row(w)',
            'var M={r7index:f,r7sheets:this.InitOpenManager.oReadResult.sheetData.length,pos:null,len:null,bNoBuildDep:l,ws:w,row:new AscCommonExcel.Row(w)')
    start = 'Di.prototype.fromXLSB=function(t,e,r,i,n,o){'
    replace(start, start + 'var r7p=window.r7SheetRows?.(t,AscCommonExcel.XLSB,r.r7index,r.r7sheets),r7i=0;try{')
    replace('else if(AscCommonExcel.XLSB.rt_ROW_HDR===e)r.row.clear(),',
            'else if(AscCommonExcel.XLSB.rt_ROW_HDR===e){r7p?.(r7i++);r.row.clear(),')
    replace('else if(AscCommonExcel.XLSB.rt_END_SHEET_DATA===e){t.XlsbSkipRecord();break}else t.XlsbSkipRecord()}',
            '}else if(AscCommonExcel.XLSB.rt_END_SHEET_DATA===e){t.XlsbSkipRecord();r7p?.(r7i);break}else t.XlsbSkipRecord()}finally{r7p?.()}}')

    # Считаем и готовые записи bytes, и записи, сериализованные на месте.
    start = 'var o=this.aCollaborativeActions.concat(Ti.GetSerializeArray(t));if(o.length>0){'
    replace(start, start + 'var r7i=0,r7p=window.r7Measure?.("save",o.reduce((sum,group)=>sum+group.length,0));try{')
    replace('p.bytes?e.push(p.bytes):this._SerializeHistory(a,p,e)}}this.aCollaborativeActions=[]',
            'p.bytes?e.push(p.bytes):this._SerializeHistory(a,p,e);r7p?.(++r7i)}}}finally{r7p?.()}this.aCollaborativeActions=[]')
    # Отложенная запись формул входит в ту же вставку.
    replace('var Xi=di[1].formulas,jn=[];for(lt=0;lt<Xi.length;++lt){',
            'var Xi=di[1].formulas,jn=[],r7p=window.r7Measure?.("formulas",Xi.length);try{for(lt=0;lt<Xi.length;++lt){')
    replace('Ra.setValue(wn,null,!0)})}}this.worksheet.workbook.dependencyFormulas.unlockRecal()',
            'Ra.setValue(wn,null,!0)})}r7p?.(lt+1)}}finally{r7p?.()}this.worksheet.workbook.dependencyFormulas.unlockRecal()')

    # Нативная запись не сообщает количество байтов. Начало и код результата
    # позволяют оценивать длительность по прошлым успешным записям книги.
    replace('v.AscDesktopEditor.LocalFileSave(j,F===S?',
            '(v.r7NativeSave?.(),v.AscDesktopEditor).LocalFileSave(j,F===S?')
    start = 'function P(x,F,E,D,B){s.editor.sync_EndAction('
    replace(start, 'function P(x,F,E,D,B){v.r7NativeSave?.(x==0);s.editor.sync_EndAction(')
    # Р7 сообщает параметры CSV до появления пути исходного файла.
    replace('D.AscDesktopEditor&&D.AscDesktopEditor.LocalStartOpen()',
            'D.AscDesktopEditor&&(D.r7WatchCsv?.(this),D.AscDesktopEditor.LocalStartOpen())')
    # Для импорта открытого CSV начинаем отсчёт после выбора параметров.
    replace('v.AscDesktopEditor.SetAdvancedOptions(ct)}else if(s.c_oAscAdvancedOptionsID.DRM',
            'v.r7Operation?.("csvOpen"),v.AscDesktopEditor.SetAdvancedOptions(ct)}else if(s.c_oAscAdvancedOptionsID.DRM')
    replace('j.isPendingSaveAs=F===!0,j.CoAuthoringApi.askSaveChanges',
            'j.isPendingSaveAs=F===!0,v.r7CsvSave=D?.fileType===s.c_oAscFileType.CSV||(!F&&j.documentFormat==="csv"),j.CoAuthoringApi.askSaveChanges')

    # Копирование состоит из текста, внутреннего блока Р7 и разметки.
    replace('for(var L=!1,U=a.r1;U<=l;++U)if(!(r.model.bExcludeHiddenRows',
            'var r7copy=window.r7Measure?.("text",l-a.r1+1);for(var L=!1,U=a.r1;U<=l;++U)if((r7copy?.(U-a.r1),!(r.model.bExcludeHiddenRows')
    replace('r.model.getRowHidden(U))){for(var Z=!1,it=a.c1;',
            'r.model.getRowHidden(U)))){for(var Z=!1,it=a.c1;')
    replace('for(p=a.r1;p<=M;++p)if(!(r.model.bExcludeHiddenRows&&r.model.getRowHidden(p))){var bt=',
            'var r7html=window.r7Measure?.("html",M-a.r1+1);for(p=a.r1;p<=M;++p)if((r7html?.(p-a.r1),!(r.model.bExcludeHiddenRows&&r.model.getRowHidden(p)))){var bt=')
    # При копировании SDK сериализует непустые строки между текстом и HTML.
    # Используем уже выбранный диапазон без повторного обхода ячеек.
    replace('var h=-1,p=a.getAllRowNoEmpty(),f=new AscCommonExcel.Row(a);',
            'var r7range=l.isCopyPaste,r7bin=r7range?window.r7Measure?.("binary",r7range.r2-r7range.r1+1):null,r7row=-1,h=-1,p=a.getAllRowNoEmpty(),f=new AscCommonExcel.Row(a);')
    replace('function(A,w,M,L,U,Z){h!=w&&(f.setIndex(w),',
            'function(A,w,M,L,U,Z){if(r7bin&&r7row!==w){r7row=w;r7bin(w-r7range.r1)}h!=w&&(f.setIndex(w),')
    replace('a.bExcludeHiddenRows&&l.isCopyPaste),this.memory.XlsbStartRecord(AscCommonExcel.XLSB.rt_END_SHEET_DATA,0)',
            'a.bExcludeHiddenRows&&l.isCopyPaste),r7bin?.(r7range.r2-r7range.r1+1),this.memory.XlsbStartRecord(AscCommonExcel.XLSB.rt_END_SHEET_DATA,0)')
    return source
