
const $=s=>document.querySelector(s);let DATA=null,W=[],state=JSON.parse(localStorage.getItem('dan-ci-v1')||'{}');
state.cards??={};state.done??={};state.settings??={newCap:30,reviewCap:120,retention:.9,style:'blue'};state.timings??=[];state.session??=null;state.log??=[];
const save=()=>{localStorage.setItem('dan-ci-v1',JSON.stringify(state));scheduleSync()};
const today=()=>new Date().toLocaleDateString('sv-SE');const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const subgroups=()=>Object.keys(DATA.subgroups);let selected=null,view='home',queue=[],current=null,preview=[],started=0,sessionKind='new',answered=null,spellWrong=false;
document.body.className=state.settings.style==='mo'?'mo':'';
fetch('data.json').then(r=>r.json()).then(d=>{DATA=d;W=d.words;render()});
function doneCount(list=W){return list.filter(w=>state.done[w.id]).length}
function due(){const t=today();return W.filter(w=>state.cards[w.id]&&state.cards[w.id].due<=t&&state.cards[w.id].learnedDay!==t)}
function newPool(){return W.filter(w=>(!selected||w.subgroup===selected)&&!state.done[w.id])}
function render(){if(view==='home')home();else if(view==='browse')browse();else if(view==='stats')stats();else if(view==='settings')settings();else if(view==='study')study()}
function home(){const d=doneCount(),pool=newPool();$('#app').innerHTML=`
<div class="top"><button class="pill" onclick="alert('N3：${W.length} 词')">N3 ▾</button><div class="links"><button onclick="view='stats';render()">统计</button><button onclick="view='browse';render()">浏览</button></div></div>
<div class="center" style="margin-top:22px"><div class="muted small" style="letter-spacing:.4em">已背完</div><div class="big">${d} <span>/ ${W.length}</span></div><div class="bar"><i style="width:${d/W.length*100}%"></i></div></div>
<div class="grid">${subgroups().map(g=>{const l=W.filter(w=>w.subgroup===g),c=doneCount(l);return `<button class="card ${selected===g?'sel':''}" onclick="selected=selected==='${g}'?null:'${g}';render()"><b>${g}</b><span class="muted">${c} / ${l.length}</span><div class="bar"><i style="width:${c/l.length*100}%"></i></div></button>`}).join('')}</div>
${state.session?`<button class="continue" onclick="resume()">继续上次：${esc(state.session.label)}（${state.session.words.length}）</button>`:''}
<div class="row"><button class="entry" onclick="startReview()"><b>复习</b><strong>${Math.min(due().length,state.settings.reviewCap)}</strong></button>
<button class="entry" onclick="startNew()"><b>新学</b><strong>${pool.length}</strong></button></div>
<button class="settings" onclick="view='settings';render()">设置</button>
<div class="styleSwitch"><button class="${state.settings.style!=='mo'?'on':''}" onclick="setStyle('blue')">风格一</button><button class="${state.settings.style==='mo'?'on':''}" onclick="setStyle('mo')">风格二</button></div>`}
function setStyle(s){state.settings.style=s;document.body.className=s==='mo'?'mo':'';save();render()}
function shuffle(a){return a.sort(()=>Math.random()-.5)}
function tasks(words,kind){let t=[];words.forEach(w=>{let types=kind==='review'?['meaning','kana','word']:['meaning','kana','word','spell'];types.forEach(x=>{if(x==='kana'&&!/[\u4e00-\u9fff]/.test(w.word))return;t.push({id:w.id,type:x})})});
 shuffle(t);for(let i=1;i<t.length;i++){if(t[i].id===t[i-1].id||(i>1&&t[i].type===t[i-1].type&&t[i].type===t[i-2].type)){let j=t.findIndex((x,k)=>k>i&&x.id!==t[i-1].id);if(j>0)[t[i],t[j]]=[t[j],t[i]]}}return t}
