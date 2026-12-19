const CONFIG={variant:'white',storage:'dan-ci-2-v1',dataUrl:'../data.json',audioPrefix:'../',backupName:'dan-ci-2-backup.json',gistTokenKey:'gist-token-2',gistIdKey:'gist-id-2',gistDescription:'dan-ci-2 backup'};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let DATA=null,W=[],state=loadState(),selected=null,view='home',started=0,answeredAt=0,statsRange=30,showBook=false,clearStep=0,showSettings=false,audioEl=null,audioBlobs=new Map(),audioLoading=new Map(),audioSeq=0,pendingAudio=null,playedAudioKeys=new Set(),audioRetryArmed=false,audioUnlocked=false;
function defaults(){return{cards:{},done:{},settings:{newCap:30,reviewCap:120,retention:.9},timings:[],session:null,log:[],lastBackup:'',lastSync:''}}
function loadState(){try{const s=JSON.parse(localStorage.getItem(CONFIG.storage)||'{}'),d=defaults();return{...d,...s,settings:{...d.settings,...(s.settings||{})}}}catch{return defaults()}}
function save(){localStorage.setItem(CONFIG.storage,JSON.stringify(state));scheduleSync()}
const today=()=>new Date().toLocaleDateString('sv-SE');
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const subgroups=()=>Object.keys(DATA.subgroups);
const wordById=id=>W.find(w=>w.id===id);
const doneCount=(list=W)=>list.filter(w=>state.done[w.id]).length;
const fmt=sec=>String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
function dueWords(){const t=today();return W.filter(w=>state.done[w.id]&&state.cards[w.id]&&state.cards[w.id].due<=t&&state.cards[w.id].learnedDay!==t)}
function introducedIncomplete(scope){return W.filter(w=>(!scope||w.subgroup===scope)&&!state.done[w.id]&&state.cards[w.id])}
function newToday(){const t=today();return W.filter(w=>state.cards[w.id]?.learnedDay===t).length}
function newPool(scope=selected){return W.filter(w=>(!scope||w.subgroup===scope)&&!state.done[w.id]&&!state.cards[w.id])}
function backlogPaused(){return dueWords().length>state.settings.reviewCap}
fetch(CONFIG.dataUrl).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(d=>{DATA=d;W=d.words;render()}).catch(()=>{$('#app').innerHTML='<div class="empty">词表加载失败，请刷新</div>'});
function render(){clearStep=0;if(view==='home')home();else if(view==='browse')browse();else if(view==='stats')stats();else if(view==='settings')settings();else if(view==='study')study()}
function topHome(){return `<div class="top"><div class="bookWrap"><button class="pill" onclick="showBook=!showBook;render()">N3 <span>⌄</span></button>${showBook?`<div class="bookMenu"><button class="bookRow" onclick="showBook=false;render()"><b>N3</b><span>${CONFIG.variant==='moji'?'✓ 已背完':'共'} ${doneCount()} / ${W.length}${CONFIG.variant==='white'?' · 当前':''}</span></button></div>`:''}</div><div class="links"><button onclick="view='stats';render()">统计</button><button onclick="view='browse';render()">浏览</button></div></div>`}
function home(){const d=doneCount(),pool=W.filter(w=>(!selected||w.subgroup===selected)&&!state.done[w.id]),reviewCount=Math.min(dueWords().length,state.settings.reviewCap);
 const progress=CONFIG.variant==='moji'
 ?`<div class="homeProgress mojiProgress"><div class="progressLine"><span>已背完</span><b>${d}</b><i>/ ${W.length}</i></div><div class="bar mainBar"><i style="width:${d/W.length*100}%"></i></div></div>`
 :`<div class="homeProgress whiteProgress"><div class="doneLabel">已背完</div><div class="doneNum"><b>${d}</b><span> / ${W.length}</span></div><div class="bar mainBar"><i style="width:${d/W.length*100}%"></i></div></div>`;
 $('#app').innerHTML=`<section class="screen homeScreen">${topHome()}<div class="homeMiddle">${progress}
 <div class="grid">${subgroups().map(g=>{const l=W.filter(w=>w.subgroup===g),c=doneCount(l);return `<button class="scope ${selected===g?'sel':''}" onclick="selected=selected==='${g}'?null:'${g}';render()"><b>${g}</b><span>${c} / ${l.length}</span><div class="bar"><i style="width:${c/l.length*100}%"></i></div></button>`}).join('')}</div>
 ${state.session?`<button class="continue" onclick="resume()">继续上次：${esc(state.session.label)}（${state.session.words.length}）</button>`:''}
 <div class="row"><button class="entry" ${reviewCount?'':'disabled'} onclick="startReview()"><b>复习</b><strong>${reviewCount}</strong></button><button class="entry" onclick="startNew()"><b>新学</b><strong>${pool.length}</strong></button></div></div>
 ${CONFIG.variant==='moji'&&showSettings?settingsPanel():''}<button class="settingsLink" onclick="if(CONFIG.variant==='moji'){showSettings=!showSettings;render()}else{view='settings';render()}">设置</button></section>`}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function valueFor(w,type){return type==='meaning'?w.meaning:type==='kana'?w.reading:w.word}
