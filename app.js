const CONFIG={variant:'xin',storage:'dan-ci-xin-v1',dataUrl:'data.json',audioPrefix:'',backupName:'dan-ci-xin-backup.json',gistTokenKey:'gist-token-xin',gistIdKey:'gist-id-xin',gistDescription:'dan-ci-xin backup'};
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
function setScope(g){selected=selected===g?null:g;if(selected)localStorage.setItem(CONFIG.storage+'-scope',selected);else localStorage.removeItem(CONFIG.storage+'-scope');render()}
function home(){const d=doneCount(),pool=W.filter(w=>(!selected||w.subgroup===selected)&&!state.done[w.id]),reviewCount=Math.min(dueWords().length,reviewRemaining());
 $('#app').innerHTML=`<section class="screen moji-page homeScreen"><div class="homeTop"><span class="bookWrap"><button class="list-switch" aria-label="词单 N3，点击切换词单" aria-expanded="${showBook}" onclick="showBook=!showBook;render()">N3${CHEVRON_SVG}</button>${showBook?`<div class="bookMenu"><button class="list-option selected" aria-pressed="true" onclick="showBook=false;render()"><span>N3<span class="bookCheck">✓</span></span><span class="bookMeta">已背完 ${d} / ${W.length}</span></button></div>`:''}</span><span class="homeLinks"><button class="forgot-btn" aria-label="查看统计" onclick="view='stats';render()">统计</button><button class="forgot-btn" aria-label="浏览当前分组的词" onclick="view='browse';render()">浏览</button></span></div>
 <div class="homeProgress"><div class="doneLabel">已背完</div><div class="doneNum"><b>${d}</b><span> / ${W.length}</span></div><div class="mainBar" role="progressbar" aria-label="N3 已背完 ${d} / ${W.length}" aria-valuenow="${d}" aria-valuemax="${W.length}"><i style="width:${d/W.length*100}%"></i></div></div>
 <div class="scopeGrid">${subgroups().map(g=>{const l=W.filter(w=>w.subgroup===g),c=doneCount(l),col=subgroupColor(g),sel=selected===g;return `<button class="scopeBtn" style="background:${col.tint};box-shadow:${sel?`inset 0 0 0 2px ${col.deep}`:'inset 0 0 0 1px rgb(34 56 79 / .06)'}" aria-label="分组 ${g}，已背完 ${c} / ${l.length}，点击单独背这个分组" aria-pressed="${sel}" onclick="setScope('${g}')"><span class="scopeName" style="color:${col.deep};font-weight:${sel?600:500}">${g.replace('-汉字','')}</span><span class="scopeCount">${c} / ${l.length}</span><span class="scopeBar"><i style="width:${c/l.length*100}%;background:${col.deep}"></i></span></button>`}).join('')}</div>
 <div class="homeActions">${state.session?`<div class="continueWrap"><button class="pill-btn pill-black pill-wide" onclick="resume()">继续上次：${esc(state.session.label)}（${state.session.words.length}）</button></div>`:''}
 <div class="entryRow${state.session?' withContinue':''}"><button class="entry-card" aria-label="复习，需要复习 ${reviewCount} 个词" ${reviewCount?'':'disabled'} onclick="startReview()"><span class="entry-title">复习</span><span class="entry-count">${reviewCount}</span></button><button class="entry-card entry-new" aria-label="新学${selected?' '+selected:''}，还有 ${pool.length} 个词没背完" onclick="startNew()"><span class="entry-title">新学${selected?' · '+esc(selected):''}</span><span class="entry-count">${pool.length}</span></button></div></div>
 <div class="settingsBlock"><button class="forgot-btn settingsToggle" aria-expanded="${showSettings}" onclick="openStudySettings()">设置</button></div></section>`}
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
  for(let r=0;r<rounds;r++)for(const {w,types} of perWord){if(r>=types.length)continue;
   const type=types[r];queue.push({id:w.id,type,options:type==='spell'?null:makeOptions(w,type,block)})}}
 return queue}
