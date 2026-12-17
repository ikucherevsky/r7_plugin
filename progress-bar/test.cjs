'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let now = 0, tick, clear, overlays = 0;
const frames = [], events = [];
const ctx = {scale(){}, clearRect(){}, beginPath(){}, fill(){},
  roundRect(x,y,w,h) {
    if (h===74) { overlays++; assert.equal(this.fillStyle,'rgba(18,18,18,.76)'); }
    if (h===4 && this.fillStyle==='#fff') frames.push([this.title,Math.round(w*100/276)]);
  },
  fillText(text){ assert.doesNotMatch(text,/[0-9%≈]/);this.title=text; }};
const canvas = {style:{}, setAttribute(){}, transferControlToOffscreen(){return {getContext:()=>ctx};}};
const window = {addEventListener(){}};
const modern = process.env.R7_BUILD === '4051';
const listeners = new Map();
const document = {hidden:false,
  addEventListener(name,fn){listeners.set(name,fn);},
  removeEventListener(name){listeners.delete(name);},
  currentScript:{dataset:{r7Build:process.env.R7_BUILD}},body:{append(){}}, createElement:()=>canvas, querySelector:()=>({}),
  documentElement:{classList:{add(){},remove(){}}}};
const performance = {now:()=>now,timeOrigin:0};
const worker = {performance,setInterval(fn){tick=fn;return 1;},setTimeout(fn){clear=fn;return 2;},
  clearInterval(id){if(id===1)tick=null;if(id===2)clear=null;}};
vm.runInNewContext(fs.readFileSync(__dirname+'/meter.js','utf8'), {
  Worker:class {
    constructor(code){vm.runInNewContext(code,worker);}
    postMessage(data){events.push(data);worker.onmessage({data});}
  },
  performance, Blob:class {constructor(parts){this.code=parts.join('');}},
  URL:{createObjectURL:b=>b.code,revokeObjectURL(){}}, window,document,
  getComputedStyle:()=>({backgroundColor:'rgb(255,255,255)'})
});
const step=(ms=2100)=>{now+=ms;tick?.();};
const {r7Operation:op,r7Measure:measure,r7NativeSave:save}=window;
function verify(title,success=true) {
  assert.ok(frames.length>1);
  let prev=0;
  for(const [name,n] of frames){
    assert.equal(name,title);
    assert.ok(n>=prev && n<=100);
    prev=n;
  }
  assert.equal(prev===100,success);
  clear?.(); frames.length=0;
}
// Известный долгий прогноз показывает подложку в том же сообщении.
// Неизвестный объём и короткий прогноз не должны давать вспышку.
op('open');
assert.equal(events.at(-1).long,true);
assert.equal(overlays,1);
assert.equal(events.at(-1).kind,'open');
assert.equal(events.at(-1).started,now);
step(100);assert.ok(frames.length>0);
op(null,true);verify('Открытие файла');
for (const kind of ['copy','paste','calculate','csvOpen','csvSave','save','csvImport','undoPaste']) {
  const before=overlays;
  op(kind);step(1999);op(null,true);
  assert.equal(overlays,before,kind);
  assert.equal(frames.length,0,kind);
}
events.length=0;
op('undoPaste');
const restore=measure('undo',1700000);
step(1000);restore(800000);assert.ok(frames.length>0);
step(999);restore(1700000);restore();step(1);step(500);
assert.ok(frames.at(-1)[1]>frames[0][1]);
measure('calc',1000)(500);op(null,true);verify('Отмена вставки');
if (modern) {
  // Две записи истории, в первой восстанавливается большой диапазон.
  op('undoPaste');
  const records = measure('undo',2);
  const rows = measure('paste',5000,0,1,44);
  assert.equal(typeof rows,'function');
  step(1999);rows(2400);assert.ok(frames.length>0);
  step(51);rows(2500);
  const mid = frames.at(-1)[1];
  assert.ok(mid>40 && mid<65);
  step(1100);rows(4000);assert.ok(frames.at(-1)[1]>mid);
  rows(5000);rows();records(2);records();
  op(null,true);verify('Отмена вставки');
}
// Эталонный короткий прогноз. Данные SDK обновляются до показа,
// первая отрисовка не начинает отсчёт заново при превышении порога.
const hiddenCount=overlays;
window.r7ImportRows=10000;
op('csvImport');
assert.equal(events.at(-1).long,false);
const importRows=measure('paste',10000);
step(1999);importRows(4500);assert.equal(frames.length,0);
assert.equal(overlays,hiddenCount);
step(1);assert.equal(overlays,hiddenCount+1);assert.ok(frames[0][1]>30 && frames[0][1]<90);
step(400);importRows(6500);op(null,true);verify('Импорт CSV');
delete window.r7ImportRows;
op('open');step();
const stream={cur:0,size:6,data:[0,1,1,3,1,2],GetCurPos(){return this.cur;},
  XlsbSkipRecord(){if(!this.cur)this.cur++;},XlsbReadRecordType(){return this.data[this.cur++];}};
