import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {QUESTIONS,DEMOS,PARTS,isCorrect} from '../listening/devoicing/data.mjs';
const media=new URL('../listening/devoicing/audio/',import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL('manifest.json',media)));
test('one 12-question lesson has ordered IDs, reviewed answers and matching audio',()=>{
 assert.equal(QUESTIONS.length,12);assert.equal(manifest.questions.length,12);
 assert.equal(new Set(QUESTIONS.map(q=>q.id)).size,12);
 for(const [i,q] of QUESTIONS.entries()){
  assert.equal(q.number,i+1);assert.equal(q.id,manifest.questions[i].id);
  assert.equal(q.part,Math.floor(i/4));
  if(q.choices){assert.equal(new Set(q.choices).size,3);assert.equal(q.choices[q.correct],q.answer);q.choices.forEach((_,n)=>assert.equal(isCorrect(q,n),n===q.correct));}
  else {for(const a of q.accepted)assert(isCorrect(q,a));assert(isCorrect(q,q.answer));}
  assert(!isCorrect(q,null));assert(!isCorrect(q,''));
  assert(fs.statSync(new URL(`q${String(q.number).padStart(2,'0')}.mp3`,media)).size>1000);
  assert(fs.statSync(new URL(`q${String(q.number).padStart(2,'0')}-dialogue.mp3`,media)).size>1000);
  assert.deepEqual(manifest.questions[i].segments.map(t=>t.text),q.turns.map(t=>t.tts));
 }
 assert.equal(PARTS[0].label,'問題 1．質問を聞いて、答えを書きなさい。');
});
test('kana input tolerates common scripts and spacing without matching unrelated words',()=>{
 assert(isCorrect(QUESTIONS[0],' クツ。 '));assert(isCorrect(QUESTIONS[4],'下に'));assert(isCorrect(QUESTIONS[7],'２つ'));
 assert(!isCorrect(QUESTIONS[0],'くす'));assert(!isCorrect(QUESTIONS[4],'うえ'));assert(!isCorrect(QUESTIONS[7],'ひとつ'));
});
test('comparison audio differs in devoicing; full-question timing retains 1, 3, 10 seconds',()=>{
 assert.equal(manifest.demos.length,DEMOS.length);
 for(const d of manifest.demos){assert(d.natural.some(p=>p==='I'||p==='U'));assert(!d.clear.some(p=>p==='I'||p==='U'));assert.deepEqual(d.natural.map(p=>p==='I'?'i':p==='U'?'u':p),d.clear);}
 assert.deepEqual(manifest.pauses,{afterNumber:1,beforeDialogue:3,afterDialogue:10});
 for(const q of manifest.questions){assert(Math.abs(q.dialogueStart-q.promptEnd-3)<.001);assert(Math.abs(q.duration-q.speechEnd-10)<.001);assert(q.promptStart>1);assert(q.segments.some(t=>t.phones.some(p=>p==='I'||p==='U')));}
 assert(fs.statSync(new URL('lesson-01.mp3',media)).size>100000);
});