function repairQueue(){/* MOJi queue order is fixed once generated; never reshuffle on resume */}
function startNew(){if(state.session)return state.session.kind==='new'?resume():undefined;if(backlogPaused())return alert('先复习');
 const scope=selected,redo=introducedIncomplete(scope),allow=Math.max(0,state.settings.newCap-newToday());
 const fresh=newPool(scope).slice(0,Math.max(0,allow-redo.length)),words=[...redo,...fresh].slice(0,Math.max(allow,redo.length));
 if(!words.length)return alert('没有新词');
 state.session={kind:'new',label:scope||'N3',scope,words:words.map(w=>w.id),preview:fresh.map(w=>w.id),previewTotal:fresh.length,queue:makeTasks(words,'new'),doneTypes:{},elapsed:0,answer:null};save();resume()}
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
const SUBGROUP_COLORS={'基础词':{tint:'#e1ecf6',deep:'#33597e'},'核心词-汉字':{tint:'#eae5f4',deep:'#5d4c86'},'动词':{tint:'#dcf0e9',deep:'#1f6a55'},'形容词':{tint:'#f7e3eb',deep:'#8f4260'},'外来词':{tint:'#f6ecd7',deep:'#855a1e'},'副词':{tint:'#dff0f4',deep:'#2d637a'}};
const subgroupColor=n=>SUBGROUP_COLORS[n]||{tint:'#eef3f8',deep:'#47617c'};
const SPEAKER_SVG='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.4 5.6a9 9 0 0 1 0 12.8"/></svg>';
const CHEVRON_SVG='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const EYE_SVG='<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const PENCIL_SVG='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3.5a2.8 2.8 0 1 1 4 4L8.5 20H4.5v-4Z"/></svg>';
function speaker(w){return w.audio?`<button class="audio-circle" aria-label="播放${esc(w.word)}的发音" onclick="play(${w.id})">${SPEAKER_SVG}</button>`:'<span class="audio-spacer" aria-hidden="true"></span>'}
function posTags(w){const tags=w.pos.split(/[・·]/).map(t=>t.trim()).filter(Boolean);return `<div class="pos-tags" aria-label="词性 ${esc(w.pos)}">${tags.map(t=>`<span class="pos-tag" style="background:${subgroupColor(w.subgroup).tint}">${esc(t)}</span>`).join('')}</div>`}
function wordCenter(w,showReading=true){const fs=w.word.length>6?Math.max(22,Math.floor(372/w.word.length)):null;
 return `<div><div class="word-center"${fs?` style="font-size:${fs}px"`:''}><span class="word-center-inner">${esc(w.word)}<sup>${esc(w.pitch)}</sup></span></div>${showReading?`<div class="reading-row"><span class="reading-line">${esc(w.reading)}</span>${speaker(w)}</div>`:`<div class="reading-row">${posTags(w)}</div>`}</div>`}
function highlighted(text,word,reading){const kata=s=>s.replace(/[ぁ-ん]/g,c=>String.fromCharCode(c.charCodeAt(0)+0x60));
 const cands=new Set(['緩い','緩','ダサ','ピックアツプ','ひか','かき混ぜ']);
 for(const p of[...word.split('・'),reading||'']){if(!p)continue;cands.add(p);cands.add(kata(p));
  const t=p.replace(/[ぁ-んァ-ヶー]+$/,'');if(t)cands.add(t);
  if(p.length>1){cands.add(p.slice(0,-1));cands.add(kata(p.slice(0,-1)))}
  if(p.endsWith('する'))cands.add(p.slice(0,-2))}
 const hit=[...cands].filter(c=>c&&(c.length>1||/[一-龯]/.test(c))&&text.includes(c)).sort((a,b)=>b.length-a.length)[0];
 if(!hit)return esc(text);
 return text.split(hit).map(esc).join('<b>'+esc(hit)+'</b>')}
