const CONFIG={variant:'white',storage:'dan-ci-2-v1',dataUrl:'../data.json',audioPrefix:'../',backupName:'dan-ci-2-backup.json',gistTokenKey:'gist-token-2',gistIdKey:'gist-id-2',gistDescription:'dan-ci-2 backup'};
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let DATA=null,W=[],state=loadState(),selected=localStorage.getItem(CONFIG.storage+'-scope')||null,view='home',started=0,answeredAt=0,statsRange=30,showBook=false,clearStep=0,showSettings=false,studySettings=false,audioBlobs=new Map(),audioLoading=new Map(),audioSeq=0,pendingAudio=null,playedAudioKeys=new Set(),audioRetryArmed=false,audioUnlocked=false;
function defaults(){return{cards:{},done:{},settings:{newCap:30,reviewCap:300,retention:.9,previewMode:'card'},timings:[],session:null,log:[],lastBackup:'',lastSync:''}}
function normCaps(st){st.newCap=Math.max(1,+st.newCap||30);st.reviewCap=Math.max(st.newCap*10,+st.reviewCap||300);return st}
function syncCapInputs(){document.querySelectorAll('[data-cap=new]').forEach(e=>e.value=state.settings.newCap);document.querySelectorAll('[data-cap=review]').forEach(e=>e.value=state.settings.reviewCap)}
function setNewCap(v){const old=state.settings.newCap;state.settings.newCap=Math.max(1,+v||30);if(state.settings.reviewCap<=old*10)state.settings.reviewCap=state.settings.newCap*10;else state.settings.reviewCap=Math.max(state.settings.reviewCap,state.settings.newCap*10);save();syncCapInputs()}
function setNewCapLive(el){const v=el.value.replace(/[^0-9]/g,'');document.querySelectorAll('[data-cap=review]').forEach(e=>e.value=v?String(+v*10):'');if(v&&+v>=1){state.settings.newCap=+v;state.settings.reviewCap=+v*10;save()}}
function setReviewCap(v){state.settings.reviewCap=Math.max(state.settings.newCap*10,+v||state.settings.newCap*10);save();syncCapInputs()}
function loadState(){try{const s=JSON.parse(localStorage.getItem(CONFIG.storage)||'{}'),d=defaults();return{...d,...s,settings:normCaps({...d.settings,...(s.settings||{})})}}catch{return defaults()}}
function save(){localStorage.setItem(CONFIG.storage,JSON.stringify(state));scheduleSync()}
const dayStr=t=>new Date(t-4*36e5).toLocaleDateString('sv-SE');const today=()=>dayStr(Date.now());
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const subgroups=()=>Object.keys(DATA.subgroups);
const wordById=id=>W.find(w=>w.id===id);
const doneCount=(list=W)=>list.filter(w=>state.done[w.id]).length;
const fmt=sec=>String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
function dueWords(){const t=today();return W.filter(w=>state.done[w.id]&&state.cards[w.id]&&state.cards[w.id].due<=t&&state.cards[w.id].learnedDay!==t).sort((a,b)=>state.cards[a.id].due<state.cards[b.id].due?-1:state.cards[a.id].due>state.cards[b.id].due?1:(state.cards[b.id].difficulty||0)-(state.cards[a.id].difficulty||0))}
function introducedIncomplete(scope){return W.filter(w=>(!scope||w.subgroup===scope)&&!state.done[w.id]&&state.cards[w.id])}
function newToday(){const t=today();return W.filter(w=>state.cards[w.id]?.learnedDay===t).length}
function newPool(scope=selected){return W.filter(w=>(!scope||w.subgroup===scope)&&!state.done[w.id]&&!state.cards[w.id])}
function reviewedToday(){const t=today();return Object.values(state.cards).filter(c=>c.lastReview&&dayStr(c.lastReview)===t&&c.learnedDay!==t).length}
function reviewRemaining(){return Math.max(0,state.settings.reviewCap-reviewedToday())}
function backlogPaused(){return dueWords().length>state.settings.reviewCap}
fetch(CONFIG.dataUrl).then(r=>{if(!r.ok)throw new Error(r.status);return r.json()}).then(d=>{DATA=d;W=d.words;render()}).catch(()=>{$('#app').innerHTML='<div class="empty">加载失败</div>'});
function render(){clearStep=0;if(view==='home')home();else if(view==='browse')browse();else if(view==='stats')stats();else if(view==='settings')settings();else if(view==='study')study();if(studySettings)mountStudySettings()}
function topHome(){return `<div class="top"><div class="bookWrap"><button class="pill" aria-label="词单 N3，点击切换词单" aria-expanded="${showBook}" onclick="showBook=!showBook;render()">N3 <span>⌄</span></button>${showBook?`<div class="bookMenu"><button class="bookRow" onclick="showBook=false;render()"><b>N3</b><span>${CONFIG.variant==='moji'?'✓ 已背完':'共'} ${doneCount()} / ${W.length}${CONFIG.variant==='white'?' · 当前':''}</span></button></div>`:''}</div><div class="links"><button onclick="view='stats';render()">统计</button><button onclick="view='browse';render()">浏览</button></div></div>`}
function setScope(g){selected=selected===g?null:g;if(selected)localStorage.setItem(CONFIG.storage+'-scope',selected);else localStorage.removeItem(CONFIG.storage+'-scope');render()}
function home(){const d=doneCount(),pool=W.filter(w=>(!selected||w.subgroup===selected)&&!state.done[w.id]),reviewCount=Math.min(dueWords().length,reviewRemaining());
 const progress=CONFIG.variant==='moji'
 ?`<div class="homeProgress mojiProgress"><div class="progressLine"><span>已背完</span><b>${d}</b><i>/ ${W.length}</i></div><div class="bar mainBar"><i style="width:${d/W.length*100}%"></i></div></div>`
 :`<div class="homeProgress whiteProgress"><div class="doneLabel">已背完</div><div class="doneNum"><b>${d}</b><span> / ${W.length}</span></div><div class="bar mainBar"><i style="width:${d/W.length*100}%"></i></div></div>`;
 $('#app').innerHTML=`<section class="screen homeScreen">${topHome()}<div class="homeMiddle">${progress}
 <div class="grid">${subgroups().map(g=>{const l=W.filter(w=>w.subgroup===g),c=doneCount(l);return `<button class="scope ${selected===g?'sel':''}" onclick="setScope('${g}')"><b>${g}</b><span>${c} / ${l.length}</span><div class="bar"><i style="width:${c/l.length*100}%"></i></div></button>`}).join('')}</div>
 ${state.session?`<button class="continue" onclick="resume()">继续上次：${esc(state.session.label)}（${state.session.words.length}）</button>`:''}
 <div class="row"><button class="entry" ${reviewCount?'':'disabled'} onclick="startReview()"><b>复习</b><strong>${reviewCount}</strong></button><button class="entry" onclick="startNew()"><b>新学</b><strong>${pool.length}</strong></button></div></div>
 <button class="settingsLink" onclick="openStudySettings()">设置</button></section>`}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function valueFor(w,type){return type==='meaning'?w.meaning:type==='kana'?w.reading:w.word}