function makeOptions(w,type){const val=valueFor(w,type);let pool=W.filter(x=>x.id!==w.id&&valueFor(x,type)!==val);
 const same=shuffle(pool.filter(x=>x.subgroup===w.subgroup)),rest=shuffle(pool.filter(x=>x.subgroup!==w.subgroup));
 return shuffle([val,...[...same,...rest].slice(0,3).map(x=>valueFor(x,type))])}
function interleaveTasks(tasks,previous=null){let pool=shuffle(tasks),out=[],prev=previous;
 while(pool.length){let candidates=pool.filter(t=>!prev||t.id!==prev.id);
  const differentType=candidates.filter(t=>!prev||t.type!==prev.type);
  if(differentType.length)candidates=differentType;
  if(!candidates.length)candidates=pool;
  const remaining={},wordRemaining={};pool.forEach(t=>{remaining[t.type]=(remaining[t.type]||0)+1;wordRemaining[t.id]=(wordRemaining[t.id]||0)+1});
  candidates.sort((a,b)=>(remaining[b.type]+wordRemaining[b.id]*2+Math.random()*1.5)-(remaining[a.type]+wordRemaining[a.id]*2+Math.random()*1.5));
  const next=candidates[0];out.push(next);pool.splice(pool.indexOf(next),1);prev=next}
 return out}
function makeTasks(words,kind){let t=[];words.forEach(w=>{const types=kind==='review'?['meaning','kana','word']:['meaning','kana','word','spell'];
 types.forEach(type=>{if(type==='kana'&&!/[\u3400-\u9fff]/.test(w.word))return;t.push({id:w.id,type,options:type==='spell'?null:makeOptions(w,type)})})});
 return interleaveTasks(t)}
function repairQueue(){const s=state.session;if(!s||s.queue.length<2)return;
 if(s.answer)s.queue=[s.queue[0],...interleaveTasks(s.queue.slice(1),s.queue[0])];
 else s.queue=interleaveTasks(s.queue)}
function startNew(){if(state.session)return state.session.kind==='new'?resume():undefined;if(backlogPaused())return alert('复习积压，先复习');
 const scope=selected,redo=introducedIncomplete(scope),allow=Math.max(0,state.settings.newCap-newToday());
 const fresh=newPool(scope).slice(0,Math.max(0,allow-redo.length)),words=[...redo,...fresh].slice(0,Math.max(allow,redo.length));
 if(!words.length)return alert('没有新词');
 state.session={kind:'new',label:scope||'N3',scope,words:words.map(w=>w.id),preview:fresh.map(w=>w.id),queue:makeTasks(words,'new'),doneTypes:{},elapsed:0,answer:null};save();resume()}
function startReview(){if(state.session)return state.session.kind==='review'?resume():undefined;const words=dueWords().slice(0,state.settings.reviewCap);if(!words.length)return;
 state.session={kind:'review',label:'复习',scope:null,words:words.map(w=>w.id),preview:[],queue:makeTasks(words,'review'),doneTypes:{},elapsed:0,answer:null};save();resume()}