function synonymItems(w){let items=[];(w.synonyms||[]).forEach(s=>{if(!s.includes('：')&&s.includes('、')&&s.length<40)items.push(...s.split('、'));else items.push(s)});return items}
function detailBody(w){const ex=w.examples||[],col=w.collocations||[],syn=synonymItems(w),plain=syn.filter(s=>!s.includes('：')),dist=syn.filter(s=>s.includes('：'));
 return `<div>${posTags(w)}<div class="meaning-box">${esc(w.meaning)}</div>
 ${ex.length?`<div class="examples-section"><span class="sec-head">例句</span><div class="examples">${ex.map((e,i)=>`<div class="example-row"><span class="example-num">${i+1}</span><div class="example-body">${highlighted(e,w.word,w.reading)}${i===0&&w.example_translation?`<div class="translation">${esc(w.example_translation)}</div>`:''}</div></div>`).join('')}</div></div>`:''}
 ${(col.length||syn.length)?`<div class="labels-section">${col.length?`<div class="label-row"><span class="chip chip-colloc">搭配</span><div class="colloc-text">${col.map(esc).join('　')}</div></div>`:''}${syn.length?`<div class="label-row"><span class="chip chip-syn">近义</span><div class="syn-text">${plain.length?`<div>${plain.map((s,i)=>`${i+1}、${esc(s)}`).join('　')}</div>`:''}${dist.map(s=>`<div>${esc(s)}</div>`).join('')}</div></div>`:''}</div>`:''}
 </div>`}
function fitDetail(){const wrap=document.querySelector('.detailFitWrap'),inner=document.querySelector('.detailFitInner');if(!wrap||!inner)return;inner.style.transform='';inner.style.width='';const avail=wrap.clientHeight,need=inner.offsetHeight;if(avail<=0||need<=0)return;const scale=Math.min(1,avail/need);inner.style.width=(100/scale)+'%';inner.style.transform=`translateX(-50%) scale(${scale})`}
window.addEventListener('resize',fitDetail);
function topBar(exit){return `<div class="top-bar"><button class="icon-btn" aria-label="退出" onclick="${exit}">×</button><button class="icon-btn menu-btn" aria-label="设置" onclick="openStudySettings()">⋮</button></div>`}
function studyTop(){const s=state.session,done=s?s.words.filter(id=>{return(s.doneTypes[id]||0)>=needFor(wordById(id),s.kind)}).length:0;
 return `<div class="top-bar"><button class="icon-btn" aria-label="退出" onclick="exitStudy()">×</button><span class="progress-label" aria-label="已完成 ${done}/${s?s.words.length:0} 个词"><b>${done}</b> / ${s?s.words.length:0}</span><span class="timer-label" id="timer" aria-label="本组已用时">${fmt(elapsed())}</span><button class="icon-btn menu-btn" aria-label="设置" onclick="openStudySettings()">⋮</button></div>`}
function dotsHTML(w,align){const s=state.session,total=!s?4:needFor(w,s.kind),done=Math.min(total,(s?(s.doneTypes[w.id]||0):0)+(s?.answer?.ok&&s.queue[0]?.id===w.id?1:0));
 return `<div class="task-dots${align==='left'?' dots-left':''}" role="img" aria-label="这个词已答对 ${done}/${total} 题">${Array.from({length:total},(_,i)=>`<span class="task-dot${i<done?' done':''}"></span>`).join('')}</div>`}
function detailPage(w,label,icon,footer,fromQuestion){return `<section class="screen moji-page studyScreen">${studyTop()}<div><span class="qtype-label">${icon}${esc(label)}</span></div><div class="detailHead${fromQuestion?' fromQuestion':''}">${wordCenter(w)}${dotsHTML(w)}</div><div class="detailFitWrap"><div class="detailFitInner">${detailBody(w)}</div></div><div class="detailFooter">${footer}</div></section>`}
function infoCard(w){const tags=w.pos.split(/[・·]/).map(t=>t.trim()).filter(Boolean);
 return `<div class="infoBlock"><div class="infoLine1">${esc(w.word)} <span class="infoCardSep">|</span> ${esc(w.reading)} <span class="infoCardPitch">${esc(w.pitch)}</span>${speaker(w)}</div><div class="infoLine2">${tags.map(t=>`<span class="infoTag">${esc(t)}</span>`).join('')}<span class="infoMeaning">${esc(w.meaning)}</span></div></div>`}