function makeOptions(w,type,block){const val=valueFor(w,type);const inBlock=shuffle((block||[]).filter(x=>x.id!==w.id&&valueFor(x,type)!==val));
 let pool=inBlock;if(pool.length<3){const seen=new Set(pool.map(x=>valueFor(x,type)));pool=[...pool,...shuffle(W.filter(x=>x.id!==w.id&&valueFor(x,type)!==val&&!seen.has(valueFor(x,type))))]}
 return shuffle([val,...pool.slice(0,3).map(x=>valueFor(x,type))])}
function typesFor(w,kind){const types=kind==='review'?['meaning','kana','word']:['meaning','kana','word','spell'];
 return types.filter(type=>type!=='kana'||/[\u3400-\u9fff]/.test(w.word))}
function needFor(w,kind){return typesFor(w,kind).length}
// MOJi queue logic: words are cut into blocks of 10 in list order; each block's
// word order is shuffled once and kept for every round; each word's question
// types are shuffled once; tasks are queued round by round (round 1: every word
// in the block once, then round 2, ...) and blocks follow each other in one
// single queue. There is no block-switch trigger: overlap happens only when a
// wrong task is reinserted 6 positions back across a block boundary.
function makeTasks(words,kind){const queue=[];
 for(let i=0;i<words.length;i+=10){const block=words.slice(i,i+10),order=shuffle(block);
  const perWord=order.map(w=>({w,types:shuffle(typesFor(w,kind))}));
  const rounds=Math.max(...perWord.map(x=>x.types.length));
  for(let r=0;r<rounds;r++){const round=perWord.filter(x=>r<x.types.length).map(x=>({w:x.w,type:x.types[r]}));
   for(let k=1;k<round.length;k++){const prev=k===1&&queue.length?queue[queue.length-1].type:round[k-1].type;
    if(round[k].type===prev){const j=round.findIndex((x,m)=>m>k&&x.type!==prev);if(j>k)[round[k],round[j]]=[round[j],round[k]]}}
   for(const {w,type} of round)queue.push({id:w.id,type,options:type==='spell'?null:makeOptions(w,type,block)})}}
 return queue}