function startNew(){if(state.session)return resume();const words=newPool().slice(0,state.settings.newCap);if(!words.length)return alert('没有新词');
 state.session={kind:'new',label:selected||'N3',words:words.map(w=>w.id),preview:words.map(w=>w.id),queue:tasks(words,'new'),doneTypes:{},elapsed:0};save();resume()}
function startReview(){const words=due().slice(0,state.settings.reviewCap);if(!words.length)return alert('今天没有复习');
 state.session={kind:'review',label:'复习',words:words.map(w=>w.id),preview:[],queue:tasks(words,'review'),doneTypes:{},elapsed:0};save();resume()}
function resume(){sessionKind=state.session.kind;started=Date.now();view='study';render()}
function elapsed(){return (state.session?.elapsed||0)+Math.floor((Date.now()-started)/1000)}
function persistSession(){if(state.session){state.session.elapsed=elapsed();started=Date.now();save()}}
function wordById(id){return W.find(w=>w.id===id)}
function detailHTML(w,tag=''){return `<div class="center">${tag}</div><div class="word">${esc(w.word)}<span class="pitch">${esc(w.pitch)}</span></div>
<div class="reading">${esc(w.reading)} ${w.audio?`<button class="speaker" onclick="play(${w.id})">🔊</button>`:''}</div>
<div class="detail"><p><span class="label">${esc(w.pos)}</span>${esc(w.meaning)}</p>
${w.examples?.length?`<p><span class="label">例句</span></p>${w.examples.map((e,i)=>`<div class="ex">${i+1}. ${esc(e)}<div class="zh">${esc(w.example_translation||'')}</div></div>`).join('')}`:''}
${w.collocations?.length?`<p><span class="label">搭配</span><span style="color:#4a6fa5">${w.collocations.map(esc).join('　')}</span></p>`:''}
${w.synonyms?.length?`<p><span class="label">近义</span><span style="color:#b5654d">${w.synonyms.map((s,i)=>`${i+1}、${esc(s)}`).join('　')}</span></p>`:''}</div>`}
function play(id){const w=wordById(id);if(w?.audio)new Audio(w.audio).play().catch(()=>{})}
function study(){const s=state.session;if(!s){view='home';return render()}
 if(s.preview.length){const w=wordById(s.preview[0]);$('#app').innerHTML=`<button onclick="exitStudy()">×</button><div class="timer">${fmt(elapsed())}</div>${detailHTML(w)}<button class="next" onclick="nextPreview()">下一个</button>`;play(w.id);return}
 if(!s.queue.length)return finish();
 current=s.queue[0];const w=wordById(current.id);answered=null;spellWrong=false;
 const names={meaning:'看单词选释义',kana:'看单词选假名',word:'看释义选单词',spell:'看释义拼单词'};
 let prompt=current.type==='meaning'||current.type==='kana'?w.word:w.meaning;
 let body='';
 if(current.type==='spell'){body=`<input id="spell" type="text" autocomplete="off" placeholder="${'○'.repeat(w.reading.length)}"><button class="forget" onclick="forget()">忘记</button>`}
 else{let opts=options(w,current.type);body=`<div class="opts">${opts.map(o=>`<button class="opt" data-v="${esc(o.v)}" onclick="choose(this,'${esc(o.v).replace(/'/g,"\\'")}')">${esc(o.label)}</button>`).join('')}</div><button class="forget" onclick="forget()">忘记</button><div id="after"></div>`}
 const doneTypes=s.doneTypes[w.id]||0,totalTypes=s.kind==='review'?3:(/[\u4e00-\u9fff]/.test(w.word)?4:3);
 $('#app').innerHTML=`<button onclick="exitStudy()">×</button><div class="timer">${fmt(elapsed())}</div><div class="qtype">${names[current.type]}</div><div class="prompt">${esc(prompt)}</div><div class="dots">${Array.from({length:totalTypes},(_,i)=>`<span class="${i<doneTypes?'on':''}">●</span>`).join('')}</div>${body}`;
 if(current.type==='meaning')play(w.id);
 if(current.type==='spell'){const inp=$('#spell');setTimeout(()=>inp.focus(),50);inp.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)checkSpell()}}}