function answerBadge(w){const s=state.session,done=Math.min(needFor(w,s.kind),(s.doneTypes[w.id]||0)+(s.answer?.ok?1:0));
 return `<div class="answerBadgeWrap"><span class="answerBadge">${s.answer?.ok?'✓':'✕'} ${done}</span></div>`}
function study(){const s=state.session;if(!s){view='home';return render()}
 if(s.preview.length&&state.settings.previewMode==='list'){$('#app').innerHTML=previewListPage(s);return}
 if(s.preview.length){const w=wordById(s.preview[0]),total=s.previewTotal||s.preview.length;$('#app').innerHTML=detailPage(w,`预习 · ${total-s.preview.length+1}/${total}`,EYE_SVG,'<button class="pill-btn pill-black" aria-label="下一个" onclick="nextPreview()">→</button>');fitDetail();const sk=document.createElement('button');sk.className='skipPreviewBtn';sk.setAttribute('aria-label','跳过预习');sk.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M6 5.5v13l9-6.5z"/><rect x="16.5" y="5.5" width="2.6" height="13" rx="1.3"/></svg>';sk.onclick=openSkipPreview;const row=document.querySelector('.qtype-label')?.parentElement;if(row){row.classList.add('previewLabelRow');row.appendChild(sk)}else document.querySelector('.studyScreen').appendChild(sk);play(w.id,presentationKey('preview',w.id));return}
 if(!s.queue.length)return finish();
 const task=s.queue[0],w=wordById(task.id),names={meaning:'看单词选释义',kana:'看单词选假名',word:'看释义选单词',spell:'看释义拼单词'},icon=task.type==='spell'?PENCIL_SVG:EYE_SVG;
 if(s.answer?.revealed){$('#app').innerHTML=detailPage(w,names[task.type],icon,`<button class="pill-btn ${s.answer.ok?'pill-green':'pill-red'}" aria-label="下一个" onclick="nextTask()">→</button>`,true);fitDetail();return}
 answeredAt=Date.now();
 const isWordPrompt=task.type==='meaning'||task.type==='kana',ans=s.answer;
 const answeredChoice=ans&&task.type!=='spell';
 const promptHTML=answeredChoice
  ?`<div class="promptBlock answeredPrompt">${infoCard(w)}${dotsHTML(w)}${answerBadge(w)}</div>`
  :isWordPrompt
  ?`<div class="promptBlock">${wordCenter(w,!!ans)}${dotsHTML(w)}</div>`
  :ans?`<div class="promptBlock">${wordCenter(w,true)}${dotsHTML(w)}</div>`
  :`<div class="promptBlock"><div class="meaningPromptBox"><div class="prompt-text">${esc(w.meaning)}</div></div>${dotsHTML(w,'left')}</div><div class="posTagsWrap">${posTags(w)}</div>`;
 let body='';
 if(task.type==='spell'){
  body=`<div class="spellBarWrap"><div class="spell-bar" role="button" aria-label="输入" onclick="document.querySelector('#spell').focus()"><span class="spell-text" id="spellText">${'○'.repeat([...w.word].length).split('').map(()=>'<span class="spell-ghost">○</span>').join('')}</span><input class="spell-input" id="spell" type="text" lang="ja" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="done" aria-label="拼写"><button class="spell-clear" id="spellClear" disabled onclick="event.stopPropagation();clearSpell()" aria-label="清空输入">×</button></div></div><div class="spellForgotWrap"><button class="ghost-btn forgot-main" aria-label="忘记这个词，看答案" onclick="forget()">忘记</button></div><div class="confirmWrap"><button class="pill-btn pill-black confirmPill" id="spellConfirm" disabled aria-label="确定" onclick="checkSpell()">确定</button></div>`;
 }else{
  const optsCls=isWordPrompt?'optsWord':ans?'optsFeedback':'optsNear';
  body=`<div class="options-a ${optsCls}">${task.options.map(o=>{let cls='opt';if(ans){if(o===valueFor(w,task.type))cls+=' correct';else if(o===ans.selected)cls+=' wrong';else cls+=' dimmed'}
   return `<button class="${cls}" ${ans?'disabled':''} aria-label="选项 ${esc(o)}" data-v="${esc(o)}" onclick="choose(this)">${esc(o)}</button>`}).join('')}</div>
   ${ans?`<div class="feedbackPillWrap"><button class="pill-btn ${s.answer.ok?'pill-green':'pill-red'}" aria-label="下一个" onclick="nextTask()">→</button></div>`:`<div class="forgotWrap"><button class="ghost-btn forgot-main" aria-label="忘记这个词，看答案" onclick="forget()">忘记</button></div>`}`;
 }
 $('#app').innerHTML=`<section class="screen moji-page studyScreen">${studyTop()}<div><span class="qtype-label">${icon}${names[task.type]}</span></div>${promptHTML}${body}</section>`;
 if(task.type==='meaning'&&!s.answer)play(w.id,presentationKey('front',w.id));
 if(task.type==='spell'){const inp=$('#spell');inp.focus({preventScroll:true});inp.oninput=syncSpellSlots;let enterPending=false;
  inp.addEventListener('compositionend',()=>{syncSpellSlots();if(enterPending){enterPending=false;setTimeout(checkSpell,0)}});
  inp.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(e.isComposing||e.keyCode===229){enterPending=true}else checkSpell()}}}}