function repairQueue(){/* MOJi queue order is fixed once generated; never reshuffle on resume */}
function startNew(){if(state.session)return state.session.kind==='new'?resume():undefined;if(backlogPaused())return alert('先复习');
 const scope=selected,redo=introducedIncomplete(scope),allow=Math.max(0,state.settings.newCap-newToday());
 const fresh=newPool(scope).slice(0,Math.max(0,allow-redo.length)),words=[...redo,...fresh].slice(0,Math.max(allow,redo.length));
 if(!words.length)return alert('没有新词');
 state.session={kind:'new',label:scope||'N3',scope,words:words.map(w=>w.id),preview:fresh.map(w=>w.id),queue:makeTasks(words,'new'),doneTypes:{},elapsed:0,answer:null};save();resume()}
function startReview(){if(state.session)return state.session.kind==='review'?resume():undefined;const words=dueWords().slice(0,reviewRemaining());if(!words.length)return;
 state.session={kind:'review',label:'复习',scope:null,words:words.map(w=>w.id),preview:[],queue:makeTasks(words,'review'),doneTypes:{},elapsed:0,answer:null};save();resume()}
function resume(){started=Date.now();view='study';repairQueue();preload();render()}
function elapsed(){return studySettings?(state.session?.elapsed||0):(state.session?.elapsed||0)+Math.floor((Date.now()-started)/1000)}
function persist(){if(state.session){state.session.elapsed=elapsed();started=Date.now();save()}}
function exitStudy(){stopAudio();persist();view='home';render()}
setInterval(()=>{const el=$('#timer');if(el&&view==='study')el.textContent=fmt(elapsed())},1000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&view==='study')persist();else if(view==='study')started=Date.now()});
let audioCtx=null,audioGain=null,audioSource=null;
function clearMediaSession(){try{if('mediaSession' in navigator){navigator.mediaSession.metadata=null;navigator.mediaSession.playbackState='none';for(const a of['play','pause','stop','seekbackward','seekforward','seekto','previoustrack','nexttrack'])try{navigator.mediaSession.setActionHandler(a,null)}catch{}}}catch{}}
let audioReleaseTimer=null;function releaseAudio(){/* ambient session stays put: toggling session/closing ctx per word made Dynamic Island flicker */}function scheduleRelease(){}
function ensureAudio(){if(!audioCtx){try{if(navigator.audioSession&&navigator.audioSession.type!=='ambient')navigator.audioSession.type='ambient'}catch{}clearMediaSession();const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;audioCtx=new AC();const comp=audioCtx.createDynamicsCompressor();comp.threshold.value=-9;comp.knee.value=6;comp.ratio.value=16;comp.attack.value=.003;comp.release.value=.12;audioGain=audioCtx.createGain();audioGain.gain.value=3.4;audioGain.connect(comp);comp.connect(audioCtx.destination)}return audioCtx}
function unlockAudio(){const ctx=ensureAudio();if(!ctx)return;if(ctx.state!=='running')ctx.resume().then(()=>{audioUnlocked=true}).catch(()=>{});else audioUnlocked=true;scheduleRelease()}
function armAudioRetry(){if(audioRetryArmed)return;audioRetryArmed=true;const retry=()=>{if(pendingAudio){const p=pendingAudio;pendingAudio=null;play(p.id,p.key,true)}};document.addEventListener('pointerdown',retry,{capture:true});document.addEventListener('keydown',retry,{capture:true})}
armAudioRetry();clearMediaSession();
async function loadBlob(id){if(audioBlobs.has(id))return audioBlobs.get(id);if(audioLoading.has(id))return audioLoading.get(id);const w=wordById(id);if(!w?.audio)return null;const job=(async()=>{try{const ctx=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(1,1,44100);const r=await fetch(CONFIG.audioPrefix+w.audio+'?v=20261219forvo',{cache:'force-cache'});if(!r.ok)throw new Error(r.status);const buf=await ctx.decodeAudioData(await r.arrayBuffer());audioBlobs.set(id,buf);return buf}catch{return null}finally{audioLoading.delete(id)}})();audioLoading.set(id,job);return job}
function preload(){const s=state.session;if(!s)return;const priority=[s.preview?.[0],s.queue?.[0]?.id,...(s.preview||[]),...s.words].filter((id,i,a)=>id&&a.indexOf(id)===i);let i=0;const worker=async()=>{while(i<priority.length){await loadBlob(priority[i++])}};for(let k=0;k<Math.min(4,priority.length);k++)worker()}
function stopAudio(){audioSeq++;pendingAudio=null;if(audioSource){try{audioSource.stop()}catch{}audioSource=null}releaseAudio()}
async function play(id,key=null,retry=false){const w=wordById(id);if(!w?.audio)return;if(key&&playedAudioKeys.has(key))return;if(key&&pendingAudio?.key===key&&!retry)return;const seq=++audioSeq;if(key)playedAudioKeys.add(key);const ctx=ensureAudio();if(!ctx)return;try{if(ctx.state!=='running')await ctx.resume();const buf=audioBlobs.get(id)||await loadBlob(id);if(seq!==audioSeq)return;if(!buf)throw new Error('audio');if(audioSource){try{audioSource.stop()}catch{}}const src=ctx.createBufferSource();src.buffer=buf;src.connect(audioGain);audioSource=src;src.onended=()=>{if(audioSource===src)audioSource=null;scheduleRelease()};src.start();audioUnlocked=true;if(pendingAudio?.key===key)pendingAudio=null}catch{if(seq!==audioSeq)return;if(key)playedAudioKeys.delete(key);pendingAudio={id,key};armAudioRetry()}}
function presentationKey(phase,id){return `${phase}:${state.session?.presentation||0}:${id}`}
function speaker(w){return w.audio?`<button class="speaker" aria-label="发音" onclick="play(${w.id})"><svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9c1.2 1.6 1.2 4.4 0 6M18.5 6.5c2.4 3.2 2.4 7.8 0 11"/></svg></button>`:''}
function posLabel(w){return w.pos.replace(/它动([123])/g,'它动词·$1类').replace(/自动([123])/g,'自动词·$1类').replace(/自它动([123])/g,'自它动词·$1类').replace(/动([123])/g,'$1类动词').replace(/^名(?=·|$)/,'名词').replace(/·名(?=·|$)/g,'·名词').replace(/形（特别注意：ナ形）/,'形容词（ナ形）').replace(/^形(?=·|$)/,'形容词').replace(/·形(?=·|$)/g,'·形容词').replace(/^副(?=·|$)/,'副词').replace(/·副(?=·|$)/g,'·副词')}
function synonymItems(w){let items=[];(w.synonyms||[]).forEach(s=>{if(!s.includes('：')&&s.includes('、')&&s.length<40)items.push(...s.split('、'));else items.push(s)});return items}
function highlighted(text,word,reading){const cands=new Set([word]);
 const stem=s=>{if(!s)return;let t=s.replace(/[ぁ-んァ-ヶー]+$/,'');if(t)cands.add(t);
  if(s.length>1)cands.add(s.slice(0,-1));if(s.endsWith('する'))cands.add(s.slice(0,-2));
  if(s.endsWith('い')&&s.length>1)cands.add(s.slice(0,-1))};
 stem(word);stem(reading);
 const hit=[...cands].filter(c=>c&&(c.length>1||/[一-龯]/.test(c))&&text.includes(c)).sort((a,b)=>b.length-a.length)[0];
 if(!hit)return esc(text);
 return text.split(hit).map(esc).join('<b>'+esc(hit)+'</b>')}