const types={rt_ROW_HDR:1,rt_END_SHEET_DATA:2};
const first=window.r7SheetRows(stream,types,0,2);
assert.equal(stream.cur,0); first(3);first();
const initial = frames.at(-1)[1]; assert.ok(initial>0 && initial<100);step(300);
stream.size=5;assert.equal(window.r7SheetRows(stream,types),undefined);
const second=measure('read',6,1,2);second(3);second(6);second();
assert.ok(frames.at(-1)[1] > initial && frames.at(-1)[1]<100);
for(const key of ['deps','calc','calc']){const f=measure(key,100);f(1);f(100);f();}
step(30000);assert.ok(frames.at(-1)[1]<100);
op(null,true);verify('Открытие файла');
for(const total of [100,200]) {
  op('paste');step();assert.equal(measure('paste',0),undefined);
  const p=measure('paste',total);p(50);assert.ok(frames.at(-1)[1]>0 && frames.at(-1)[1]<100);
  p(total);p();measure('formulas',400)(300);measure('calc',100)(75);
  op(null,true);verify('Вставка данных');
}
op('calculate');step();measure('calc',40)(30);op(null,true);verify('Пересчёт формул');
for(const ok of [true,false]){
  op('save');step();const f=measure('save',500);f(500);f();op('save');save();
  step(1200);step(20000);assert.ok(frames.at(-1)[1]<100);
  save(ok);op(null);verify('Сохранение файла',ok);
}
assert.equal(events.filter(x=>x.kind==='save').length,2);
for (const [kind,label,part] of [['copy','Копирование данных','html'],['csvOpen','Импорт CSV','read'],['csvImport','Импорт CSV','paste'],['csvSave','Сохранение CSV','save']]) {
  op(kind);step();measure(part,100)(60);
  if(kind==='csvSave'){save();step(1200);save(true);}
  op(null,true);verify(label);
}
// У нового CSV ещё нет пути. Оценка строится по данным предварительного просмотра.
window.Asc = {c_oAscAdvancedOptionsID:{CSV:6}};
op('open');
let preview;
window.r7WatchCsv({asc_registerCallback(name,callback) {
  assert.equal(name,'asc_onAdvancedOptions');
  preview = callback;
}});
const sample = new Uint8Array(1000000);
for(let i=499;i<sample.length;i+=500)sample[i]=10;
preview(6,{asc_getData:()=>sample});
op('csvOpen');
assert.ok(modern ? events.at(-1).ms>1420 && events.at(-1).ms<1440 :
  events.at(-1).ms>1420 && events.at(-1).ms<1470);