function fmt(sec){return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
function nextPreview(){state.session.preview.shift();persistSession();render()}
function exitStudy(){persistSession();view='home';render()}
function options(w,type){let val=x=>type==='meaning'?x.meaning:type==='kana'?x.reading:x.word;let pool=shuffle(W.filter(x=>x.id!==w.id&&val(x)!==val(w))).slice(0,3);
 return shuffle([{v:val(w),label:val(w)},...pool.map(x=>({v:val(x),label:val(x)}))])}
function correctVal(w,type){return type==='meaning'?w.meaning:type==='kana'?w.reading:w.word}
function choose(btn,v){if(answered!==null)return;const w=wordById(current.id),ok=v===correctVal(w,current.type);answered=ok;
 document.querySelectorAll('.opt').forEach(o=>{if(o.dataset.v===correctVal(w,current.type))o.classList.add('correct');else if(o===btn&&!ok)o.classList.add('wrong');else o.classList.add('dim')});
 grade(w,ok);$('#after').innerHTML=`<button class="view" onclick="showDetail(${ok})">查看释义</button>`;play(w.id)}
function checkSpell(){const w=wordById(current.id),v=$('#spell').value.trim();const ok=[w.reading,w.word,toHira(v)].includes(v)||toHira(v)===w.reading;
 if(!ok){$('#spell').style.borderColor='#d66';grade(w,false);setTimeout(()=>{$('#spell').value='';$('#spell').style.borderColor='#ddd';$('#spell').focus()},350);return}
 grade(w,true);showDetail(true)}
function toHira(s){return s.replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))}
function forget(){const w=wordById(current.id);grade(w,false);showDetail(false)}
function showDetail(ok){const w=wordById(current.id);$('#app').innerHTML=`<button onclick="exitStudy()">×</button><div class="timer">${fmt(elapsed())}</div>${detailHTML(w,ok?'<span style="color:green">回答正确</span>':'<span style="color:#c44">回答错误</span>')}<button class="next" onclick="nextTask(${ok})">下一个</button>`;play(w.id)}
function nextTask(ok){const s=state.session,t=s.queue.shift();
 if(ok){s.doneTypes[t.id]=(s.doneTypes[t.id]||0)+1}else{s.queue.splice(Math.min(s.queue.length,3+Math.floor(Math.random()*3)),0,t)}
 persistSession();render()}
const FSRS_W=[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542];
function grade(w,ok){const now=Date.now(),c=state.cards[w.id]||{stability:0,difficulty:5,reps:0,lapses:0,learnedDay:today()};
 c.reps++;if(ok){c.stability=c.stability?c.stability*(1+FSRS_W[8]/10):FSRS_W[2];c.difficulty=Math.max(1,c.difficulty-.2)}
 else{c.lapses++;c.stability=Math.max(.1,c.stability*.4||FSRS_W[0]);c.difficulty=Math.min(10,c.difficulty+.5)}
 const interval=Math.max(1,Math.round(c.stability*Math.log(state.settings.retention)/Math.log(.9)));
 c.due=new Date(now+interval*864e5).toLocaleDateString('sv-SE');if(c.due<=today())c.due=new Date(now+864e5).toLocaleDateString('sv-SE');
 state.cards[w.id]=c;state.log.push({id:w.id,ok,at:now});save()}
function finish(){const s=state.session,sec=elapsed();s.words.forEach(id=>state.done[id]=true);
 state.timings.push({date:today(),kind:s.kind,count:s.words.length,seconds:sec,at:Date.now()});state.session=null;save();
 $('#app').innerHTML=`<div class="center" style="margin-top:30vh"><div class="big">背完了</div><p class="muted">本组用时 ${fmt(sec)} · 每词 ${Math.round(sec/s.words.length)} 秒</p><button class="continue" onclick="view='home';render()">回首页</button></div>`}