function detailModules(w,showMeaning=true){const ex=w.examples||[],col=w.collocations||[],syn=synonymItems(w);
 return `<div class="modules">
 ${showMeaning?`<p class="meaningRow"><span class="posChip">${esc(posLabel(w))}</span><span>${esc(w.meaning)}</span></p>`:''}
 ${ex.length?`<div class="module"><div class="moduleTitle">例句</div>${ex.map((e,i)=>`<div class="example"><span>${i+1}</span><div>${highlighted(e,w.word,w.reading)}${i===0&&w.example_translation?`<div class="translation">${esc(w.example_translation)}</div>`:''}</div></div>`).join('')}</div>`:''}
 ${col.length?`<div class="module inlineModule"><span class="moduleLabel">搭配</span><span class="collocation">${col.map(esc).join('　')}</span></div>`:''}
 ${syn.length?`<div class="module inlineModule"><span class="moduleLabel">近义</span><span class="synonym">${syn.map((s,i)=>`${i+1}、${esc(s)}`).join('　')}</span></div>`:''}
 </div>`}
function detailHTML(w,tag=''){return `<div class="whiteDetail detailExact">${tag?`<div class="answerTag">${tag}</div>`:''}<div class="detailWord"><span class="detailWordInner">${esc(w.word)}<span class="pitch">${esc(w.pitch)}</span></span></div><div class="reading">${esc(w.reading)}</div><div class="speakerCircle">${speaker(w)}</div>${dotsHTML(w)}<div class="detailMeaningRow"><span class="detailPosChip">${esc(w.pos)}</span><span class="detailMeaning">${esc(w.meaning)}</span></div><div class="detailDivider"></div>${detailModules(w,false)}</div>`}
function studyTop(label='',tag=''){const s=state.session,done=s?s.words.filter(id=>{return(s.doneTypes[id]||0)>=needFor(wordById(id),s.kind)}).length:0;
 return `<div class="studyTop exactTop"><div class="studyType">${esc(label)}</div><div class="batchProgress">${done} / ${s?s.words.length:0}</div><div class="studyRight"><span class="timer" id="timer">${fmt(elapsed())}</span>${tag||'<button class="exitBtn" onclick="exitStudy()">退出</button>'}<button class="exitBtn menuBtn" aria-label="设置" onclick="openStudySettings()">⋮</button></div></div>`}