step(300);step(20000);
assert.ok(frames.at(-1)[1]<100);
op(null,true);verify('Импорт CSV');
if (modern) {
  // При равном размере в байтах UTF-8 даёт меньше символов на листе.
  function csvForecast(multibyte) {
    op('open');
    // Повторно используем зарегистрированный обработчик текущего документа.
    const bytes = new Uint8Array(10000000);
    if (multibyte) {
      for (let i=0;i<32768;i+=2) {bytes[i]=0xd0; bytes[i+1]=0x90;}
    } else bytes.fill(65,0,32768);
    preview(6,{asc_getData:()=>bytes});
    op('csvOpen');
    const duration = events.at(-1).ms;
    op(null,true);
    return duration;
  }
  assert.ok(csvForecast(true)<csvForecast(false));
  frames.length=0;clear?.();
  // Чтение первой строки не должно сразу переводить полосу к 75 %.
  op('csvOpen');
  const read=measure('read',10000);
  read(1);step(100);assert.ok(frames.at(-1)[1]<10);
  read(9000);step(500);op(null,true);verify('Импорт CSV');

  // Выбор параметров перед нативной записью. Повторный запуск
  // после паузы не должен наследовать время ожидания.
  const visibility=hidden=>{document.hidden=hidden;listeners.get('visibilitychange')();};
  window.Asc.editor={documentFormat:'csv',wbModel:{getActiveWs:()=>({nRowsCount:12002,nColsCount:7})}};
  op('csvSave');save();step(150);visibility(true);step(9000);
  const frozen=frames.length;
  assert.ok(frozen>0 && frames.at(-1)[1]<10);
  step(5000);assert.equal(frames.length,frozen);
  visibility(false);step(999);assert.ok(frames.length>frozen);
  step(1);assert.ok(frames.at(-1)[1]>0 && frames.at(-1)[1]<60);
  const firstFrame=frames.at(-1)[1];
  step(1000);assert.ok(frames.at(-1)[1]>firstFrame);
  step(10000);assert.ok(frames.at(-1)[1]<=96);
  save(true);op(null);verify('Сохранение CSV');
  op('csvSave');save();step(100);visibility(true);step(7000);
  save(false);op(null);visibility(false);assert.ok(frames.every(x=>x[1]<100));frames.length=0;
  // Ctrl+Shift+S из CSV вызывает asc_DownloadAs() без формата.
  // В обоих диалогах время выбора не является временем конвертации.
  for (const wait of [14000, 8000]) {
    op('save');save();step(130);visibility(true);
    const count=overlays;
    step(wait);assert.equal(overlays,count);
    visibility(false);step(32);
    assert.ok(frames.at(-1)[1]>0 && frames.at(-1)[1]<12);
    step(1000);assert.ok(frames.at(-1)[1]>12 && frames.at(-1)[1]<60);
    step(10000);assert.ok(frames.at(-1)[1]<=96);
    save(true);op(null);verify('Сохранение файла');
  }
  op('save');save();step(120);visibility(true);step(9000);
  save(false);op(null);visibility(false);
  assert.ok(frames.every(x=>x[1]<100));frames.length=0;
  delete window.Asc.editor;
}

for(const kind of ['csvSave','save']) {
  op(kind);step();save();step(15000);save(false);op(null,false);
  verify(kind==='csvSave'?'Сохранение CSV':'Сохранение файла',false);
}
// Продолжаем учитывать события рабочего потока и при больших перепадах скорости.
op('calculate');
const deps = measure('deps',1000000);
for (let i=0;i<100;i++){step(i<10?250:210);deps((i+1)*10000);}
deps();step(1500);measure('calc',1000000)(100000);step(2000);
assert.ok(frames.at(-1)[1] >= 85 && frames.at(-1)[1]<100);
op(null,true);verify('Пересчёт формул');
op('copy');measure('text',2000)(1000);step(48);
const binary=measure('binary',2000);binary(1000);step(65);binary(2000);
measure('html',2000)(1100);step(48);op(null,true);assert.equal(frames.length,0);
const estimates=[];
for (const count of [1500,3000]) {
  window.r7ImportRows = count;
  op('csvImport');estimates.push(events.at(-1).ms);step(150);op(null,false);
  step();clear?.();frames.length=0;
}
assert.ok(estimates[1]>estimates[0]);
console.log('Проверены открытие, CSV, копирование, вставка, пересчёт, запись, ошибка, отмена вставки и порог 2 с.');

// История различает точки даже при повторном использовании одного индекса.
{
  const log = [];
  const history = {Index:-1, Points:[], Undo(){this.Index--;return true;}};
  const helper = Object.create({Paste_Process_Start(){},Paste_Process_End(){}});
  const api = {wb:{},asc_registerCallback(){}};
  const el = {append(){},setAttribute(){},classList:{toggle(){}}};
  const doc = {head:el,body:el,documentElement:el,getElementById(){},createElement:()=>el,createTextNode:()=>({})};
  const host = {Asc:{editor:api},document:doc,AscCommon:{History:history,g_specialPasteHelper:helper},
    r7Operation(kind){log.push(kind);}};
  const Asc = {plugin:{}};
  vm.runInNewContext(fs.readFileSync(__dirname+'/plugin/progress.js','utf8'),{
    window:{parent:host,addEventListener(){}},Asc,URL,location:{href:'file:///plugin/index.html'}
  });
  Asc.plugin.init();
  helper.Paste_Process_Start();
  history.Points[++history.Index]={Items:[1]};
  helper.Paste_Process_End();
  log.length=0;
  history.Points[++history.Index]={Items:[2]};
  assert.equal(history.Undo(),true);
  assert.deepEqual(log,[]);
  history.Undo();
  assert.deepEqual(log,['undoPaste',null]);
  history.Index++;
  history.Undo();
  assert.deepEqual(log,['undoPaste',null,'undoPaste',null]);
  history.Points[++history.Index]={Items:[3]};
  history.Undo();
  assert.equal(log.length,4);
}