function setPreviewMode(m){state.settings.previewMode=m;save();if(studySettings)mountStudySettings();else render()}
function previewListPage(s){const total=s.previewTotal||s.preview.length;
 return `<section class="screen moji-page studyScreen">${studyTop()}<div><span class="qtype-label">${EYE_SVG}预习 · ${total} 词</span></div><div class="previewList">${s.preview.map(id=>{const w=wordById(id);return `<button class="previewRow" aria-label="${esc(w.word)} ${esc(w.reading)}" onclick="play(${w.id},presentationKey('preview',${w.id}))"><span class="previewWord">${esc(w.word)}<sup>${esc(w.pitch)}</sup></span><span class="previewReading">${esc(w.reading)}</span><span class="previewMeaning">${esc(w.meaning)}</span></button>`}).join('')}</div><div class="detailFooter"><button class="pill-btn pill-black" aria-label="开始背词" onclick="skipPreview()">开始</button></div></section>`}
function openSkipPreview(){let m=$('#skipModal');if(!m){m=document.createElement('div');m.id='skipModal';document.body.appendChild(m)}
 m.innerHTML=`<div class="modalMask" onclick="if(event.target===this)closeSkip()"><div class="modal" role="dialog" aria-modal="true"><h3>跳过预习？</h3><div class="modalActions"><button onclick="closeSkip()">取消</button><button onclick="skipPreview()">跳过</button></div></div></div>`}
function closeSkip(){const m=$('#skipModal');if(m)m.innerHTML=''}
function skipPreview(){pendingAudio=null;closeSkip();closeClear();state.session.preview=[];state.session.presentation=(state.session.presentation||0)+1;persist();render()}
function nextPreview(){pendingAudio=null;state.session.preview.shift();state.session.presentation=(state.session.presentation||0)+1;persist();render()}
function choose(btn){pendingAudio=null;const s=state.session;if(s.answer)return;const task=s.queue[0],w=wordById(task.id),selected=btn.dataset.v,ok=selected===valueFor(w,task.type);
 s.answer={selected,ok,revealed:false};recordPerf(w,ok,false);persist();
 const opts=document.querySelector('.options-a'),r0=opts?opts.getBoundingClientRect():null;
 document.querySelectorAll('.options-a .opt').forEach(b=>{b.disabled=true;if(b.dataset.v===valueFor(w,task.type))b.classList.add('correct');else if(b.dataset.v===selected)b.classList.add('wrong');else b.classList.add('dimmed')});
 document.querySelectorAll('.posTagsWrap').forEach(e=>e.style.display='none');const pb=document.querySelector('.promptBlock');if(pb){pb.classList.add('answeredPrompt');pb.innerHTML=`${infoCard(w)}${dotsHTML(w)}${answerBadge(w)}`}
 if(opts&&r0){opts.style.position='fixed';opts.style.left=r0.left+'px';opts.style.width=r0.width+'px';opts.style.top=r0.top+'px';opts.style.marginTop='0'}
 const fw=document.querySelector('.forgotWrap');if(fw){fw.outerHTML=`<div class="feedbackPillWrap"><button class="pill-btn ${ok?'pill-green':'pill-red'}" aria-label="下一个" onclick="nextTask()">→</button></div>`;const fp=document.querySelector('.feedbackPillWrap');if(fp&&r0){fp.style.position='fixed';fp.style.left='0';fp.style.right='0';fp.style.top=(r0.bottom+18)+'px'}}
 play(w.id,presentationKey('answer',w.id))}