function dotsHTML(w){const s=state.session,total=!s?4:needFor(w,s.kind),done=Math.min(total,s?(s.doneTypes[w.id]||0):0);
 return `<div class="dots">${Array.from({length:total},(_,i)=>`<span class="${i<done?'on':''}"></span>`).join('')}</div>`}
function study(){const s=state.session;if(!s){view='home';return render()}
 if(s.preview.length&&state.settings.previewMode==='list'){$('#app').innerHTML=previewListPage(s);return}
 if(s.preview.length){const w=wordById(s.preview[0]);$('#app').innerHTML=`<section class="screen studyScreen">${studyTop('预习')}<div class="detailWrap">${detailHTML(w)}</div><button class="next" onclick="nextPreview()">下一个 →</button></section>`;const sk=document.createElement('button');sk.className='skipPreviewBtn';sk.setAttribute('aria-label','跳过预习');sk.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M6 5.5v13l9-6.5z"/><rect x="16.5" y="5.5" width="2.6" height="13" rx="1.3"/></svg>';sk.onclick=openSkipPreview;const row=document.querySelector('.qtype-label')?.parentElement;if(row){row.classList.add('previewLabelRow');row.appendChild(sk)}else document.querySelector('.studyScreen').appendChild(sk);play(w.id,presentationKey('preview',w.id));return}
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
function setPreviewMode(m){state.settings.previewMode=m;save();if(studySettings)mountStudySettings();else render()}
function previewListPage(s){const total=s.previewTotal||s.preview.length;
 return `<section class="screen studyScreen">${studyTop('预习')}<div class="previewList">${s.preview.map(id=>{const w=wordById(id);return `<button class="previewRow" onclick="play(${w.id},presentationKey('preview',${w.id}))"><span class="previewWord">${esc(w.word)}<sup>${esc(w.pitch)}</sup></span><span class="previewReading">${esc(w.reading)}</span><span class="previewMeaning">${esc(w.meaning)}</span></button>`}).join('')}</div><button class="next" onclick="skipPreview()">开始 →</button></section>`}
function openSkipPreview(){let m=$('#skipModal');if(!m){m=document.createElement('div');m.id='skipModal';document.body.appendChild(m)}
 m.innerHTML=`<div class="modalMask" onclick="if(event.target===this)closeSkip()"><div class="modal" role="dialog" aria-modal="true"><h3>跳过预习？</h3><div class="modalActions"><button onclick="closeSkip()">取消</button><button onclick="skipPreview()">跳过</button></div></div></div>`}
function closeSkip(){const m=$('#skipModal');if(m)m.innerHTML=''}
function skipPreview(){pendingAudio=null;closeSkip();closeClear();state.session.preview=[];state.session.presentation=(state.session.presentation||0)+1;persist();render()}
function nextPreview(){pendingAudio=null;state.session.preview.shift();state.session.presentation=(state.session.presentation||0)+1;persist();render()}
function choose(btn){pendingAudio=null;const s=state.session;if(s.answer)return;const task=s.queue[0],w=wordById(task.id),selected=btn.dataset.v,ok=selected===valueFor(w,task.type);
 s.answer={selected,ok,revealed:false};recordPerf(w,ok,false);persist();render();play(w.id,presentationKey('answer',w.id))}
function revealDetail(){state.session.answer.revealed=true;persist();render()}
function syncSpellSlots(){const inp=$('#spell');if(!inp)return;const chars=[...inp.value];document.querySelectorAll('.spellSlot').forEach((el,i)=>{el.querySelector('i').textContent=chars[i]||'○';el.classList.toggle('filled',!!chars[i]);el.classList.toggle('active',i===Math.min(chars.length,document.querySelectorAll('.spellSlot').length-1))})}
function clearSpell(){const inp=$('#spell');inp.value='';syncSpellSlots();inp.focus()}
function toHira(s){return s.replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))}
function checkSpell(){pendingAudio=null;const s=state.session,task=s.queue[0],w=wordById(task.id),inp=$('#spell'),v=inp.value.trim();if(!v)return;
 const ok=v===w.word;
 if(!ok){recordPerf(w,false,false);inp.classList.add('spellWrong');setTimeout(()=>{inp.value='';syncSpellSlots();inp.classList.remove('spellWrong');inp.focus()},350);persist();return}
 s.answer={selected:v,ok:true,revealed:true};recordPerf(w,true,false);persist();render();play(w.id,presentationKey('answer',w.id))}