function resume(){started=Date.now();view='study';repairQueue();preload();render()}
function elapsed(){return(state.session?.elapsed||0)+Math.floor((Date.now()-started)/1000)}
function persist(){if(state.session){state.session.elapsed=elapsed();started=Date.now();save()}}
function exitStudy(){stopAudio();persist();view='home';render()}
setInterval(()=>{const el=$('#timer');if(el&&view==='study')el.textContent=fmt(elapsed())},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&view==='study')persist();else if(view==='study')started=Date.now()});
function ensureAudio(){if(!audioEl){audioEl=new Audio();audioEl.preload='auto';audioEl.playsInline=true;audioEl.volume=1}return audioEl}
function unlockAudio(){const a=ensureAudio();if(audioUnlocked)return;if(!a.src)a.src='data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';const p=a.play();if(p)p.then(()=>{audioUnlocked=true;if(a.src.startsWith('data:'))a.pause()}).catch(()=>{})}
function armAudioRetry(){if(audioRetryArmed)return;audioRetryArmed=true;const retry=()=>{unlockAudio();if(pendingAudio){const p=pendingAudio;pendingAudio=null;play(p.id,p.key,true)}};document.addEventListener('pointerdown',retry,{capture:true});document.addEventListener('keydown',retry,{capture:true})}
armAudioRetry();
async function loadBlob(id){if(audioBlobs.has(id))return audioBlobs.get(id);if(audioLoading.has(id))return audioLoading.get(id);const w=wordById(id);if(!w?.audio)return null;const job=(async()=>{try{const r=await fetch(CONFIG.audioPrefix+w.audio+'?v=20261219n',{cache:'force-cache'});if(!r.ok)throw new Error(r.status);const url=URL.createObjectURL(await r.blob());audioBlobs.set(id,url);return url}catch{return null}finally{audioLoading.delete(id)}})();audioLoading.set(id,job);return job}
function preload(){const s=state.session;if(!s)return;const priority=[s.preview?.[0],s.queue?.[0]?.id,...(s.preview||[]),...s.words].filter((id,i,a)=>id&&a.indexOf(id)===i);let i=0;const worker=async()=>{while(i<priority.length){await loadBlob(priority[i++])}};for(let k=0;k<Math.min(4,priority.length);k++)worker()}
function stopAudio(){audioSeq++;pendingAudio=null;if(audioEl){audioEl.pause();try{audioEl.currentTime=0}catch{}}}
function play(id,key=null,retry=false){const w=wordById(id);if(!w?.audio)return;if(key&&playedAudioKeys.has(key))return;if(key&&pendingAudio?.key===key&&!retry)return;const seq=++audioSeq,a=ensureAudio();if(key)playedAudioKeys.add(key);a.muted=false;a.volume=1;a.playbackRate=1;a.src=audioBlobs.get(id)||CONFIG.audioPrefix+w.audio+'?v=20261219n';try{a.currentTime=0}catch{}const p=a.play();if(p)p.then(()=>{audioUnlocked=true;if(seq===audioSeq&&pendingAudio?.key===key)pendingAudio=null}).catch(()=>{if(seq!==audioSeq)return;if(key)playedAudioKeys.delete(key);pendingAudio={id,key};armAudioRetry()});if(!audioBlobs.has(id))loadBlob(id)}
function presentationKey(phase,id){return `${phase}:${state.session?.presentation||0}:${id}`}
function speaker(w){return w.audio?`<button class="speaker" aria-label="发音" onclick="play(${w.id})"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9c1.2 1.6 1.2 4.4 0 6M18.5 6.5c2.4 3.2 2.4 7.8 0 11"/></svg></button>`:''}
function posLabel(w){return w.pos.replace(/它动([123])/g,'它动词·$1类').replace(/自动([123])/g,'自动词·$1类').replace(/自它动([123])/g,'自它动词·$1类').replace(/动([123])/g,'$1类动词').replace(/^名(?=·|$)/,'名词').replace(/·名(?=·|$)/g,'·名词').replace(/形（特别注意：ナ形）/,'形容词（ナ形）').replace(/^形(?=·|$)/,'形容词').replace(/·形(?=·|$)/g,'·形容词').replace(/^副(?=·|$)/,'副词').replace(/·副(?=·|$)/g,'·副词')}
function synonymItems(w){let items=[];(w.synonyms||[]).forEach(s=>{if(!s.includes('：')&&s.includes('、')&&s.length<40)items.push(...s.split('、'));else items.push(s)});return items}
function detailModules(w,showMeaning=true){const ex=w.examples||[],col=w.collocations||[],syn=synonymItems(w);
 return `<div class="modules">
 ${showMeaning?`<p class="meaningRow"><span class="posChip">${esc(posLabel(w))}</span><span>${esc(w.meaning)}</span></p>`:''}
 ${ex.length?`<div class="module"><div class="moduleTitle">例句</div>${ex.map((e,i)=>`<div class="example"><span>${i+1}</span><div>${esc(e)}${i===0&&w.example_translation?`<div class="translation">${esc(w.example_translation)}</div>`:''}</div></div>`).join('')}</div>`:''}
 ${col.length?`<div class="module inlineModule"><span class="moduleLabel">搭配</span><span class="collocation">${col.map(esc).join('　')}</span></div>`:''}
 ${syn.length?`<div class="module inlineModule"><span class="moduleLabel">近义</span><span class="synonym">${syn.map((s,i)=>`${i+1}、${esc(s)}`).join('　')}</span></div>`:''}
 </div>`}