// Проверяем исходный порядок совпадений, включая пересечения и удаления.
{
  const index=vm.runInNewContext(fs.readFileSync(__dirname+'/range-index.js','utf8')+'\nr7Areas');
  const map={};
  let calls=0;
  function entry(c1,r1,c2,r2){
    return {bbox:{c1,r1,c2,r2,contains(x,y){calls++;return x>=c1 && x<=c2 && y>=r1 && y<=r2;}}};
  }
  function linear(x,y){
    for(const key in map) if(map[key].bbox.contains(x,y)) return map[key];
  }
  assert.equal(index.first(map,1,1),undefined);
  map.a=entry(0,0,3,3);
  for(let i=0;i<513;i++)map['rect'+i]=entry(i%29,i%41,i%29+2,i%41+5);
  map.b=entry(0,0,3,3);
  index.invalidate(map);
  assert.equal(index.first(map,3,3),map.a);
  for(let x=-1;x<34;x++)for(let y=-1;y<50;y++)assert.equal(index.first(map,x,y),linear(x,y));
  delete map.a;
  index.invalidate(map);
  assert.equal(index.first(map,0,0),map.rect0);
  const separate={};
  for(let i=0;i<25000;i++)separate['row'+i]=entry(1,i,4,i);
  calls=0;
  for(let i=0;i<100000;i++)assert.equal(index.first(separate,5,i%25000),undefined);
  assert.equal(calls,0);
  assert.equal(index.first(separate,4,24999),separate.row24999);
  assert.ok(calls<=16);
  assert.equal(index.first(map,0,0),map.rect0);
  console.log('Поиск диапазонов совпадает с линейным, проверены края, пересечения и удаление.');
}

// При плотной вставке до окончания разбора строк остаётся и запись формул.
op('paste');
measure('payload',16000000);
const rows = measure('paste',4000,0,1,50);
for(let i=1;i<=40;i++){step(145);rows(i*100,i*4600);}
rows();
assert.ok(frames[0][1]<20 && frames.at(-1)[1]<45);
const pending=measure('formulas',184000);
for(let i=1;i<=40;i++){step(275);pending(i*4600);}
pending();
const scan=measure('scan',0);
step(800);scan(100000);scan();
step(400);measure('calc',284000)(240000);op(null,true);verify('Вставка данных');

// Одна строка заголовка не должна ускорять заполнение полосы.
op('paste');
measure('payload',80000000);
step(2500);
const batch=measure('paste',24000,0,1,40);
batch(1,0);step(100);
assert.ok(frames.at(-1)[1]<6);
batch(120,4500);step(7000);batch(6000,220000);
assert.ok(frames.at(-1)[1]<30);
batch();op(null,true);verify('Вставка данных');

// Перестановка порядка прямоугольников, другая карта, полные столбцы и строки.
{
  const index=vm.runInNewContext(fs.readFileSync(__dirname+'/range-index.js','utf8')+'\nr7Areas');
  let seed=1307;
  const random=n=>((seed=Math.imul(seed,1664525)+1013904223>>>0)%n);
  for (let pass=0;pass<7;pass++){
    const map={};
    for (let i=0;i<300;i++){
      const c1=random(500),r1=random(10000);
      const c2=i%19===0?16383:c1+random(40),r2=i%17===0?1048575:r1+random(400);
      map['k'+random(5000)]={bbox:{c1,r1,c2,r2,contains(c,r){return c1<=c&&c<=c2&&r1<=r&&r<=r2;}}};
    }
    const ordered=Object.values(map);
    for(let trial=0;trial<2000;trial++){
      const c=random(600),r=random(12000);
      assert.equal(index.first(map,c,r),ordered.find(x=>x.bbox.contains(c,r)));
    }
  }
  console.log('14 000 сравнений на перемешанных диапазонах прошли.');
}