function forget(){pendingAudio=null;const s=state.session,task=s.queue[0],w=wordById(task.id);s.answer={selected:null,ok:false,forgot:true,revealed:true};recordPerf(w,false,true);persist();render();play(w.id,presentationKey('answer',w.id))}
function nextTask(){pendingAudio=null;const s=state.session,task=s.queue.shift(),ok=s.answer?.ok;
 if(ok){s.doneTypes[task.id]=(s.doneTypes[task.id]||0)+1;const need=needFor(wordById(task.id),s.kind);if(s.doneTypes[task.id]>=need&&!(s.graded||{})[task.id]){s.graded=s.graded||{};s.graded[task.id]=1;applyGrade(wordById(task.id))}}
 else s.queue.splice(Math.min(s.queue.length,5),0,task);
 s.presentation=(s.presentation||0)+1;s.answer=null;persist();render()}
const FSRS_W=[0.212,1.2931,2.3065,8.2956,6.4133,0.8334,3.0194,0.001,1.8722,0.1666,0.796,1.4835,0.0614,0.2629,1.6483,0.6014,1.8729,0.5425,0.0912,0.0658,0.1542];
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
function recordPerf(w,ok,forgot){const s=state.session;if(!s)return;const seconds=Math.max(0,(Date.now()-answeredAt)/1000);
 s.perf=s.perf||{};const p=s.perf[w.id]=s.perf[w.id]||{wrong:0,forgot:0,seconds:[],attempts:0};
 p.attempts++;if(!ok)p.wrong++;if(forgot)p.forgot++;if(ok)p.seconds.push(seconds);
 const c=state.cards[w.id];if(!c)state.cards[w.id]={stability:0,difficulty:0,reps:0,lapses:0,learnedDay:today(),state:'new'};
 state.log.push({id:w.id,ok,forgot:!!forgot,grade:ok?'good':'again',seconds:Math.round(seconds*10)/10,at:Date.now()});save()}
function fsrsInterval(S,prevInterval=0){const decay=-FSRS_W[20],factor=Math.pow(.9,1/decay)-1;
 const retention=clamp(state.settings.retention,.0001,.9999);
 let ivl=clamp(clamp(S,.001,36500)/factor*(Math.pow(retention,1/decay)-1),0,36500);
 // Anki fuzz.rs: delta=1+sum(factor*overlap), uniform integer in constrained bounds
 const delta=ivl<2.5?0:[[2.5,7,.15],[7,20,.1],[20,Infinity,.05]].reduce((d,[a,b,f])=>d+f*Math.max(Math.min(ivl,b)-a,0),1);
 let lower=Math.round(ivl-delta),upper=Math.round(ivl+delta);
 // Anki minimum_review_fuzz_interval: don't let fuzz shrink a grown interval below prev+1, or below prev within range
 let minimum=1;const rounded=Math.round(ivl);
 if(prevInterval){if(rounded>prevInterval)minimum=prevInterval+1;else if(prevInterval<=upper)minimum=prevInterval}
 lower=clamp(lower,minimum,36500);upper=clamp(upper,minimum,36500);
 if(upper===lower&&upper>2&&upper<36500)upper=lower+1;
 return Math.floor(lower+Math.random()*(1+upper-lower))}