function detailHTML(w,tag=''){return `<div class="whiteDetail detailExact">${tag?`<div class="answerTag">${tag}</div>`:''}<div class="detailWord"><span class="detailWordInner">${esc(w.word)}<span class="pitch">${esc(w.pitch)}</span></span></div><div class="reading">${esc(w.reading)}</div><div class="speakerCircle">${speaker(w)}</div>${dotsHTML(w)}<div class="detailMeaningRow"><span class="detailPosChip">${esc(w.pos)}</span><span class="detailMeaning">${esc(w.meaning)}</span></div><div class="detailDivider"></div>${detailModules(w,false)}</div>`}
function studyTop(label='',tag=''){const s=state.session,done=s?s.words.filter(id=>{const need=s.kind==='review'?3:(/[\u3400-\u9fff]/.test(wordById(id).word)?4:3);return(s.doneTypes[id]||0)>=need}).length:0;
 return `<div class="studyTop exactTop"><div class="studyType">${esc(label)}</div><div class="batchProgress">${done} / ${s?s.words.length:0}</div><div class="studyRight"><span class="timer" id="timer">${fmt(elapsed())}</span>${tag||'<button class="exitBtn" onclick="exitStudy()">退出</button>'}</div></div>`}
function dotsHTML(w){const s=state.session,total=!s?4:s.kind==='review'?3:(/[\u3400-\u9fff]/.test(w.word)?4:3),done=Math.min(total,s?(s.doneTypes[w.id]||0):0);
 return `<div class="dots">${Array.from({length:total},(_,i)=>`<span class="${i<done?'on':''}"></span>`).join('')}</div>`}
function study(){const s=state.session;if(!s){view='home';return render()}
 if(s.preview.length){const w=wordById(s.preview[0]);$('#app').innerHTML=`<section class="screen studyScreen">${studyTop('预习')}<div class="detailWrap">${detailHTML(w)}</div><button class="next" onclick="nextPreview()">下一个 →</button></section>`;play(w.id,presentationKey('preview',w.id));return}
 if(!s.queue.length)return finish();
 const task=s.queue[0],w=wordById(task.id),names={meaning:'看单词选释义',kana:'看单词选假名',word:'看释义选单词',spell:'看释义拼单词'};
 if(s.answer?.revealed){const tag=s.answer.ok?'<span class="answerPill okPill">回答正确</span>':(s.answer.forgot?'<span class="answerPill badPill">忘记了</span>':'<span class="answerPill badPill">回答错误</span>');$('#app').innerHTML=`<section class="screen studyScreen">${studyTop(names[task.type],tag)}<div class="detailWrap revealed">${detailHTML(w)}</div><button class="next ${s.answer.ok?'':'badNext'}" onclick="nextTask()">下一个 →</button></section>`;return}
 answeredAt=Date.now();
 const isWordPrompt=task.type==='meaning'||task.type==='kana',prompt=isWordPrompt?w.word:w.meaning;
 let promptHTML='';
 if(CONFIG.variant==='moji'){
  promptHTML=isWordPrompt?`<div class="mojiPrompt centerPrompt"><div class="posLine"><span>${esc(posLabel(w))}</span></div><div class="promptWord">${esc(prompt)}</div>${dotsHTML(w)}</div>`
  :`<div class="mojiPrompt leftPrompt"><div class="promptMeaning">${esc(prompt)}</div>${dotsHTML(w)}</div>`;
 }else{
  promptHTML=`<div class="whitePrompt ${task.type==='spell'?'spellPrompt':''}"><div class="promptSlot ${isWordPrompt?'':'meaningSlot'}"><span class="detailWordInner">${esc(prompt)}${isWordPrompt?`<span class="pitch">${esc(w.pitch)}</span>`:''}</span></div>${task.type==='spell'?`<div class="spellPos">${esc(w.pos)}</div>`:''}${dotsHTML(w)}</div>`;
 }
 let body='';
 if(task.type==='spell'){
  body=CONFIG.variant==='moji'
  ?`<div class="spellWrap mojiSpell"><div class="spellBar"><input id="spell" type="text" autocomplete="off" autocapitalize="off" placeholder="${'○'.repeat(Math.max(2,w.reading.length))}"><button class="clearInput" onclick="clearSpell()" aria-label="清空">×</button></div><button class="forget" onclick="forget()">忘记</button><button class="confirmSpell" onclick="checkSpell()">确定</button></div>`
  :`<div class="spellWrap whiteSpell"><div class="spellSlots" onclick="document.querySelector('#spell').focus()">${Array.from({length:Math.max(2,[...w.reading].length)},(_,i)=>`<span class="spellSlot ${i===0?'active':''}"><i>○</i></span>`).join('')}<input id="spell" type="text" autocomplete="off" autocapitalize="off" aria-label="拼写"><button class="clearInput spellClear" onclick="event.stopPropagation();clearSpell()" aria-label="清空">×</button></div><button class="forget spellForget" onclick="forget()">忘记</button></div>`;
 }else{
  const ans=s.answer;
  body=`<div class="opts">${task.options.map(o=>{let cls='opt';if(ans){if(o===valueFor(w,task.type))cls+=' correct';else if(o===ans.selected)cls+=' wrong';else cls+=' dim'}
   return `<button class="${cls}" data-v="${esc(o)}" onclick="choose(this)">${esc(o)}</button>`}).join('')}</div>
   ${ans?`<button class="viewDetail ${ans.ok?'':'badView'}" onclick="revealDetail()">${CONFIG.variant==='moji'?'→':'查看释义'}</button>`:`<button class="forget" onclick="forget()">忘记</button>`}`;
 }
 $('#app').innerHTML=`<section class="screen studyScreen">${studyTop(names[task.type])}${promptHTML}${body}</section>`;
 if(task.type==='meaning'&&!s.answer)play(w.id,presentationKey('front',w.id));
 if(task.type==='spell'){const inp=$('#spell');inp.focus({preventScroll:true});inp.oninput=syncSpellSlots;let enterPending=false;
  inp.addEventListener('compositionend',()=>{syncSpellSlots();if(enterPending){enterPending=false;setTimeout(checkSpell,0)}});
  inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(e.isComposing||e.keyCode===229){enterPending=true}else checkSpell()}}}}