function browse(){const list=W.filter(w=>!selected||w.subgroup===selected);$('#app').innerHTML=`<button onclick="view='home';render()">‹ 返回</button><h2>${selected||'N3'}（${list.length}）</h2><div class="list">${list.map(w=>`<button onclick="showWord(${w.id})"><span>${esc(w.word)}</span><span class="muted">${esc(w.reading)} ${esc(w.meaning)}</span></button>`).join('')}</div>`}
function showWord(id){$('#app').innerHTML=`<button onclick="view='browse';render()">‹ 返回</button>${detailHTML(wordById(id))}`;play(id)}
function stats(){const byDate={};state.timings.forEach(t=>{(byDate[t.date]??=[]).push(t)});
 $('#app').innerHTML=`<button onclick="view='home';render()">‹ 返回</button><h2>统计</h2><p>已背完 ${doneCount()} / ${W.length}</p><p>待复习 ${due().length}</p><h3>每组计时</h3>${Object.keys(byDate).sort().reverse().map(d=>`<p><b>${d}</b></p>${byDate[d].map((t,i)=>`<p class="muted">第${i+1}组 · ${t.kind==='new'?'新学':'复习'} · ${t.count}词 · ${fmt(t.seconds)}</p>`).join('')}`).join('')||'<p class="muted">暂无</p>'}`}
function settings(){$('#app').innerHTML=`<button onclick="view='home';render()">‹ 返回</button><h2>设置</h2>
<div class="setrow"><span>每日新词</span><input type="number" value="${state.settings.newCap}" onchange="state.settings.newCap=+this.value;save()"></div>
<div class="setrow"><span>每日复习上限</span><input type="number" value="${state.settings.reviewCap}" onchange="state.settings.reviewCap=+this.value;save()"></div>
<div class="setrow"><span>目标记忆率</span><input type="number" step="0.01" min="0.7" max="0.97" value="${state.settings.retention}" onchange="state.settings.retention=+this.value;save()"></div>
<div class="setrow"><span>备份</span><span><button onclick="exportBackup()">导出备份</button> <button onclick="document.querySelector('#file').click()">导入备份</button></span></div>
<p class="muted small">上次备份：${state.lastBackup||'还没备份过'}</p>
<h3>自动备份</h3><p class="muted small">可选。填入自己的 GitHub Gist token 后，进度变化会自动同步到私有 Gist。Token 只存在这台设备浏览器里。</p>
<div class="setrow"><span>Gist token</span><input type="password" value="${esc(localStorage.getItem('gist-token')||'')}" onchange="localStorage.setItem('gist-token',this.value.trim());scheduleSync(true)"></div>
<p class="muted small" id="syncState">${state.lastSync?'上次同步：'+state.lastSync:''}</p>`}
function exportBackup(){state.lastBackup=new Date().toLocaleString();save();const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='dan-ci-backup.json';a.click()}
$('#file').onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(!data.cards||!data.settings)throw 0;
 if(confirm('导入备份并覆盖当前进度？')){state=data;localStorage.setItem('dan-ci-v1',JSON.stringify(state));location.reload()}}catch{alert('不是这个软件的备份文件')}};
let syncTimer=null;function scheduleSync(now=false){clearTimeout(syncTimer);syncTimer=setTimeout(syncGist,now?100:3000)}
async function syncGist(){const token=localStorage.getItem('gist-token');if(!token)return;const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'};
 const body=JSON.stringify({description:'dan-ci backup',public:false,files:{'dan-ci-backup.json':{content:JSON.stringify(state)}}});
 try{let id=localStorage.getItem('gist-id'),r;
  if(id)r=await fetch('https://api.github.com/gists/'+id,{method:'PATCH',headers,body});
  if(!id||!r.ok){r=await fetch('https://api.github.com/gists',{method:'POST',headers,body});const j=await r.json();if(j.id)localStorage.setItem('gist-id',j.id)}
  if(r.ok){state.lastSync=new Date().toLocaleString();localStorage.setItem('dan-ci-v1',JSON.stringify(state));const el=$('#syncState');if(el)el.textContent='上次同步：'+state.lastSync}
 }catch{}}