function applyGrade(w){const s=state.session,p=(s.perf||{})[w.id]||{wrong:0,forgot:0,seconds:[]};
 const avg=p.seconds.length?p.seconds.reduce((a,b)=>a+b,0)/p.seconds.length:5;
 const isNew=!state.cards[w.id]||!state.cards[w.id].reps;
 let G; // 1 again 2 hard 3 good 4 easy, one grade per word per session like Anki one card
 if(isNew)G=p.wrong||p.forgot?2:(avg<3?4:3);
 else G=(p.wrong||p.forgot)?1:(avg>12?2:avg<3?4:3);
 const now=Date.now(),c=state.cards[w.id]||{stability:0,difficulty:0,reps:0,lapses:0,learnedDay:today()};
 const decay=-FSRS_W[20],factor=Math.pow(.9,1/decay)-1;
 const D0=g=>clamp(FSRS_W[4]-Math.exp(FSRS_W[5]*(g-1))+1,1,10);
 if(isNew){c.stability=FSRS_W[G-1];c.difficulty=D0(G);c.learnedDay=c.learnedDay||today()}
 else{const elapsed=Math.max(0,Math.round((Date.parse(today())-Date.parse(dayStr(c.lastReview||now)))/864e5));c.stability=clamp(c.stability,.001,36500);c.difficulty=clamp(c.difficulty,1,10);const Dold=c.difficulty;
  const R=Math.pow(1+factor*elapsed/c.stability,decay);
  const dD=-FSRS_W[6]*(G-3);let D=c.difficulty+dD*(10-c.difficulty)/9;
  D=clamp(FSRS_W[7]*D0(4)+(1-FSRS_W[7])*D,1,10);
  if(elapsed===0){const sinc=Math.exp(FSRS_W[17]*(G-3+FSRS_W[18]))*Math.pow(c.stability,-FSRS_W[19]);
   c.stability=c.stability*(G>=2?Math.max(sinc,1):sinc)}
  else if(G===1){c.lapses++;
   const Sf=FSRS_W[11]*Math.pow(Dold,-FSRS_W[12])*(Math.pow(c.stability+1,FSRS_W[13])-1)*Math.exp(FSRS_W[14]*(1-R));
   c.stability=Math.min(Sf,c.stability/Math.exp(FSRS_W[17]*FSRS_W[18]))}
  else{c.stability=c.stability*(1+Math.exp(FSRS_W[8])*(11-Dold)*Math.pow(c.stability,-FSRS_W[9])*(Math.exp(FSRS_W[10]*(1-R))-1)*(G===2?FSRS_W[15]:1)*(G===4?FSRS_W[16]:1))}
  c.difficulty=D;c.stability=clamp(c.stability,.001,36500)}
 c.reps++;const interval=fsrsInterval(c.stability,isNew?0:(c.interval||0));
 c.due=dayStr(now+interval*864e5);
 c.lastReview=now;c.interval=interval;c.state=G===1?'relearning':'review';c.lastGrade=G;
 state.cards[w.id]=c;save()}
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
 const forecast=Array.from({length:7},(_,i)=>{const d=dayStr(now+i*864e5);return{label:i===0?'今天':d.slice(5),count:W.filter(w=>state.cards[w.id]?.due===d).length}});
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
function openStudySettings(){if(view==='study')persist();stopAudio();studySettings=true;mountStudySettings()}
function closeStudySettings(){studySettings=false;started=Date.now();const o=$('#studySettingsOverlay');if(o)o.remove();const t=$('#timer');if(t)t.textContent=fmt(elapsed())}
function mountStudySettings(){const old=$('#studySettingsOverlay');if(old)old.remove();const d=document.createElement('div');d.id='studySettingsOverlay';d.innerHTML=settingsOverlayHTML();document.body.appendChild(d)}
function settingsOverlayHTML(){const back=view==='study'?'返回继续背词':view==='home'?'返回主页':'返回';return `<div class="settingsMask"><section class="settingsSheet" role="dialog" aria-modal="true" aria-label="设置"><div class="top-bar"><button class="icon-btn" aria-label="${back}" onclick="closeStudySettings()">‹</button><span class="progress-label"><b>设置</b></span></div>${settingsPanel(true)}<button class="pill-btn pill-black settingsReturn" onclick="closeStudySettings()">${back}</button></section></div>`}
function settingsPanel(inStudy=false){return `<div class="inlineSettings">
 <div class="setRow"><span>每日新词上限（个）</span><input type="number" min="1" value="${state.settings.newCap}" data-cap="new" oninput="setNewCapLive(this)" onchange="setNewCap(this.value)"></div>
 <div class="setRow"><span>每日复习上限</span><input type="number" min="1" value="${state.settings.reviewCap}" data-cap="review" onchange="setReviewCap(this.value)"></div>
 <div class="setRow"><span>目标记忆率</span><input type="number" step="0.01" min="0.7" max="0.97" value="${state.settings.retention}" onchange="state.settings.retention=Math.min(.97,Math.max(.7,+this.value||.9));save();if(!studySettings)render()"></div>
 <div class="setRow"><span>预习模式</span><span class="segControl" role="group" aria-label="预习模式"><button class="segBtn${state.settings.previewMode!=='list'?' segOn':''}" onclick="setPreviewMode('card')">卡片</button><button class="segBtn${state.settings.previewMode==='list'?' segOn':''}" onclick="setPreviewMode('list')">滑动</button></span></div>
 <div class="setRow"><span>备份</span><span class="buttonPair"><button onclick="exportBackup()">导出备份</button><button onclick="document.querySelector('#file').click()">导入备份</button></span></div>
 <p class="muted small">上次备份：${state.lastBackup||'未备份'}</p>
 <h3>自动备份</h3><p class="muted small">同步到私有 Gist。Token 仅存本机。</p>
 <div class="setRow"><span>Gist token</span><input class="tokenInput" type="password" value="${esc(localStorage.getItem(CONFIG.gistTokenKey)||'')}" onchange="localStorage.setItem('${CONFIG.gistTokenKey}',this.value.trim());scheduleSync(true)"></div>
 <p class="muted small" id="syncState">${state.lastSync?'上次同步：'+state.lastSync:''}</p>
 <div class="dangerZone"><button class="clearData" onclick="openClear()">清除全部数据</button></div><div id="modal"></div></div>`}