function nextPreview(){pendingAudio=null;state.session.preview.shift();state.session.presentation=(state.session.presentation||0)+1;persist();render()}
function choose(btn){pendingAudio=null;const s=state.session;if(s.answer)return;const task=s.queue[0],w=wordById(task.id),selected=btn.dataset.v,ok=selected===valueFor(w,task.type);
 s.answer={selected,ok,revealed:false};grade(w,ok,false);persist();render();play(w.id,presentationKey('answer',w.id))}
function revealDetail(){state.session.answer.revealed=true;persist();render()}
function syncSpellSlots(){const inp=$('#spell');if(!inp)return;const chars=[...inp.value];document.querySelectorAll('.spellSlot').forEach((el,i)=>{el.querySelector('i').textContent=chars[i]||'○';el.classList.toggle('filled',!!chars[i]);el.classList.toggle('active',i===Math.min(chars.length,document.querySelectorAll('.spellSlot').length-1))})}
function clearSpell(){const inp=$('#spell');inp.value='';syncSpellSlots();inp.focus()}
function toHira(s){return s.replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))}
function checkSpell(){pendingAudio=null;const s=state.session,task=s.queue[0],w=wordById(task.id),inp=$('#spell'),v=inp.value.trim();if(!v)return;
 const ok=v===w.word||toHira(v)===toHira(w.reading);
 if(!ok){grade(w,false,false);inp.classList.add('spellWrong');setTimeout(()=>{inp.value='';syncSpellSlots();inp.classList.remove('spellWrong');inp.focus()},350);persist();return}
 s.answer={selected:v,ok:true,revealed:true};grade(w,true,false);persist();render();play(w.id,presentationKey('answer',w.id))}
function forget(){pendingAudio=null;const s=state.session,task=s.queue[0],w=wordById(task.id);s.answer={selected:null,ok:false,forgot:true,revealed:true};grade(w,false,true);persist();render();play(w.id,presentationKey('answer',w.id))}
function nextTask(){pendingAudio=null;const s=state.session,task=s.queue.shift(),ok=s.answer?.ok;
 if(ok)s.doneTypes[task.id]=(s.doneTypes[task.id]||0)+1;
 else s.queue.splice(Math.min(s.queue.length,3+Math.floor(Math.random()*3)),0,task);
 s.queue=interleaveTasks(s.queue,task);s.presentation=(s.presentation||0)+1;s.answer=null;persist();render()}
