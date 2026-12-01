import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=path=>fs.readFileSync(new URL('../'+path,import.meta.url),'utf8');
const game=read('arena-v8/game.js');
const bank=JSON.parse(game.match(/const BANK=(\[.*?\]);/s)[1]);
const report=JSON.parse(read('arena-v8/question-bank-report.json'));
const source=JSON.parse(read('arena-v8/jft-kanji-source.json'));
const norm=s=>s.normalize('NFKC').trim().toLowerCase();
const maps=vm.runInNewContext(game.slice(game.indexOf('const MAPS='),game.indexOf('const WEAPONS='))+';MAPS');
const helpers=game.slice(game.indexOf('function groupBank('),game.indexOf('function renderMaps('));
const shuffle=items=>items.slice().sort(()=>Math.random()-.5);
const select=(rows,i)=>new Function('BANK','MAPS','shuffle','i',helpers+';return groupBank(i)')(rows,maps,shuffle,i);
const deck=i=>new Function('BANK','MAPS','shuffle','i',helpers+';return battleDeck(i)')(bank,maps,shuffle,i);

test('all 1,175 arena entries are short vocabulary/Kanji with four unique choices',()=>{
 assert.equal(bank.length,1175);assert.equal(new Set(bank.map(q=>q.id)).size,bank.length);
 assert.equal(bank.filter(q=>q.group==='vocabulary').length,600);
 assert.equal(bank.filter(q=>q.group==='kanji').length,575);
 for(const q of bank){
  assert.ok(['vocabulary','kanji'].includes(q.group),q.id);
  assert.ok(q.question.length<=80,q.id+' prompt length');
  assert.equal(q.options.length,4,q.id);assert.equal(new Set(q.options.map(norm)).size,4,q.id);
  assert.ok(q.options.every(s=>typeof s==='string'&&s.length<=64),q.id);
  assert.ok(Number.isInteger(q.correct)&&q.correct>=0&&q.correct<4,q.id);
 }
});
test('every entry belongs to exactly one level/map, including all three N4 Kanji groups',()=>{
 const seen=[];
 for(let i=0;i<6;i++){
  const pool=select(bank,i),stats=report.maps[i];
  assert.equal(pool.length,stats.total);assert.equal(pool.filter(q=>q.group==='vocabulary').length,stats.vocabulary);assert.equal(pool.filter(q=>q.group==='kanji').length,stats.kanji);
  for(const q of pool){assert.equal(q.level,maps[i].level);seen.push(q.id);if(q.source==='jft-kanji'){assert.equal(q.map,i);assert.equal(q.lesson,null)}else{assert.ok(q.lesson>=maps[i].lo&&q.lesson<=maps[i].hi)}}
 }
 assert.equal(seen.length,bank.length);assert.equal(new Set(seen).size,bank.length);
});
test('N4 Kanji answers retain the teacher-verified JFT readings without multiple valid choices',()=>{
 const originals=new Map(source.sets.flatMap(s=>s.questions.map(q=>[q.id,q])));
 const rows=bank.filter(q=>q.source==='jft-kanji');assert.equal(rows.length,340);
 for(const row of rows){
  const qs=row.source_ids.map(id=>originals.get(id));assert.ok(qs.every(Boolean));
  const valid=new Set(qs.flatMap(q=>q.accepted.map(i=>norm(q.options[i]))));
  assert.ok(valid.has(norm(row.options[row.correct])),row.id);
  row.options.forEach((s,i)=>{if(i!==row.correct)assert.ok(!valid.has(norm(s)),row.id+' alternative correct reading')});
 }
 const tomorrow=rows.find(q=>q.question.includes('明日'));assert.equal(tomorrow.options.filter(s=>['あした','あす','みょうにち'].includes(s)).length,1);
 const annual=rows.find(q=>q.question.includes('毎年'));assert.equal(annual.options.filter(s=>['まいとし','まいねん'].includes(s)).length,1);
 for(const excluded of report.skipped_jft)assert.ok(!rows.some(q=>q.source_ids.includes(excluded.id)));
});
test('each 30-question match draws 15 words and 15 Kanji; future grammar rows cannot leak in',()=>{
 for(let i=0;i<6;i++)for(let n=0;n<20;n++){
  const sample=deck(i);assert.equal(sample.length,30);assert.equal(new Set(sample.map(q=>q.id)).size,30);
  assert.equal(sample.filter(q=>q.group==='vocabulary').length,15);assert.equal(sample.filter(q=>q.group==='kanji').length,15);
 }
 const invalid={id:'regression-long-grammar',level:'N4',lesson:26,group:'grammar',question:'Long grammar'};
 assert.ok(!select([...bank,invalid],3).some(q=>q.id===invalid.id));
});