function settings(){$('#app').innerHTML=`<section class="screen listScreen"><div class="pageTop"><button onclick="view='home';render()">‹ 返回</button><h2>设置</h2><span></span></div>
 <div class="setRow"><span>每日新词上限（个）</span><input type="number" min="1" value="${state.settings.newCap}" data-cap="new" oninput="setNewCapLive(this)" onchange="setNewCap(this.value)"></div>
 <div class="setRow"><span>每日复习上限</span><input type="number" min="1" value="${state.settings.reviewCap}" data-cap="review" onchange="setReviewCap(this.value)"></div>
 <div class="setRow"><span>目标记忆率</span><input type="number" step="0.01" min="0.7" max="0.97" value="${state.settings.retention}" onchange="state.settings.retention=Math.min(.97,Math.max(.7,+this.value||.9));save();if(!studySettings)render()"></div>
 <div class="setRow"><span>预习模式</span><span class="segControl" role="group" aria-label="预习模式"><button class="segBtn${state.settings.previewMode!=='list'?' segOn':''}" onclick="setPreviewMode('card')">卡片</button><button class="segBtn${state.settings.previewMode==='list'?' segOn':''}" onclick="setPreviewMode('list')">滑动</button></span></div>
 <div class="setRow"><span>备份</span><span class="buttonPair"><button onclick="exportBackup()">导出备份</button><button onclick="document.querySelector('#file').click()">导入备份</button></span></div>
 <p class="muted small">上次备份：${state.lastBackup||'未备份'}</p>
 <h3>自动备份</h3><p class="muted small">同步到私有 Gist。Token 仅存本机。</p>
 <div class="setRow"><span>Gist token</span><input class="tokenInput" type="password" value="${esc(localStorage.getItem(CONFIG.gistTokenKey)||'')}" onchange="localStorage.setItem('${CONFIG.gistTokenKey}',this.value.trim());scheduleSync(true)"></div>
 <p class="muted small" id="syncState">${state.lastSync?'上次同步：'+state.lastSync:''}</p>
 <div class="dangerZone"><button class="clearData" onclick="openClear()">清除数据</button></div>
 <div id="modal"></div></section>`}
function openClear(){clearStep=1;drawClear()}
function closeClear(){clearStep=0;const m=$('#modal');if(m)m.innerHTML=''}
function drawClear(){const m=$('#modal');if(!m)return;
 if(clearStep>=1){m.innerHTML=`<div class="modalMask" onclick="if(event.target===this)closeClear()"><div class="modal" role="dialog" aria-modal="true"><h3>清除全部数据？</h3><p>无法恢复。</p><div class="modalActions"><button onclick="closeClear()">取消</button><button class="dangerBtn" onclick="doClear()">清除</button></div></div></div>`}}
function doClear(){const token=localStorage.getItem(CONFIG.gistTokenKey);localStorage.removeItem(CONFIG.storage);localStorage.removeItem(CONFIG.gistIdKey);
 if(token)localStorage.setItem(CONFIG.gistTokenKey,token);
 state=defaults();selected=null;localStorage.removeItem(CONFIG.storage+'-scope');view='home';clearStep=0;showSettings=false;studySettings=false;const o=$('#studySettingsOverlay');if(o)o.remove();const m=$('#modal');if(m)m.innerHTML='';save();render();const t=document.createElement('div');t.className='clearToast';t.textContent='已清除';document.body.appendChild(t);setTimeout(()=>t.remove(),1600)}
function exportBackup(){state.lastBackup=new Date().toLocaleString();save();const blob=new Blob([JSON.stringify(state,null,2)],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=CONFIG.backupName;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 if(view==='settings'&&clearStep===0)render()}
document.addEventListener('DOMContentLoaded',()=>{const f=$('#file');if(!f)return;
 f.onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(!data.cards||!data.settings)throw 0;
  const count=Object.keys(data.done||{}).length;
  if(confirm(`覆盖当前进度？已背完 ${count} 词。`)){state={...defaults(),...data,settings:normCaps({...defaults().settings,...data.settings})};save();view='home';render()}
 }catch{alert('备份文件无效')}finally{e.target.value=''}}});
let syncTimer=null;function scheduleSync(now=false){clearTimeout(syncTimer);syncTimer=setTimeout(syncGist,now?100:3000)}
async function syncGist(){const token=localStorage.getItem(CONFIG.gistTokenKey);if(!token)return;
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json'};
 const body=JSON.stringify({description:CONFIG.gistDescription,public:false,files:{[CONFIG.backupName]:{content:JSON.stringify(state)}}});
 try{let id=localStorage.getItem(CONFIG.gistIdKey),r;
  if(id)r=await fetch('https://api.github.com/gists/'+id,{method:'PATCH',headers,body});
  if(!id||!r.ok){r=await fetch('https://api.github.com/gists',{method:'POST',headers,body});const j=await r.json();if(j.id)localStorage.setItem(CONFIG.gistIdKey,j.id)}
  if(r.ok){state.lastSync=new Date().toLocaleString();localStorage.setItem(CONFIG.storage,JSON.stringify(state));const el=$('#syncState');if(el)el.textContent='上次同步：'+state.lastSync}
 }catch{}}
