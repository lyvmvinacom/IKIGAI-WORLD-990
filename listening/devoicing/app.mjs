import {LESSON_ID,PARTS,DEMOS,QUESTIONS,isCorrect} from './data.mjs';
const $=id=>document.getElementById(id),host=$('app'),player=$('player');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const userKey=new URLSearchParams(location.search).get('player')||'guest';
const storageKey=`${LESSON_ID}:${userKey}`;
let metadata={},position=0,answers=[],selected=null,checked=false,listened=false,playToken=0,rate=1;
try{metadata=await (await fetch('audio/manifest.json')).json();}catch{}
function stop(){playToken++;player.pause();player.removeAttribute('src');player.load();player.ontimeupdate=null;player.onended=null;player.onerror=null;}
function getSaved(){try{return JSON.parse(localStorage.getItem(storageKey)||'null');}catch{return null;}}
function setStatus(text){const node=$('audioStatus');if(node)node.textContent=text;}
async function play(src,{onHeard=null,speechEnd=null}={}){
  stop();const token=playToken;player.src=src;player.playbackRate=rate;
  player.onerror=()=>{if(token===playToken)setStatus('Chưa tải được âm thanh. Kiểm tra kết nối rồi bấm nghe lại.');};
  player.ontimeupdate=()=>{if(token===playToken&&speechEnd&&player.currentTime>=speechEnd)onHeard?.();};
  player.onended=()=>{if(token!==playToken)return;onHeard?.();setStatus('Đã nghe xong. Bạn có thể nghe lại.');};
  setStatus('Đang phát âm thanh…');
  try{await player.play();}catch{if(token===playToken)setStatus('Âm thanh chưa phát được. Hãy chạm lại nút Nghe bài.');}
}
function highlight(text,targets){
  const marks=new Map();
  for(const [word,kana] of targets){let at=text.indexOf(word);while(at>=0){const target=at+word.indexOf(kana);if(target>=at)marks.set(target,kana.length);at=text.indexOf(word,at+word.length);}}
  let html='';for(let i=0;i<text.length;i++){if(marks.has(i)){const len=marks.get(i);html+=`<span class="focus">${esc(text.slice(i,i+len))}</span>`;i+=len-1;}else html+=esc(text[i]);}return html;
}
function partTitle(part){let html=esc(part.label);for(const [word,reading] of part.ruby)html=html.replaceAll(word,`<ruby>${word}<rt>${reading}</rt></ruby>`);return html;}
function credits(){return `<footer><details><summary>Nguồn học và giọng đọc</summary><p>Nội dung bài tập do IKIGAI biên soạn, phù hợp luyện tập trước khi nghe JFT A2. Đây là bài luyện riêng, không phải đề thi chính thức.</p><p>Tham khảo quy tắc: <a href="https://www.coelang.tufs.ac.jp/mt/ja/pmod/practical/02-11-01.php" target="_blank" rel="noopener">Đại học Ngoại ngữ Tokyo — nghe nguyên âm vô thanh hóa</a>.</p><p>MP3 dùng giọng tổng hợp Open JTalk. Giọng Mei: MMDAgent Project Team, Nagoya Institute of Technology, CC BY 3.0. Giọng nam NIT ATR503 M001: Nagoya Institute of Technology, CC BY 3.0. <a href="audio/CREDITS.txt" target="_blank">Thông tin ghi công</a>. Khi luyện hội thoại thực tế, nghe thêm nhiều người nói vì mức độ vô thanh hóa có thể khác nhau.</p></details></footer>`;}
function home(){
  document.body.classList.remove('quiz');stop();const saved=getSaved();
  host.innerHTML=`<div class="intro"><section class="panel"><div class="eyebrow">BÀI MẪU 01 — JFT A2</div><h1>Nghe vô thanh hóa</h1><p>Nhận ra từ quen thuộc khi nguyên âm <b>i, u</b> nghe rất nhẹ.</p><button id="start" class="primary">Bắt đầu 12 câu</button><div class="steps"><span>So sánh âm</span><span>Nghe từ và câu</span><span>Nghe hội thoại</span></div><p class="notice">Không cần nghe rõ từng nguyên âm mới hiểu được từ. Hãy chú ý phần hơi, phụ âm còn lại và ngữ cảnh. Khi nhắc lại, giữ nhịp từ; không cố nuốt cả chữ kana.</p><p><b>12 câu, khoảng 15–20 phút</b> gồm luyện nghe, đối chiếu và nhắc lại. Sau mỗi câu, bạn xem lời thoại cùng vị trí cần chú ý.</p>${saved?`<p class="score-note">Lần gần nhất: ${saved.last}/12. Cao nhất trên thiết bị: ${saved.best}/12.</p>`:''}<p class="compact-note">Mỗi câu có khoảng nghỉ trước lời nghe và 10 giây để suy nghĩ ở cuối. Bạn chủ động chuyển câu khi sẵn sàng.</p></section><section class="panel"><h2>Nghe thử trước khi làm</h2><p class="compact-note">“Âm rõ” cố ý đọc rõ nguyên âm để đối chiếu; “Tự nhiên” có vô thanh hóa. Màu cam đánh dấu kana chứa nguyên âm i hoặc u cần chú ý, không phải bỏ cả kana.</p>${DEMOS.map((d,i)=>`<div class="demo"><div class="demo-word">${highlight(d.word,[[d.word,d.target]])}<small>${esc(d.meaning)} — chú ý ${d.vowel}</small></div><button data-demo="${i}-clear">Âm rõ</button><button data-demo="${i}-natural">Tự nhiên</button></div>`).join('')}<div id="audioStatus" class="status" role="status" aria-live="polite"></div><button id="stopDemo">Dừng âm thanh</button></section></div>${credits()}`;
  window.scrollTo(0,0);
  $('start').onclick=()=>{answers=[];position=0;renderQuestion();};
  host.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>play(`audio/demo-${b.dataset.demo}.mp3`));
  $('stopDemo').onclick=()=>{stop();setStatus('Đã dừng.');};
}
function transcript(q){return q.turns.map(t=>`<p class="transcript">${q.turns.length>1?`<b>${t.role}:</b> `:''}${highlight(t.text,q.targets)}</p>`).join('');}
function renderQuestion(){
  document.body.classList.add('quiz');stop();checked=false;listened=false;selected=null;const q=QUESTIONS[position],part=PARTS[q.part];
  host.innerHTML=`<div class="question-head"><div class="part" lang="ja">${partTitle(part)}</div><span class="counter">Câu ${q.number}/12</span></div><div class="progress" role="progressbar" aria-label="Tiến độ bài luyện" aria-valuemin="0" aria-valuemax="12" aria-valuenow="${position}"><span style="width:${position/12*100}%"></span></div><div class="exercise"><section class="panel"><div class="eyebrow">${q.part===0?'NHẬN DIỆN TỪ':q.part===1?'NGHE CÂU NGẮN':'NGHE HỘI THOẠI'}</div><p>${esc(part.vi)}</p><div class="audio-area"><div class="audio-actions"><button id="listen" class="primary">Nghe bài</button><button id="stopAudio">Dừng</button></div><label>Tốc độ <select id="rate"><option value="1" ${rate===1?'selected':''}>1× — gốc</option><option value="0.85" ${rate===.85?'selected':''}>0,85× — luyện chậm</option></select></label><div id="audioStatus" class="status" role="status" aria-live="polite">Nghe hết lời nói để mở nút kiểm tra.</div></div><p class="compact-note">Lượt đầu dùng tốc độ gốc. Nếu chưa nhận ra từ, nghe chậm một lượt rồi trở về 1×.</p></section><section class="panel"><div class="prompt" lang="ja">${esc(q.prompt)}</div><form id="answerForm">${q.choices?`<div class="choices" role="group" aria-label="Chọn đáp án">${q.choices.map((c,i)=>`<button type="button" class="choice" data-choice="${i}" aria-pressed="false" lang="ja">${'ABC'[i]}. ${esc(c)}</button>`).join('')}</div>`:`<label class="answer-label" for="answerInput">Câu trả lời</label><input class="answer-input" id="answerInput" lang="ja" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Nhập bằng hiragana / katakana" maxlength="60">`}<div class="actions"><button class="primary" id="check" type="submit" disabled>Kiểm tra</button><button type="button" id="home">Về bài học</button></div></form><div id="feedback" aria-live="polite"></div></section></div>`;
  window.scrollTo(0,0);
  const updateCheck=()=>{$('check').disabled=checked||!listened||(q.choices?selected===null:!$('answerInput').value.trim());};
  const markHeard=()=>{listened=true;updateCheck();};
  $('listen').onclick=()=>play(`audio/q${String(q.number).padStart(2,'0')}.mp3`,{onHeard:markHeard,speechEnd:metadata.questions?.find(r=>r.number===q.number)?.speechEnd});
  $('stopAudio').onclick=()=>{stop();setStatus('Đã dừng. Bấm Nghe bài để nghe từ đầu.');};
  $('rate').onchange=e=>{rate=Number(e.target.value);player.playbackRate=rate;};
  $('home').onclick=()=>{if(answers.length&&!confirm('Về bài học sẽ bắt đầu lại lượt luyện này. Tiếp tục?'))return;home();};
  if(q.choices)host.querySelectorAll('[data-choice]').forEach(b=>b.onclick=()=>{if(checked)return;selected=Number(b.dataset.choice);host.querySelectorAll('[data-choice]').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));updateCheck();});
  else $('answerInput').oninput=updateCheck;
  $('answerForm').onsubmit=e=>{
    e.preventDefault();if($('check').disabled)return;checked=true;stop();setStatus('Đã kiểm tra. Nghe riêng lời thoại để đối chiếu.');
    const value=q.choices?selected:$('answerInput').value.trim(),ok=isCorrect(q,value);
    answers.push({id:q.id,value,ok});updateCheck();
    host.querySelectorAll('[data-choice],#answerInput').forEach(n=>n.disabled=true);
    const fb=$('feedback');fb.className='feedback'+(ok?'':' bad');
    fb.innerHTML=`<h3>${ok?'Đúng rồi!':'Cùng nghe lại nhé'}</h3><p>Đáp án: <b lang="ja">${esc(q.answer)}</b></p>${transcript(q)}<p class="meaning">${esc(q.meaning)}</p><p>${esc(q.tip)}</p><p class="compact-note">Màu cam: kana chứa nguyên âm i/u cần chú ý. Nghe âm thanh để đối chiếu.</p><div class="actions"><button id="replay">Nghe riêng lời thoại</button><button class="primary" id="next">${position===11?'Xem kết quả':'Câu tiếp theo'}</button></div>`;
    $('replay').onclick=()=>play(`audio/q${String(q.number).padStart(2,'0')}-dialogue.mp3`);
    $('next').onclick=()=>{position++;position<QUESTIONS.length?renderQuestion():result();};
    $('next').focus({preventScroll:true});
  };
}
function result(){
  document.body.classList.remove('quiz');stop();const correct=answers.filter(a=>a.ok).length,saved=getSaved();let savedOK=true;
  try{localStorage.setItem(storageKey,JSON.stringify({last:correct,best:Math.max(correct,Number(saved?.best)||0),at:new Date().toISOString()}));}catch{savedOK=false;}
  const misses=QUESTIONS.filter((q,i)=>!answers[i].ok),targets=[...new Set(misses.flatMap(q=>q.targets.map(t=>t[0])))];
  host.innerHTML=`<section class="panel"><div class="eyebrow">HOÀN THÀNH BÀI MẪU 01</div><h1>Kết quả luyện nghe</h1><div class="result-number">${correct}/12</div><p>${correct===12?'Bạn đã nhận diện và hiểu đúng toàn bộ câu trong lượt này. Hãy nghe lại ở tốc độ gốc và nhắc lại từng cụm.':'Hãy nghe lại những câu chưa đúng, đối chiếu âm với chữ, rồi nhắc lại từng cụm.'}</p>${targets.length?`<p>Từ cần nghe lại: <b lang="ja">${targets.map(esc).join('、')}</b>.</p>`:''}<p class="score-note">${savedOK?'Đã lưu điểm trên thiết bị này theo tài khoản đang mở.':'Trình duyệt chưa lưu được điểm trên thiết bị này.'} Bài mẫu chưa cộng EXP hoặc xu.</p><div class="actions"><button class="primary" id="again">Luyện lại 12 câu</button><button id="backHome">Xem cách luyện</button></div></section><div class="review-list">${QUESTIONS.map((q,i)=>`<details class="review-row"><summary>Câu ${q.number} — ${answers[i].ok?'Đúng':'Cần luyện lại'} — <span lang="ja">${esc(q.answer)}</span></summary><p>Bạn trả lời: <span lang="ja">${esc(q.choices?q.choices[answers[i].value]:answers[i].value)}</span></p>${transcript(q)}<p>${esc(q.meaning)}</p><p>${esc(q.tip)}</p><button data-review="${q.number}">Nghe lại lời thoại</button></details>`).join('')}</div><div id="audioStatus" class="status" role="status" aria-live="polite"></div>${credits()}`;
  window.scrollTo(0,0);
  $('again').onclick=()=>{answers=[];position=0;renderQuestion();};$('backHome').onclick=home;
  host.querySelectorAll('[data-review]').forEach(b=>b.onclick=()=>play(`audio/q${String(b.dataset.review).padStart(2,'0')}-dialogue.mp3`));
}
$('exit').onclick=e=>{stop();if(window.parent!==window){e.preventDefault();window.parent.postMessage('devoicing-close',location.origin);}};
window.addEventListener('pagehide',stop);
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&window.parent!==window){stop();window.parent.postMessage('devoicing-close',location.origin);}});
home();