function revealDetail(){state.session.answer.revealed=true;persist();render()}
function syncSpellSlots(){const inp=$('#spell'),txt=$('#spellText');if(!inp||!txt)return;const s=state.session,w=wordById(s.queue[0].id),chars=[...inp.value],total=[...w.word].length;
 txt.innerHTML=Array.from({length:total},(_,i)=>chars[i]?`<span>${esc(chars[i])}</span>`:'<span class="spell-ghost">○</span>').join('');
 const clear=$('#spellClear');if(clear)clear.disabled=!inp.value;const confirm=$('#spellConfirm');if(confirm)confirm.disabled=!inp.value.trim()}
function clearSpell(){const inp=$('#spell');inp.value='';syncSpellSlots();inp.focus()}
function toHira(s){return s.replace(/[\u30a1-\u30f6]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60))}
function checkSpell(){pendingAudio=null;const s=state.session,task=s.queue[0],w=wordById(task.id),inp=$('#spell'),v=inp.value.trim();if(!v)return;
 const ok=v===w.word;
 if(!ok){recordPerf(w,false,false);const txt=$('#spellText');if(txt)txt.classList.add('spell-bad');setTimeout(()=>{inp.value='';syncSpellSlots();if(txt)txt.classList.remove('spell-bad');inp.focus()},350);persist();return}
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
function finish(){const s=state.session,sec=elapsed(),kind=s.kind,count=s.words.length;s.words.forEach(id=>state.done[id]=true);
 state.timings.push({id:Date.now()+'-'+Math.random(),date:today(),kind,count,seconds:sec,at:Date.now()});
 state.session=null;save();
 $('#app').innerHTML=`<section class="screen moji-page finishScreen"><div class="meaning-big finishTitle">本轮完成</div><div class="pos-line finishLine1">${kind==='review'?'复习了':'背完了'} ${count} 个词</div><div class="pos-line finishLine2">本组用时 ${fmt(sec)} · 平均每词 ${(sec/count).toFixed(1)} 秒</div><div class="finishActions">${dueWords().length?`<button class="pill-btn pill-black pill-wide" onclick="startReview()">继续复习（${dueWords().length}）</button>`:''}<button class="pill-btn pill-black pill-wide" onclick="view='home';render()">返回</button></div></section>`}
function browseStatus(w){const c=state.cards[w.id];if(!c)return['未学','unlearned'];if(state.done[w.id]&&c.due<=today()&&c.learnedDay!==today())return['待复习','due'];if(!state.done[w.id])return['学习中',''];const days=Math.ceil((new Date(c.due+'T00:00:00')-new Date(today()+'T00:00:00'))/864e5);return[days<=1?'明天复习':days+'天后复习','']}
function browse(){const list=W.filter(w=>!selected||w.subgroup===selected);
 $('#app').innerHTML=`<section class="screen moji-page">${topBar("view='home';render()")}<div><span class="qtype-label">${selected?'N3 · '+esc(selected):'N3'}</span></div>
 <div class="browseList">${list.map(w=>{const[st,cls]=browseStatus(w);return `<button class="list-option" aria-label="${esc(w.word)} ${esc(w.reading)} ${esc(w.meaning)} ${st}" onclick="showWord(${w.id})"><span class="listMain"><span class="listWordText">${esc(w.word)}</span><sup class="listPitch">${esc(w.pitch)}</sup><span class="listReading">${esc(w.reading)}</span><span class="listMeaning">${esc(w.meaning)}</span></span><span class="listStatus ${cls}">${st}</span></button>`}).join('')}</div></section>`}
function showWord(id){const w=wordById(id);$('#app').innerHTML=`<section class="screen moji-page studyScreen">${topBar("view='browse';render()")}<div><span class="qtype-label">N3 · ${esc(w.subgroup)}</span></div><div class="detailHead">${wordCenter(w)}</div><div class="detailFitWrap"><div class="detailFitInner">${detailBody(w)}</div></div><div class="detailFooter"><button class="pill-btn pill-black browseDetailFooter" onclick="view='browse';render()">返回列表</button></div></section>`;fitDetail();play(id)}
function stats(){const now=Date.now(),from=now-statsRange*864e5,logs=state.log.filter(x=>x.at>=from),timings=state.timings.filter(x=>x.at>=from);
 const ok=logs.filter(x=>x.ok).length,retention=logs.length?Math.round(ok/logs.length*100):0;
 const byDate={};state.timings.forEach(t=>{(byDate[t.date]??=[]).push(t)});
 const forecast=Array.from({length:7},(_,i)=>{const d=dayStr(now+i*864e5);return{label:i===0?'今天':d.slice(5),count:W.filter(w=>state.cards[w.id]?.due===d).length}});
 const maxF=Math.max(1,...forecast.map(x=>x.count));
 const grades=['again','hard','good','easy'].map(g=>({g,count:logs.filter(x=>x.grade===g).length}));
 const intervals=[1,3,7,14,30,90].map((n,i,a)=>({label:i===0?'1天':n+'天',count:Object.values(state.cards).filter(c=>(c.interval||0)<=n&&(i===0||(c.interval||0)>a[i-1])).length}));
 $('#app').innerHTML=`<section class="screen"><div class="statsHead"><span class="qtype-label">统计</span><button class="forgot-btn statsBack" onclick="view='home';render()">返回</button></div>
 <div class="rangeTabs">${[[30,'1个月'],[90,'3个月'],[365,'1年']].map(([n,l])=>`<button class="${statsRange===n?'on':''}" onclick="statsRange=${n};render()">${l}</button>`).join('')}</div>
 <div class="statsScroll"><div class="statGrid">
 <div class="statCard"><span>今天答题</span><b>${state.log.filter(x=>dayStr(x.at)===dayStr(now)).length}</b><small>题</small></div>
 <div class="statCard"><span>已背完</span><b>${doneCount()}</b><small>/ ${W.length}</small></div>
 <div class="statCard"><span>保留率</span><b>${retention}%</b><small>${ok} / ${logs.length}</small></div>
 <div class="statCard"><span>待复习</span><b>${dueWords().length}</b><small>词</small></div></div>
 <div class="statSection"><h2>预测</h2><div class="statSectionBody"><div class="bars">${forecast.map(x=>`<div><span>${x.label}</span><i><b style="width:${x.count/maxF*100}%"></b></i><b>${x.count}</b></div>`).join('')}</div></div></div>
 <div class="statSection"><h2>复习间隔</h2><div class="statSectionBody"><div class="miniGrid">${intervals.map(x=>`<div><span>${x.label}</span><b>${x.count}</b></div>`).join('')}</div></div></div>
 <div class="statSection"><h2>回答分布</h2><div class="statSectionBody"><div class="miniGrid">${grades.map(x=>`<div><span>${{again:'忘记',hard:'困难',good:'良好',easy:'简单'}[x.g]}</span><b>${x.count}</b></div>`).join('')}</div></div></div>
 <div class="statSection"><h2>每组计时</h2><div class="statSectionBody">${Object.keys(byDate).sort().reverse().map(d=>{const rows=byDate[d];return `<div class="timingDay"><div class="timingDayHead"><h3>${d}</h3><span>共 ${fmt(rows.reduce((a,t)=>a+t.seconds,0))}</span></div>${rows.map((t,i)=>`<div class="timingRow"><span>第${i+1}组</span><span>${t.kind==='new'?'新学':'复习'}</span><span>${t.count}词</span><b>${fmt(t.seconds)}</b><span>每词 ${Math.round(t.seconds/t.count)}秒</span></div>`).join('')}</div>`}).join('')||'<p class="statsEmpty">暂无数据</p>'}</div></div>
 </div></section>`}
function openStudySettings(){if(view==='study')persist();stopAudio();studySettings=true;mountStudySettings()}
function closeStudySettings(){studySettings=false;started=Date.now();const o=$('#studySettingsOverlay');if(o)o.remove();const t=$('#timer');if(t)t.textContent=fmt(elapsed())}
function mountStudySettings(){const old=$('#studySettingsOverlay');if(old)old.remove();const d=document.createElement('div');d.id='studySettingsOverlay';d.innerHTML=settingsOverlayHTML();document.body.appendChild(d)}
function settingsOverlayHTML(){const back=view==='study'?'返回继续背词':view==='home'?'返回主页':'返回';return `<div class="settingsMask"><section class="settingsSheet" role="dialog" aria-modal="true" aria-label="设置"><div class="top-bar"><button class="icon-btn" aria-label="${back}" onclick="closeStudySettings()">‹</button><span class="progress-label"><b>设置</b></span></div>${settingsPanel(true)}<button class="pill-btn pill-black settingsReturn" onclick="closeStudySettings()">${back}</button></section></div>`}
function settingsPanel(inStudy=false){return `<div class="hairline settingsPanel"><div class="settingsRows">
 <label class="setRow">每日新词上限（个）<input class="setting-input" type="number" min="1" aria-label="每日新词上限个数" value="${state.settings.newCap}" data-cap="new" oninput="setNewCapLive(this)" onchange="setNewCap(this.value)"></label>
 <label class="setRow">每日复习上限（个）<input class="setting-input" type="number" min="1" aria-label="每日复习上限个数" value="${state.settings.reviewCap}" data-cap="review" onchange="setReviewCap(this.value)"></label>
 <label class="setRow">目标记忆率（%）<input class="setting-input" type="number" min="70" max="99" aria-label="目标记忆率百分比" value="${Math.round(state.settings.retention*100)}" onchange="state.settings.retention=Math.min(.99,Math.max(.7,(+this.value||90)/100));save();if(!studySettings)render()"></label>
 <div class="setRow"><span>预习模式</span><span class="segControl" role="group" aria-label="预习模式"><button class="segBtn${state.settings.previewMode!=='list'?' segOn':''}" aria-pressed="${state.settings.previewMode!=='list'}" onclick="setPreviewMode('card')">卡片</button><button class="segBtn${state.settings.previewMode==='list'?' segOn':''}" aria-pressed="${state.settings.previewMode==='list'}" onclick="setPreviewMode('list')">滑动</button></span></div>
 <div class="clearRow"><button class="forgot-btn" aria-label="清除全部数据" onclick="openClear()">清除全部数据</button></div>
 <div class="hairline backupRow"><span>备份<span class="backupMeta">${state.lastBackup?'上次备份 '+esc(state.lastBackup):'未备份'}</span></span><span class="btnPair"><button class="forgot-btn" aria-label="导出备份文件" onclick="exportBackup()">导出备份</button><button class="forgot-btn" aria-label="导入备份文件" onclick="document.querySelector('#file').click()">导入备份</button></span></div>
 <div class="hairline gistBlock"><p class="muted small gistText">自动备份：同步到私有 Gist。Token 仅存本机。</p>
 <div class="setRow"><span>Gist token</span><input class="setting-input token-input" type="password" aria-label="Gist token" value="${esc(localStorage.getItem(CONFIG.gistTokenKey)||'')}" onchange="localStorage.setItem('${CONFIG.gistTokenKey}',this.value.trim());scheduleSync(true)"></div>
 <p class="muted small" id="syncState">${state.lastSync?'上次同步：'+esc(state.lastSync):''}</p></div>
 <div id="modal"></div></div></div>`}
function settings(){view='home';home();openStudySettings()}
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