const FSRS_W=[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542];
function grade(w,ok,forgot){const now=Date.now(),seconds=Math.max(0,(now-answeredAt)/1000);
 const c=state.cards[w.id]||{stability:0,difficulty:5,reps:0,lapses:0,learnedDay:today(),state:'new'};
 c.reps++;let gradeName;
 if(ok){gradeName=seconds<3?'easy':seconds>12?'hard':'good';c.stability=c.stability?c.stability*(1+FSRS_W[8]/10):FSRS_W[gradeName==='easy'?3:2];c.difficulty=Math.max(1,c.difficulty-(gradeName==='easy'?.4:.2))}
 else{gradeName='again';c.lapses++;c.stability=Math.max(.1,(c.stability||FSRS_W[0])*.4);c.difficulty=Math.min(10,c.difficulty+.5)}
 const interval=Math.max(1,Math.round(c.stability*Math.log(state.settings.retention)/Math.log(.9)));
 c.due=new Date(now+interval*864e5).toLocaleDateString('sv-SE');if(c.due<=today())c.due=new Date(now+864e5).toLocaleDateString('sv-SE');
 c.lastReview=now;c.interval=interval;state.cards[w.id]=c;
 state.log.push({id:w.id,ok,forgot:!!forgot,grade:gradeName,seconds:Math.round(seconds*10)/10,at:now});save()}
function finish(){const s=state.session,sec=elapsed();s.words.forEach(id=>state.done[id]=true);
 state.timings.push({id:Date.now()+'-'+Math.random(),date:today(),kind:s.kind,count:s.words.length,seconds:sec,at:Date.now()});
 state.session=null;save();
 $('#app').innerHTML=`<section class="screen finishScreen"><div class="finishBox"><div class="finishTitle">背完了</div><p>本组用时 ${fmt(sec)} · 每词 ${Math.round(sec/s.words.length)} 秒</p><button class="continue" onclick="view='home';render()">回首页</button></div></section>`}
function browse(){const list=W.filter(w=>!selected||w.subgroup===selected);
 $('#app').innerHTML=`<section class="screen listScreen"><div class="pageTop"><button onclick="view='home';render()">‹ 返回</button><h2>${selected||'N3'}（${list.length}）</h2><span></span></div>
 <div class="wordList">${list.map(w=>`<button onclick="showWord(${w.id})"><span class="listWord">${esc(w.word)}<small>${esc(w.pitch)}</small></span><span class="listMeta">${esc(w.reading)}　${esc(w.meaning)}</span></button>`).join('')}</div></section>`}
function showWord(id){$('#app').innerHTML=`<section class="screen studyScreen"><div class="pageTop"><button onclick="view='browse';render()">‹ 返回</button><span></span><span></span></div><div class="detailWrap browseDetail">${detailHTML(wordById(id))}</div></section>`;play(id)}
function stats(){const now=Date.now(),from=now-statsRange*864e5,logs=state.log.filter(x=>x.at>=from),timings=state.timings.filter(x=>x.at>=from);
 const ok=logs.filter(x=>x.ok).length,retention=logs.length?Math.round(ok/logs.length*100):0;
 const byDate={};state.timings.forEach(t=>{(byDate[t.date]??=[]).push(t)});
 const forecast=Array.from({length:7},(_,i)=>{const d=new Date(now+i*864e5).toLocaleDateString('sv-SE');return{label:i===0?'今天':d.slice(5),count:W.filter(w=>state.cards[w.id]?.due===d).length}});
 const maxF=Math.max(1,...forecast.map(x=>x.count));
 const grades=['again','hard','good','easy'].map(g=>({g,count:logs.filter(x=>x.grade===g).length}));
 const intervals=[1,3,7,14,30,90].map((n,i,a)=>({label:i===0?'1天':n+'天',count:Object.values(state.cards).filter(c=>(c.interval||0)<=n&&(i===0||(c.interval||0)>a[i-1])).length}));
 $('#app').innerHTML=`<section class="screen listScreen"><div class="pageTop"><button onclick="view='home';render()">‹ 返回</button><h2>统计</h2><span></span></div>
 <div class="rangeTabs">${[[30,'1个月'],[90,'3个月'],[365,'1年']].map(([n,l])=>`<button class="${statsRange===n?'on':''}" onclick="statsRange=${n};render()">${l}</button>`).join('')}</div>
 <div class="statGrid">
 <div class="statCard"><span>今天</span><b>${dueWords().length}</b><small>待复习</small></div>
 <div class="statCard"><span>已背完</span><b>${doneCount()}</b><small>/ ${W.length}</small></div>
 <div class="statCard"><span>保留率</span><b>${retention}%</b><small>${ok} / ${logs.length}</small></div>
 <div class="statCard"><span>学习量</span><b>${timings.reduce((a,t)=>a+t.count,0)}</b><small>词</small></div></div>
 <h3>预测</h3><div class="bars">${forecast.map(x=>`<div><span>${x.label}</span><i style="width:${x.count/maxF*100}%"></i><b>${x.count}</b></div>`).join('')}</div>
 <h3>复习间隔</h3><div class="miniGrid">${intervals.map(x=>`<div><span>${x.label}</span><b>${x.count}</b></div>`).join('')}</div>
 <h3>回答分布</h3><div class="miniGrid">${grades.map(x=>`<div><span>${{again:'忘记',hard:'困难',good:'良好',easy:'简单'}[x.g]}</span><b>${x.count}</b></div>`).join('')}</div>
 <h3>每组计时</h3>${Object.keys(byDate).sort().reverse().map(d=>{const rows=byDate[d];return `<div class="timingDay"><b>${d}</b><span>共 ${fmt(rows.reduce((a,t)=>a+t.seconds,0))}</span></div>${rows.map((t,i)=>`<div class="timingRow"><span>第${i+1}组</span><span>${t.kind==='new'?'新学':'复习'}</span><span>${t.count}词</span><b>${fmt(t.seconds)}</b><span>每词 ${Math.round(t.seconds/t.count)}秒</span></div>`).join('')}`}).join('')||'<p class="muted">暂无</p>'}
 </section>`}
