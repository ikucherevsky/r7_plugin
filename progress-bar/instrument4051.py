"""Точки измерений для Р7 2026.4.1-4051. Вызываются после проверки SHA-256."""
from pathlib import Path


def apply(replace):
    def after(marker, code):
        replace(marker, marker + code)

    def before(marker, code):
        replace(marker, code + marker)

    # Временная книга не содержит всех листов исходной книги.
    after('n&&r.t!==QL.cellformulatypeArray&&n.t!==QL.cellformulatypeArray',
          '&&!(this.copyPasteObj?.isCopyPaste&&r.si===null)')
    replace('(function(){var H_={16501:', '(function(){' + Path(__file__).with_name('range-index.js').read_text() + '\nvar H_={16501:')
    for change in ('n.areaMap[a]=l', 'delete n.areaMap[a]'):
        replace(change+',n.rangesTop=null', change+',r7Areas.invalidate(n.areaMap),n.rangesTop=null')
    replace('for(let a in o.areaMap)if(o.areaMap[a].bbox.contains(this.nCol,this.nRow))return nDe(s,o.areaMap[a])?null:o.areaMap[a]',
            'const r7hit=r7Areas.first(o.areaMap,this.nCol,this.nRow);if(r7hit)return nDe(s,r7hit)?null:r7hit')

    before('for(let a=o.Items.length-1;a>=0;--a){const l=o.Items[a];',
           'const r7undo=window.r7Measure?.("undo",o.Items.length);')
    replace('r._addRedoObjectParam(e,l)}r.fillFormulaRangeHistoryController.onUndoPoint(o)',
            'r._addRedoObjectParam(e,l);r7undo?.(o.Items.length-a)}r7undo?.();r.fillFormulaRangeHistoryController.onUndoPoint(o)')

    # Буфер HTML и текст.
    loop = 'for(var tt=0;tt<st;++tt)for(var ft=0;ft<ot;++ft)for(var at=0;at<a;++at)'
    replace(loop, 'var r7p=window.r7Measure?.("paste",st*ot*a);try{'+loop+'{')
    after('this.putInsertedCellIntoRange(yt,Lt,Ut)}}','r7p?.((tt*ot+ft)*a+at+1)}}finally{r7p?.()}')
    after('window.AscCommon.g_specialPasteHelper.Paste_Process_Start(o);try{',
          'if(typeof r==="string"&&e===AscCommon.c_oAscClipboardDataFormat.Internal)window.r7Measure?.("payload",r.length);')

    # Внутренний буфер и очередь отложенных формул.
    before('const ur={};for(let fr=0;fr<ye;++fr)for(let Ne=0;Ne<be;++Ne){',
           'const r7rows=m-n.r1,r7p=window.r7Measure?.("paste",ye*be*r7rows,0,1,g-n.c1);try{')
    after('for(let pr=0;pr<m-n.r1;++pr)','{')
    replace('br===g&&(pr=yt.bbox.r2-Ne*we-n.r1)}}}',
          'br===g&&(pr=yt.bbox.r2-Ne*we-n.r1)}}r7p?.((fr*be+Ne)*r7rows+pr+1,this.arrFormula.formulas.length)}}}finally{r7p?.()}')
    replace('var Ve=De[1].formulas,Ge=[];for(f=0;f<Ve.length;++f){',
            'var Ve=De[1].formulas,Ge=[],r7p=window.r7Measure?.("formulas",Ve.length);try{for(f=0;f<Ve.length;++f){')
    replace('kr.setValue(ur,null,!0)})}}this.worksheet.workbook.dependencyFormulas.unlockRecal()',
            'kr.setValue(ur,null,!0)})}r7p?.(f+1)}}finally{r7p?.()}this.worksheet.workbook.dependencyFormulas.unlockRecal()')

    # В 4051 изменился порядок обработки общих формул и циклических ссылок.
    replace('_calculateDirty:function(t){const e=this;this._foreachChanged(function(r){if(r&&r.isFormula()){',
            '_calculateDirty:function(t){const e=this;let r7n=0,r7i=0,r7p,r7scan=window.r7Measure?.("scan",0);try{this._foreachChanged(function(r){if(r&&r.isFormula()){r7n++;if(r7scan&&!(r7n%512))r7scan(r7n);')
    marker='this._foreachChanged(function(r){if(r){r._checkDirty(t);const i=r.getFormulaParsed();'
    replace(marker,'r7scan?.(),r7p=window.r7Measure?.("calc",r7n),'+marker+'if(r7p&&r.isFormula())r7p(++r7i);')
    after('ao.getShowCycleWarn()&&ao.setShowCycleWarn(!0)', '}finally{r7p?.()}')
    after('if(t===Asc.c_oAscCalculateType.All){const s=n?null:new Set;',
          'const r7p=window.r7Measure?.("deps",r.length);try{')
    replace('a.parse(),a.buildDependencies())}}}if(this.dependencyFormulas.notifyChanged(r),n)',
            'a.parse(),a.buildDependencies())}r7p?.(o+1)}}finally{r7p?.()}}if(this.dependencyFormulas.notifyChanged(r),n)')

    replace('var p={pos:null,len:null,bNoBuildDep:a,ws:A,row:new AscCommonExcel.Row(A)',
            'var p={r7index:f,r7sheets:this.InitOpenManager.oReadResult.sheetData.length,pos:null,len:null,bNoBuildDep:a,ws:A,row:new AscCommonExcel.Row(A)')
    after('Gr.prototype.fromXLSB=function(t,e,r,i,n,s){',
          'var r7p=window.r7SheetRows?.(t,AscCommonExcel.XLSB,r.r7index,r.r7sheets),r7i=0;try{')
    replace('else if(AscCommonExcel.XLSB.rt_ROW_HDR===e)r.row.clear(),',
            'else if(AscCommonExcel.XLSB.rt_ROW_HDR===e){r7p?.(r7i++);r.row.clear(),')
    replace('else if(AscCommonExcel.XLSB.rt_END_SHEET_DATA===e){t.XlsbSkipRecord();break}else t.XlsbSkipRecord()}',
            '}else if(AscCommonExcel.XLSB.rt_END_SHEET_DATA===e){t.XlsbSkipRecord();r7p?.(r7i);break}else t.XlsbSkipRecord()}finally{r7p?.()}}')

    after('var s=this.aCollaborativeActions.concat(Er.GetSerializeArray(t));if(s.length>0){',
          'var r7i=0,r7p=window.r7Measure?.("save",s.reduce((sum,group)=>sum+group.length,0));try{')
    replace('u.bytes?e.push(u.bytes):this._SerializeHistory(o,u,e)}}this.aCollaborativeActions=[]',
            'u.bytes?e.push(u.bytes):this._SerializeHistory(o,u,e);r7p?.(++r7i)}}}finally{r7p?.()}this.aCollaborativeActions=[]')
    replace('y.AscDesktopEditor.LocalFileSave(N,G===x?', '(y.r7NativeSave?.(),y.AscDesktopEditor).LocalFileSave(N,G===x?')
    before('(0,F.dD)(h.editor,E===0),h.editor.sync_EndAction(', 'y.r7NativeSave?.(E===0);')
    replace('y.AscDesktopEditor&&y.AscDesktopEditor.LocalStartOpen()',
            'y.AscDesktopEditor&&(y.r7WatchCsv?.(this),y.AscDesktopEditor.LocalStartOpen())')
    before('y.AscDesktopEditor.SetAdvancedOptions(z)}else if(h.c_oAscAdvancedOptionsID.DRM','y.r7Operation?.("csvOpen"),')
    after('Y.isPendingSaveAs=G===!0;', 'y.r7CsvSave=R?.fileType===h.c_oAscFileType.CSV||(!G&&Y.documentFormat==="csv");')

    for stage,idx,end,decl in [('text','c','o','var '),('html','m','B','')]:
        loop=f'for({decl}{idx}=s.r1;{idx}<={end};++{idx}){{if(e.model.bExcludeHiddenRows'
        replace(loop, f'const r7copy=window.r7Measure?.("{stage}",{end}-s.r1+1);'+loop.replace('{if(', '{r7copy?.('+idx+'-s.r1);if('))
    before('var c=-1,u=o.getAllRowNoEmpty(),f=new AscCommonExcel.Row(o);',
           'var r7range=a.isCopyPaste,r7bin=r7range?window.r7Measure?.("binary",r7range.r2-r7range.r1+1):null,r7row=-1;')
    replace('function(d,A,p,m,g,S){c!=A&&(f.setIndex(A),',
            'function(d,A,p,m,g,S){if(r7bin&&r7row!==A){r7row=A;r7bin(A-r7range.r1)}c!=A&&(f.setIndex(A),')
    replace('o.bExcludeHiddenRows&&a.isCopyPaste),this.memory.XlsbStartRecord(AscCommonExcel.XLSB.rt_END_SHEET_DATA,0)',
            'o.bExcludeHiddenRows&&a.isCopyPaste),r7bin?.(r7range.r2-r7range.r1+1),this.memory.XlsbStartRecord(AscCommonExcel.XLSB.rt_END_SHEET_DATA,0)')