function settingsPanel(){return `<div class="inlineSettings">
 <div class="setRow"><span>每日新词</span><input type="number" min="1" value="${state.settings.newCap}" onchange="state.settings.newCap=Math.max(1,+this.value||30);save();render()"></div>
 <div class="setRow"><span>每日复习上限</span><input type="number" min="1" value="${state.settings.reviewCap}" onchange="state.settings.reviewCap=Math.max(1,+this.value||120);save();render()"></div>
 <div class="setRow"><span>目标记忆率</span><input type="number" step="0.01" min="0.7" max="0.97" value="${state.settings.retention}" onchange="state.settings.retention=Math.min(.97,Math.max(.7,+this.value||.9));save();render()"></div>
 <div class="setRow"><span>备份</span><span class="buttonPair"><button onclick="exportBackup()">导出备份</button><button onclick="document.querySelector('#file').click()">导入备份</button></span></div>
 <p class="muted small">上次备份：${state.lastBackup||'还没备份过'}</p>
 <h3>自动备份</h3><p class="muted small">可选。填入自己的 GitHub Gist token 后，进度变化会自动同步到私有 Gist。Token 只存在这台设备浏览器里。</p>
 <div class="setRow"><span>Gist token</span><input class="tokenInput" type="password" value="${esc(localStorage.getItem(CONFIG.gistTokenKey)||'')}" onchange="localStorage.setItem('${CONFIG.gistTokenKey}',this.value.trim());scheduleSync(true)"></div>
 <p class="muted small" id="syncState">${state.lastSync?'上次同步：'+state.lastSync:''}</p>
 <div class="dangerZone"><button class="clearData" onclick="openClear()">清空数据</button></div><div id="modal"></div></div>`}
function settings(){$('#app').innerHTML=`<section class="screen listScreen"><div class="pageTop"><button onclick="view='home';render()">‹ 返回</button><h2>设置</h2><span></span></div>
 <div class="setRow"><span>每日新词</span><input type="number" min="1" value="${state.settings.newCap}" onchange="state.settings.newCap=Math.max(1,+this.value||30);save();render()"></div>
 <div class="setRow"><span>每日复习上限</span><input type="number" min="1" value="${state.settings.reviewCap}" onchange="state.settings.reviewCap=Math.max(1,+this.value||120);save();render()"></div>
 <div class="setRow"><span>目标记忆率</span><input type="number" step="0.01" min="0.7" max="0.97" value="${state.settings.retention}" onchange="state.settings.retention=Math.min(.97,Math.max(.7,+this.value||.9));save();render()"></div>
 <div class="setRow"><span>备份</span><span class="buttonPair"><button onclick="exportBackup()">导出备份</button><button onclick="document.querySelector('#file').click()">导入备份</button></span></div>
 <p class="muted small">上次备份：${state.lastBackup||'还没备份过'}</p>
 <h3>自动备份</h3><p class="muted small">可选。填入自己的 GitHub Gist token 后，进度变化会自动同步到私有 Gist。Token 只存在这台设备浏览器里。</p>
 <div class="setRow"><span>Gist token</span><input class="tokenInput" type="password" value="${esc(localStorage.getItem(CONFIG.gistTokenKey)||'')}" onchange="localStorage.setItem('${CONFIG.gistTokenKey}',this.value.trim());scheduleSync(true)"></div>
 <p class="muted small" id="syncState">${state.lastSync?'上次同步：'+state.lastSync:''}</p>
 <div class="dangerZone"><button class="clearData" onclick="openClear()">清除数据</button></div>
 <div id="modal"></div></section>`}
function openClear(){clearStep=1;drawClear()}
function closeClear(){clearStep=0;const m=$('#modal');if(m)m.innerHTML=''}
function drawClear(){const m=$('#modal');if(!m)return;
 if(clearStep===1){m.innerHTML=`<div class="modalMask" onclick="if(event.target===this)closeClear()"><div class="modal" role="dialog" aria-modal="true"><h3>${CONFIG.variant==='moji'?'清空全部数据？':'清除数据？'}</h3><p>进度、复习记录、计时和设置都会删掉，不能恢复。</p><p class="muted">建议先导出备份。</p><div class="modalActions"><button onclick="closeClear()">取消</button><button class="primaryBtn" onclick="exportBackup()">导出备份</button><button class="dangerBtn" onclick="clearStep=2;drawClear()">${CONFIG.variant==='moji'?'确认清空':'继续清除'}</button></div></div></div>`}
 else if(clearStep===2){m.innerHTML=`<div class="modalMask" onclick="if(event.target===this)closeClear()"><div class="modal" role="dialog" aria-modal="true"><h3>真的清除？</h3><p>这一步点了就删完了。</p><label class="confirmCheck"><input id="clearCheck" type="checkbox" onchange="document.querySelector('#finalClear').disabled=!this.checked"> 我知道不能恢复</label><div class="modalActions"><button onclick="closeClear()">取消</button><button id="finalClear" class="dangerBtn" disabled onclick="doClear()">清除全部数据</button></div></div></div>`}}
function doClear(){const token=localStorage.getItem(CONFIG.gistTokenKey);localStorage.removeItem(CONFIG.storage);localStorage.removeItem(CONFIG.gistIdKey);
 if(token)localStorage.setItem(CONFIG.gistTokenKey,token);
 state=defaults();selected=null;view='home';clearStep=0;showSettings=false;save();render();alert('数据已清除')}
function exportBackup(){state.lastBackup=new Date().toLocaleString();save();const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=CONFIG.backupName;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 if(view==='settings'&&clearStep===0)render()}
document.addEventListener('DOMContentLoaded',()=>{const f=$('#file');if(!f)return;
 f.onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(!data.cards||!data.settings)throw 0;
  const count=Object.keys(data.done||{}).length;
  if(confirm(`导入备份并覆盖当前进度？备份里已背完 ${count} 词。`)){state={...defaults(),...data,settings:{...defaults().settings,...data.settings}};save();view='home';render()}
 }catch{alert('不是这个软件的备份文件')}finally{e.target.value=''}}});
let syncTimer=null;function scheduleSync(now=false){clearTimeout(syncTimer);syncTimer=setTimeout(syncGist,now?100:3000)}
async function syncGist(){const token=localStorage.getItem(CONFIG.gistTokenKey);if(!token)return;
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'};
 const body=JSON.stringify({description:CONFIG.gistDescription,public:false,files:{[CONFIG.backupName]:{content:JSON.stringify(state)}}});
 try{let id=localStorage.getItem(CONFIG.gistIdKey),r;
  if(id)r=await fetch('https://api.github.com/gists/'+id,{method:'PATCH',headers,body});
  if(!id||!r.ok){r=await fetch('https://api.github.com/gists',{method:'POST',headers,body});const j=await r.json();if(j.id)localStorage.setItem(CONFIG.gistIdKey,j.id)}
  if(r.ok){state.lastSync=new Date().toLocaleString();localStorage.setItem(CONFIG.storage,JSON.stringify(state));const el=$('#syncState');if(el)el.textContent='上次同步：'+state.lastSync}
 }catch{}}
