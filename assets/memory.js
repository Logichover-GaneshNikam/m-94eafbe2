(function(){
"use strict";
if(window.__memLoaded)return; window.__memLoaded=true;

/* ---------- which exam / page ---------- */
var path=location.pathname.replace(/\/index\.html$/,'/');
var parts=path.split('/').filter(Boolean);
var file=/\.html$/.test(parts[parts.length-1]||'')?parts[parts.length-1]:'';
var dir=file?parts[parts.length-2]:parts[parts.length-1];
var EXAMS=['aibe','bed-cet','drug-inspector-pharmacist','gpat','group-b','law-cet','maha-tet','mba-cet','mht-cet','nursing-cet','police-bharti','zp-saral-seva'];
var exam=null, base='';
if(EXAMS.indexOf(dir)>=0){exam=dir; base='./';}
else if(dir==='talathi-pyq'){exam='talathi'; base='../';}
else if(dir==='all-exams'){ if(/^talathi/.test(file)){exam='talathi'; base='../';} }
else if(!dir || parts.length<=1 || (file && parts.length===1)){ exam='talathi'; base='./'; }
if(parts.length===0){exam='talathi'; base='./';}
if(!exam) return;
var TALATHI=exam==='talathi';
var page=document.body.getAttribute('data-es-page')||'';
if(!page){
  if(/question-bank/.test(file)) page='practice';
  else if(/model-papers/.test(file)) page='model';
  else if(/revision/.test(file)) page='practice';
  else if(/planner/.test(file)) page='planner';
  else if(/notes/.test(file)) page='notes';
  else page='home';
}
var isQuiz=!!(document.getElementById('qlist')||document.getElementById('list')||document.getElementById('qList')) && page!=='daily';
var PRACTICE_PAGE=TALATHI?'question-bank.html':'practice.html';

/* ---------- storage ---------- */
var KEY='examlearn:v1:'+exam;
function blank(){return {version:1,examId:exam,items:{},days:{},prefs:{goal:10,practiceTimer:false},session:null};}
function load(){
  try{var s=JSON.parse(localStorage.getItem(KEY)||'null'); if(s&&s.items){s.days=s.days||{}; s.prefs=s.prefs||{goal:10,practiceTimer:false}; return s;}}catch(e){}
  return blank();
}
function save(st){
  try{
    var ds=Object.keys(st.days).sort(); while(ds.length>90){delete st.days[ds.shift()];}
    localStorage.setItem(KEY,JSON.stringify(st));
  }catch(e){}
}
function update(fn){var st=load(); fn(st); save(st); return st;}
function today(){return new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});}
function addDays(iso,n){var d=new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10);}
var INTERVAL=[1,1,3,7,14,30];

/* ---------- scheduling ---------- */
function record(id,correct,choice,topic){
  if(!id)return;
  var t=today();
  update(function(st){
    var it=st.items[id];
    if(it && it.l===t && it.c===choice && !!it.ok===!!correct) return; // same attempt seen again
    if(!it) it=st.items[id]={b:0,d:t,l:'',n:0,w:0,m:false,c:null,ok:false,od:[],ro:false};
    var wasDue = it.l && it.d<=t;
    it.n=(it.n||0)+1; it.l=t; it.c=choice; it.ok=!!correct;
    if(topic && !it.t) it.t=topic;
    var day=st.days[t]||(st.days[t]={answered:0,correct:0});
    day.answered++; if(correct) day.correct++;
    if(!correct){
      it.w=(it.w||0)+1; it.b=0; it.d=addDays(t,1); it.m=true; it.s=0;
    }else{
      it.od=it.od||[];
      if(it.od.indexOf(t)<0) it.od.push(t);
      if(it.od.length>6) it.od=it.od.slice(-6);
      if(wasDue){
        it.b=Math.min(5,(it.b||0)+1);
        it.d=addDays(t,INTERVAL[it.b]);
        it.ro=true;
      }else if(it.n===1 || !it.d || it.d<=t){
        it.b=Math.max(it.b||0,1); it.d=addDays(t,1);
      }
      if(it.m && it.od.length>=2 && it.ro) it.m=false;
    }
  });
}

/* ---------- question sources ---------- */
var bankPromise=null, bank={};
function getJSON(u){return fetch(u).then(function(r){if(!r.ok) throw new Error('HTTP '+r.status); return r.json();});}
function getText(u){return fetch(u).then(function(r){if(!r.ok) throw new Error('HTTP '+r.status); return r.text();});}
function subName(x){return typeof x==='string'?x:(x&&x.name)||'';}
function normPractice(slug,data,i_meta){
  var out=[];
  var rows=Array.isArray(data)?data:(data&&Array.isArray(data.questions)?data.questions:[]);
  var subs=(i_meta&&i_meta.subtopics)||[];
  rows.forEach(function(r,i){
    var q={id:'',topic:slug,qm:'',qe:'',om:[],oe:[],a:0,xm:'',xe:'',sub:''};
    if(Array.isArray(r)){ // GPAT
      q.id=slug+'-'+(i+1); q.qe=r[0]; q.oe=r[1]||[]; q.om=q.oe; q.a=r[2]; q.xe=r[3]||''; q.sub=subName(subs[r[4]]);
    }else if(r.opts && r.ans!==undefined){ // ZP
      q.id=slug+'-'+r.n; q.qm=r.qmr; q.qe=r.qen; q.om=r.opts.map(function(o){return o.mr;}); q.oe=r.opts.map(function(o){return o.en;}); q.a=r.ans; q.xm=r.emr; q.xe=r.een; q.sub=r.sub||'';
    }else if(r.oen || r.qen){
      q.id=r.id||(slug+'-'+(i+1)); q.qm=r.qmr||''; q.qe=r.qen||''; q.om=r.omr||r.oen||[]; q.oe=r.oen||r.omr||[]; q.a=r.a; q.xm=r.emr||''; q.xe=r.een||''; q.sub=r.sub||'';
    }else{ // AIBE / DI / nursing
      q.id=r.id||(slug+'-'+(i+1));
      if(r.qe){ q.qm=r.q||''; q.qe=r.qe; q.om=r.o||[]; q.oe=r.oe||r.o||[]; q.xm=r.e||''; q.xe=r.ee||''; }
      else { q.qe=r.q||''; q.qm=r.qmr||''; q.oe=r.o||[]; q.om=r.omr||r.o||[]; q.xe=r.ee||r.e||''; q.xm=r.emr||(r.ee&&r.e!==r.ee?r.e:''); }
      q.a=r.a; q.sub=r.sub||subName(subs[r.st]);
    }
    if(typeof q.a!=='number') return;
    q.topicName=(i_meta&&(i_meta.nameEn||i_meta.titleEn||i_meta.name))||slug;
    out.push(q);
  });
  return out;
}
function loadBank(){
  if(bankPromise) return bankPromise;
  bankPromise=(async function(){
    var topics=[];
    if(TALATHI){
      var html=await getText(base+'question-bank.html');
      var m=html.match(/<script type="application\/json" id="qdata">([\s\S]*?)<\/script>/);
      var days=m?JSON.parse(m[1]):[];
      days.forEach(function(d){
        (d.q||[]).forEach(function(r,i){
          var id=d.d+'-'+(i+1);
          bank['p:'+id]={id:id,topic:d.c||d.s||'',topicName:d.c||d.s||'',sub:d.t||'',qm:r[0],qe:r[1],om:[r[2],r[4],r[6],r[8]],oe:[r[3],r[5],r[7],r[9]],a:r[10],xe:r[11]||'',xm:r[12]||''};
        });
      });
    }else{
      var man=null;
      try{ man=await getJSON(base+'data/manifest.json'); }catch(e){ try{ man=await getJSON(base+'data/index.json'); }catch(e2){} }
      if(man&&man.topics) topics=man.topics;
      else {
        var ph=await getText(base+'practice.html');
        var tm=ph.match(/"topics":\s*(\[[\s\S]*?\])\s*\}/);
        if(tm){ try{ topics=JSON.parse(tm[1]); }catch(e){} }
        if(!topics.length) topics=['technical','gk','reasoning-arithmetic','marathi','english'].map(function(s){return {slug:s};});
      }
      window.__memTopics=topics;
      await Promise.all(topics.map(function(t){
        var slug=t.slug||t.id;
        var f=t.file||slug; if(!/\.json$/.test(f)) f+='.json';
        f=f.replace(/^\.?\/?data\//,'');
        return getJSON(base+'data/'+f).then(function(d){ t=Object.assign({slug:slug},t,{slug:slug}); return d; }).then(function(d){
          normPractice(t.slug||t.id,d,t).forEach(function(q){ bank['p:'+q.id]=q; });
        }).catch(function(){});
      }));
    }
    return bank;
  })();
  return bankPromise;
}
var extraLoaded={};
async function loadModel(){
  if(extraLoaded.m) return; extraLoaded.m=true;
  var papers=null;
  try{
    var html=await getText(base+'model-papers.html');
    var m=html.match(/<script id="qb-data" type="application\/json">([\s\S]*?)<\/script>/);
    if(m){
      var d=JSON.parse(m[1]);
      (d.p||[]).forEach(function(paper,pi){
        paper.forEach(function(q,qi){
          var opts=q[2]||[];
          bank['m:'+pi+':'+qi]={id:'m'+pi+':'+qi,topic:'model',topicName:'Model paper '+(pi+1),sub:'',
            qm:q[0],qe:q[1],om:opts.map(function(o){return Array.isArray(o)?o[0]:o;}),oe:opts.map(function(o){return Array.isArray(o)?o[1]:o;}),
            a:q[3],xe:q[4]||'',xm:''};
        });
      });
      return;
    }
  }catch(e){}
  try{ papers=await getJSON(base+'data/model-papers.json'); }catch(e){ return; }
  var list=Array.isArray(papers)?papers:(papers.papers||papers.p||[]);
  list.forEach(function(p){
    (p.questions||[]).forEach(function(q){
      if(!q.id) return;
      bank['m:'+q.id]={id:q.id,topic:'model',topicName:p.title||'Model paper',sub:q.sub||q.sec||'',qm:q.qmr||'',qe:q.qen||q.q||'',om:q.omr||q.oen||q.o||[],oe:q.oen||q.o||q.omr||[],a:q.a,xe:q.een||q.e||'',xm:q.emr||''};
    });
  });
}
async function loadPyq(){
  if(extraLoaded.y) return; extraLoaded.y=true;
  var dirp=TALATHI?base+'talathi-pyq/data/':base+'data/pyq/';
  var files=[];
  try{ var man=await getJSON(dirp+'manifest.json'); files=(man.papers||man||[]).map(function(p){return p.file;}).filter(Boolean);}catch(e){}
  await Promise.all(files.map(function(f){
    return getJSON(dirp+f).then(function(d){
      (d.questions||[]).forEach(function(q){
        if(q.cancelled) return;
        bank['y:'+f+':'+q.qno]={id:f+':'+q.qno,topic:'pyq',topicName:'Previous paper',sub:q.section||'',qm:q.qmr||'',qe:q.q||q.qen||'',om:q.omr||q.o||[],oe:q.o||q.omr||[],a:q.a,acc:q.aAll,xe:q.explanation||q.een||'',xm:q.emr||''};
      });
    }).catch(function(){});
  }));
}
async function ensureFor(ids){
  await loadBank();
  if(ids.some(function(i){return i.indexOf('m:')===0;})) await loadModel();
  if(ids.some(function(i){return i.indexOf('y:')===0;})) await loadPyq();
}

/* ---------- recording answers on quiz pages ---------- */
function listEl(){return document.getElementById('qlist')||document.getElementById('list')||document.getElementById('qList');}
function isCard(c){return c&&c.nodeType===1&&(c.tagName==='ARTICLE'||(c.matches('.qcard,.q,.card')&&!!c.querySelector('.opts,.options')));}
function cardOf(el){var l=listEl(); if(!l) return null; var c=el; while(c&&c.parentElement!==l) c=c.parentElement; return c&&isCard(c)?c:null;}
function studyMode(){
  return !!document.querySelector('#modeStudy[aria-pressed="true"],#mStudy[aria-pressed="true"],#btnStudy[aria-pressed="true"],[data-mode="study"][aria-pressed="true"]');
}
function pageKind(){
  if(/model-papers/.test(file)) return 'model';
  if(/pyq/.test(file) || dir==='talathi-pyq') return 'pyq';
  return 'practice';
}
function qidOf(card){
  var o=card.querySelector('.opt[data-q],.opt[data-qid]');
  var kind=pageKind();
  if(kind==='practice'){
    var id=o&&(o.getAttribute('data-q')||o.getAttribute('data-qid'));
    if(!id && card.id && /^q-/.test(card.id)) id=card.id.slice(2);
    return id?'p:'+id:null;
  }
  if(kind==='pyq'){
    var qno=o&&o.getAttribute('data-q');
    if(!qno && card.id) qno=card.id.replace(/^q-/,'');
    var sel=document.getElementById('paperSelect');
    var pf=sel?sel.value:'';
    if(sel && sel.selectedIndex>=0 && !/\.json$/.test(pf)) pf=pf;
    return qno?'y:'+pf+':'+qno:null;
  }
  if(o && o.getAttribute('data-qid')) return 'm:'+o.getAttribute('data-qid');
  var idx=card.getAttribute('data-i');
  var pb=document.querySelector('#papers [data-paper][aria-pressed="true"], #paperBtns [data-paper][aria-pressed="true"]');
  var paper=pb?pb.getAttribute('data-paper'):'0';
  return idx!=null?'m:'+paper+':'+idx:null;
}
function judge(card){
  var opts=Array.prototype.slice.call(card.querySelectorAll('.opt'));
  if(!opts.length) return null;
  var wrong=card.classList.contains('graded-bad')||opts.some(function(o){return o.matches('.wrong,.bad');});
  var chosen=opts.some(function(o){return o.matches('.sel,.chosen');});
  var marked=opts.some(function(o){return o.matches('.correct,.ok');});
  var okCard=card.classList.contains('graded-ok');
  var txt=card.textContent;
  if(/Not attempted/.test(txt) && !wrong && !chosen) return null;
  var answered=wrong||chosen||okCard||marked;
  if(!answered) return null;
  var ci=-1;
  opts.forEach(function(o,i){ if(o.matches('.sel,.chosen,.wrong,.bad')) ci=i; });
  if(ci<0 && !wrong) opts.forEach(function(o,i){ if(o.matches('.correct,.ok')) ci=i; });
  if(ci<0 && okCard) opts.forEach(function(o,i){ if(o.matches('.correct,.ok')) ci=i; });
  if(ci<0) return null;
  return {correct:!wrong, choice:ci};
}
function topicOf(card){
  var t=card.querySelector('.qmeta .tag,.qhead .tag,.meta .chip');
  return t?t.textContent.trim().slice(0,80):'';
}
function scanCard(card){
  if(!card||studyMode())return;
  var j=judge(card); if(!j) return;
  record(qidOf(card),j.correct,j.choice,topicOf(card));
}
function scanAll(){
  var l=listEl(); if(!l||studyMode())return;
  Array.prototype.filter.call(l.children,isCard).forEach(scanCard);
}
if(isQuiz){
  document.addEventListener('click',function(e){
    var t=e.target; if(!t||!t.closest) return;
    if(t.closest('#xv,#mem-player')) return;
    var o=t.closest('.opt');
    if(o){ var c=cardOf(o); if(c) setTimeout(function(){scanCard(c);},120); return; }
    var b=t.closest('button');
    if(b && /submit|result|reveal|check answers|finish/i.test((b.id||'')+' '+b.textContent)) setTimeout(scanAll,250);
  },true);
}

/* ---------- helpers ---------- */
function make(tag,cls,text){var e=document.createElement(tag); if(cls) e.className=cls; if(text!==undefined) e.textContent=text; return e;}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1)); var t=a[i]; a[i]=a[j]; a[j]=t;} return a;}
function interleave(ids){
  var groups={},order=[];
  ids.forEach(function(id){var q=bank[id]; var k=q?((q.topic||'')+'|'+(q.sub||'')):'?'; if(!groups[k]){groups[k]=[]; order.push(k);} groups[k].push(id);});
  var out=[],last=null,run=0;
  while(out.length<ids.length){
    var best=null;
    order.forEach(function(k){ if(!groups[k].length) return; if(k===last && run>=2 && order.some(function(x){return x!==k&&groups[x].length;})) return; if(best===null||groups[k].length>groups[best].length) best=k; });
    if(best===null) break;
    out.push(groups[best].shift());
    if(best===last) run++; else {last=best; run=1;}
  }
  return out;
}
function dueIds(st){
  var t=today();
  return Object.keys(st.items).filter(function(id){return st.items[id].d && st.items[id].d<=t;}).sort(function(a,b){return (st.items[a].d<st.items[b].d)?-1:1;});
}
function mistakeIds(st){return Object.keys(st.items).filter(function(id){return st.items[id].m;});}

/* ---------- player ---------- */
var player=null;
function langPref(){
  var s=document.getElementById('langSel');
  if(s&&s.value) return s.value;
  var b=document.querySelector('[data-lang][aria-pressed="true"]');
  if(b) return b.getAttribute('data-lang');
  return TALATHI||document.documentElement.lang==='mr'?'both':'en';
}
function openPlayer(opts){
  // opts: {title, ids, mode:'quiz'|'cards', mixed}
  closePlayer();
  player=make('div','mem-player'); player.id='mem-player'; player.setAttribute('role','dialog'); player.setAttribute('aria-label',opts.title);
  var top=make('div','mem-top');
  var back=make('button','mem-back','Close'); back.type='button'; back.addEventListener('click',closePlayer);
  var ttl=make('span','mem-title',opts.title);
  var pos=make('span','mem-pos');
  top.append(back,ttl,pos);
  var body=make('div','mem-body');
  player.append(top,body);
  document.body.appendChild(player);
  document.documentElement.classList.add('mem-open');
  var ids=opts.ids, i=0, right=0, answered=0;
  var lang=langPref();
  function textPair(mr,en,cls){
    var h='';
    var hasMr=mr&&en&&String(mr).trim()!==String(en).trim();
    if(lang==='en'||!hasMr){ h+='<div class="mem-en" lang="en">'+esc(en||mr)+'</div>'; }
    else if(lang==='mr'){ h+='<div class="mem-mr" lang="mr">'+esc(mr)+'</div>'; }
    else { h+='<div class="mem-mr" lang="mr">'+esc(mr)+'</div><div class="mem-en sub" lang="en">'+esc(en)+'</div>'; }
    return h;
  }
  function finish(){
    var st=load(); var t=today(); var d=st.days[t]||{answered:0};
    var goal=st.prefs.goal;
    body.innerHTML='<div class="mem-end"><p class="mem-end-h">Session complete.</p><p>You answered '+right+' of '+answered+' correctly.</p>'+
      (goal?'<p class="mem-muted">Today: '+d.answered+' of '+goal+' questions.</p>':'')+
      '</div>';
    var b=make('button','mem-primary','Done'); b.type='button'; b.addEventListener('click',closePlayer); body.firstChild.appendChild(b);
    pos.textContent='';
  }
  function show(){
    if(i>=ids.length){ finish(); return; }
    var id=ids[i], q=bank[id];
    pos.textContent=(i+1)+' / '+ids.length;
    if(!q){ i++; show(); return; }
    var n=Math.max(q.om.length,q.oe.length);
    var order=[]; for(var k=0;k<n;k++) order.push(k);
    var allText=order.map(function(k){return (q.om[k]||'')+' '+(q.oe[k]||'');}).join(' ');
    if(!/all of the above|वरीलपैकी सर्व|both|दोन्ही|none|एकही नाही|वरीलपैकी/i.test(allText)) shuffle(order);
    var h='<div class="mem-q">'+textPair(q.qm,q.qe)+'</div>';
    if(opts.mode==='cards'){
      h+='<div class="mem-actions"><button type="button" class="mem-primary" data-show>Show answer</button></div><div class="mem-reveal" hidden></div>';
    }else{
      h+='<div class="mem-opts">'+order.map(function(k){return '<button type="button" class="mem-opt" data-k="'+k+'"><span class="k">'+'ABCD'[k]+'</span><span class="t">'+textPair(q.om[k],q.oe[k])+'</span></button>';}).join('')+'</div><div class="mem-fb" hidden></div>';
    }
    body.innerHTML=h;
    body.scrollTop=0;
  }
  function feedback(k){
    var id=ids[i], q=bank[id];
    var acc=(q.acc&&q.acc.length)?q.acc:[q.a];
    var correct=acc.indexOf(k)>=0;
    record(id,correct,k,q.sub||q.topicName||'');
    answered++; if(correct) right++;
    Array.prototype.forEach.call(body.querySelectorAll('.mem-opt'),function(b){
      var kk=+b.getAttribute('data-k'); b.disabled=true;
      if(acc.indexOf(kk)>=0) b.classList.add('is-correct');
      else if(kk===k) b.classList.add('is-wrong');
    });
    var fb=body.querySelector('.mem-fb');
    var ex=(lang==='mr'?(q.xm||q.xe):(q.xe||q.xm))||'';
    fb.hidden=false;
    fb.innerHTML='<p class="mem-verdict'+(correct?' ok':'')+'">'+(correct?'Correct. ':'Correct answer: '+'ABCD'[q.a]+'. ')+'</p>'+(ex?'<div class="mem-expl">'+esc(ex).replace(/\n/g,'<br>')+'</div>':'');
    var nx=make('button','mem-primary',i+1<ids.length?'Next':'Finish'); nx.type='button'; nx.addEventListener('click',function(){i++; show();});
    fb.appendChild(nx);
    nx.focus({preventScroll:true});
  }
  body.addEventListener('click',function(e){
    var b=e.target.closest('button'); if(!b) return;
    if(b.classList.contains('mem-opt')){ feedback(+b.getAttribute('data-k')); return; }
    if(b.hasAttribute('data-show')){
      var q=bank[ids[i]];
      var rv=body.querySelector('.mem-reveal'); rv.hidden=false; b.parentNode.hidden=true;
      var ansIdx=q.a;
      var ex=(lang==='mr'?(q.xm||q.xe):(q.xe||q.xm))||'';
      rv.innerHTML='<p class="mem-verdict ok">Answer: '+'ABCD'[ansIdx]+'</p><div class="mem-q mem-ans">'+textPair(q.om[ansIdx],q.oe[ansIdx])+'</div>'+(ex?'<div class="mem-expl">'+esc(ex).replace(/\n/g,'<br>')+'</div>':'')+
        '<div class="mem-actions"><button type="button" class="mem-secondary" data-again>Again</button><button type="button" class="mem-primary" data-knew>Remembered</button></div>';
      return;
    }
    if(b.hasAttribute('data-again')||b.hasAttribute('data-knew')){
      var ok=b.hasAttribute('data-knew');
      record(ids[i],ok,ok?bank[ids[i]].a:-1,'');
      answered++; if(ok) right++;
      i++; show();
    }
  });
  show();
}
function closePlayer(){
  if(player) player.remove(); player=null;
  document.documentElement.classList.remove('mem-open');
}
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&player) closePlayer(); });

async function startSession(kind){
  var st=load();
  var ids;
  if(kind==='mistakes') ids=mistakeIds(st);
  else if(kind==='mixed'||kind==='cards') ids=null;
  else ids=dueIds(st);
  if(kind==='mixed'||kind==='cards'){
    await loadBank();
    var pool=Object.keys(bank).filter(function(k){return k.indexOf('p:')===0;});
    // prefer due and mistakes, then unseen, then the rest
    var due=dueIds(st).concat(mistakeIds(st));
    var seen=st.items;
    var fresh=pool.filter(function(k){return !seen[k];});
    ids=shuffle(due.filter(function(k){return bank[k];})).concat(shuffle(fresh)).concat(shuffle(pool.filter(function(k){return seen[k]&&due.indexOf(k)<0;})));
    ids=ids.filter(function(k,ix){return ids.indexOf(k)===ix;}).slice(0,20);
    ids=interleave(ids);
  }else{
    ids=ids.slice(0,30);
    await ensureFor(ids);
    ids=ids.filter(function(k){return bank[k];});
    ids=interleave(ids);
  }
  var title=kind==='mistakes'?'My mistakes':kind==='mixed'?'Mixed practice':kind==='cards'?'Flashcards':"Today's review";
  if(!ids.length){
    openPlayer({title:title,ids:[],mode:'quiz'});
    return;
  }
  openPlayer({title:title,ids:ids,mode:kind==='cards'?'cards':'quiz'});
}

/* ---------- exam home rows ---------- */
function homeRows(){
  var host=document.querySelector('.xp-cards'); if(!host) return;
  var st=load();
  var due=dueIds(st).length, mis=mistakeIds(st).length;
  var box=document.getElementById('mem-rows')||make('div','mem-rows'); box.id='mem-rows';
  box.innerHTML='';
  function row(label,count,kind,href){
    var a=make(href?'a':'button','mem-row');
    if(href) a.href=href; else { a.type='button'; a.addEventListener('click',function(){startSession(kind);}); }
    a.append(make('span','mem-row-l',label), make('span','mem-row-c',count));
    box.appendChild(a);
  }
  if(due) row("Today's review", due+(due===1?' question':' questions'), 'due');
  if(mis) row('My mistakes', mis+(mis===1?' question':' questions'), 'mistakes');
  row('Mixed practice','', 'mixed');
  host.parentNode.insertBefore(box, host.nextSibling);
}

/* ---------- planner: goal, mastery, flashcards ---------- */
function topicName(slug){
  var ts=window.__memTopics||[];
  for(var i=0;i<ts.length;i++) if((ts[i].slug||ts[i].id)===slug) return ts[i].nameEn||ts[i].titleEn||ts[i].title||ts[i].name||slug;
  return slug;
}
async function plannerBits(){
  var main=document.querySelector('main'); if(!main) return;
  await loadBank();
  var st=load();
  var sec=make('section','mem-plan'); sec.id='mem-plan';
  var t=today();
  var h='';
  var goal=st.prefs.goal;
  if(goal){
    var d=st.days[t]||{answered:0};
    h+='<p class="mem-goal">Today: '+Math.min(d.answered,goal)+' of '+goal+' questions</p>';
  }
  // days this week (Monday start) where goal met
  var now=new Date(t+'T00:00:00Z'); var dow=(now.getUTCDay()+6)%7;
  var met=0;
  for(var k=0;k<=dow;k++){ var dd=st.days[addDays(t,-k)]; if(dd && goal && dd.answered>=goal) met++; }
  if(goal) h+='<p class="mem-muted">Goal met on '+met+(met===1?' day':' days')+' this week.</p>';
  // mastery by topic
  var totals={},answered={},conf={};
  Object.keys(bank).forEach(function(id){ if(id.indexOf('p:')!==0) return; var tp=bank[id].topic||''; totals[tp]=(totals[tp]||0)+1; });
  Object.keys(st.items).forEach(function(id){
    if(id.indexOf('p:')!==0||!bank[id]) return;
    var tp=bank[id].topic||''; var it=st.items[id];
    answered[tp]=(answered[tp]||0)+1;
    if(it.ok && (it.od||[]).length>=2) conf[tp]=(conf[tp]||0)+1;
  });
  var keys=Object.keys(totals);
  if(TALATHI){ keys.forEach(function(){}); }
  if(keys.length){
    h+='<h2 class="mem-h">Topic mastery</h2><ul class="mem-mastery">';
    keys.forEach(function(tp){
      var name=TALATHI?tp:topicName(tp);
      var ready=(answered[tp]||0)>=5;
      var pct=ready?Math.round((conf[tp]||0)/totals[tp]*100):0;
      h+='<li><span class="mem-t">'+esc(name)+'</span><span class="mem-bar" role="img" aria-label="Mastery'+(ready?': '+pct+'%':'')+'"><span style="width:'+pct+'%"></span></span></li>';
    });
    h+='</ul>';
  }
  h+='<div class="mem-plan-links"><button type="button" class="mem-row" data-kind="due"><span class="mem-row-l">Today\'s review</span><span class="mem-row-c">'+dueIds(st).length+'</span></button>'+
     '<button type="button" class="mem-row" data-kind="mistakes"><span class="mem-row-l">My mistakes</span><span class="mem-row-c">'+mistakeIds(st).length+'</span></button>'+
     '<button type="button" class="mem-row" data-kind="cards"><span class="mem-row-l">Flashcards</span><span class="mem-row-c"></span></button></div>';
  sec.innerHTML=h;
  sec.addEventListener('click',function(e){ var b=e.target.closest('[data-kind]'); if(b) startSession(b.getAttribute('data-kind')); });
  main.appendChild(sec);
}

/* ---------- calm look: settings sheet ---------- */
var EMOJI=/[\p{Extended_Pictographic}\uFE0F\u200D]/gu;
function stripEmoji(root){
  var w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT), n, list=[];
  while((n=w.nextNode())) list.push(n);
  list.forEach(function(t){
    var p=t.parentElement; if(!p) return;
    if(p.closest('.qtext,.qt,.qmr,.qen,.opts,.expl,.explanation,.mem-player,#xv,article')) return;
    if(EMOJI.test(t.nodeValue)){ t.nodeValue=t.nodeValue.replace(EMOJI,'').replace(/^\s+/,''); }
    EMOJI.lastIndex=0;
  });
}
var sheet=null, setBtn=null, movedNodes=[];
function isExamMode(){
  return !!document.querySelector('#chkExam[aria-pressed="true"],#cExam[aria-pressed="true"]') || page==='daily';
}
function buildSettings(){
  if(sheet) return;
  sheet=make('div','calm-sheet'); sheet.id='calm-sheet'; sheet.hidden=true; sheet.setAttribute('role','dialog'); sheet.setAttribute('aria-modal','true'); sheet.setAttribute('aria-label','Settings');
  var head=make('div','calm-sheet-head');
  head.append(make('strong',null,'Settings'));
  var done=make('button','calm-done','Done'); done.type='button'; done.addEventListener('click',closeSettings); head.append(done);
  var body=make('div','calm-sheet-body'); sheet.append(head,body);
  var back=make('div','calm-backdrop'); back.id='calm-backdrop'; back.hidden=true; back.addEventListener('click',closeSettings);
  document.body.append(back,sheet);
  setBtn=make('button','calm-setbtn','Settings'); setBtn.type='button'; setBtn.id='calm-setbtn'; setBtn.setAttribute('aria-controls','calm-sheet'); setBtn.setAttribute('aria-expanded','false');
  setBtn.addEventListener('click',function(){ sheet.hidden?openSettings():closeSettings(); });
  document.body.appendChild(setBtn);
}
function openSettings(){
  sheet.hidden=false; document.getElementById('calm-backdrop').hidden=false; setBtn.setAttribute('aria-expanded','true');
  var f=sheet.querySelector('button,select,input'); if(f) f.focus({preventScroll:true});
}
function closeSettings(){
  if(!sheet) return;
  sheet.hidden=true; document.getElementById('calm-backdrop').hidden=true; setBtn.setAttribute('aria-expanded','false'); setBtn.focus({preventScroll:true});
}
document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&sheet&&!sheet.hidden) closeSettings(); });
function moveControls(){
  if(!sheet||document.documentElement.classList.contains('pm-on')) return;
  var l=listEl(); if(!l) return;
  var body=sheet.querySelector('.calm-sheet-body');
  // elements that come before the question list, outside it
  var all=Array.prototype.slice.call(document.body.querySelectorAll('header.top,.sticky,#stickyBar,.scorebar,main > .grid2,main > details,main > .filters,.controls,.toolbar,#qp-tools,.es-top,.es-tabs,.es-crumb,.navlinks,.sample-strip,main > .papers,#papers,#paperBtns'));
  all.forEach(function(el){
    if(el.contains(l)||body.contains(el)||el.closest('#calm-sheet,#pm-panel,#pm-root,.modal')) return;
    if(l.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING) return;
    if(movedNodes.indexOf(el)>=0) return;
    body.appendChild(el); movedNodes.push(el);
  });
  var qt=document.getElementById('qp-tools');
  if(qt && !body.contains(qt)){ body.appendChild(qt); }
  // paper tabs and timers may sit in main before list
  Array.prototype.slice.call(document.querySelectorAll('main .papers, main #timerBox')).forEach(function(el){
    if(el.contains(l)||body.contains(el)||movedNodes.indexOf(el)>=0) return;
    if(l.compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING) return;
    body.appendChild(el); movedNodes.push(el);
  });
}
function renameControls(){
  var c=document.getElementById('pm-controls');
  if(c && !document.documentElement.classList.contains('pm-on')) return;
  if(c && c.textContent==='Controls') c.textContent='Settings';
  var h=document.querySelector('#pm-panel-head strong');
  if(h){ var s=h; if(s.childNodes.length && s.firstChild.nodeType===3 && s.firstChild.nodeValue.trim()==='Controls') s.firstChild.nodeValue='Settings'; }
  var p=document.getElementById('pm-panel'); if(p) p.setAttribute('aria-label','Settings');
}
function addSettingsExtras(){
  var host=null;
  if(document.documentElement.classList.contains('pm-on')) host=document.querySelector('#pm-panel-body');
  else if(sheet) host=sheet.querySelector('.calm-sheet-body');
  if(!host||host.querySelector('.calm-extra')) return;
  var box=make('div','calm-extra');
  var st=load();
  var lab=make('label','calm-switch');
  var cb=make('input'); cb.type='checkbox'; cb.checked=!!st.prefs.practiceTimer;
  cb.addEventListener('change',function(){ update(function(s){s.prefs.practiceTimer=cb.checked;}); applyTimerScore(); });
  lab.append(cb, document.createTextNode(' Show timer in practice'));
  var g=make('label','calm-switch');
  var sel=make('select');
  [['0','Off'],['5','5'],['10','10'],['20','20'],['30','30']].forEach(function(o){var op=make('option',null,o[1]); op.value=o[0]; sel.appendChild(op);});
  sel.value=String(st.prefs.goal==null?10:st.prefs.goal);
  sel.addEventListener('change',function(){ update(function(s){s.prefs.goal=+sel.value;}); });
  g.append(document.createTextNode('Daily goal '), sel);
  box.append(lab,g);
  host.appendChild(box);
}
function applyTimerScore(){
  if(TALATHI) return;
  var st=load();
  var examMode=isExamMode();
  var showTimer=examMode||!!st.prefs.practiceTimer;
  document.documentElement.classList.toggle('calm-hide-timer',!showTimer);
  document.documentElement.classList.toggle('calm-hide-score',!examMode);
}
function calmTick(){
  if(TALATHI) return;
  var pm=document.documentElement.classList.contains('pm-on');
  if(isQuiz){
    buildSettings();
    if(!pm) moveControls();
    setBtn.hidden=pm;
  if(pm){
    var qt=document.getElementById('qp-tools'), pb=document.querySelector('#pm-panel-body');
    if(qt&&pb&&qt.parentNode!==pb) pb.appendChild(qt);
  }
    renameControls();
    addSettingsExtras();
  }
  applyTimerScore();
  stripEmoji(document.body);
}

/* ---------- init ---------- */
function addCss(){
  if(TALATHI||document.getElementById('calm-css')) return;
  var l=document.createElement('link'); l.rel='stylesheet'; l.id='calm-css';
  var ref=document.querySelector('script[src*="memory.js"]');
  l.href=(ref?ref.src.replace(/memory\.js.*$/,''):base+'assets/')+'memory.css?v=1';
  document.head.appendChild(l);
}
function init(){
  if(!TALATHI){ document.documentElement.classList.add('calm'); addCss(); }
  if(page==='home') homeRows();
  if(page==='planner') plannerBits();
  if(isQuiz){
    var mo=new MutationObserver(function(){ clearTimeout(mo.t); mo.t=setTimeout(function(){ calmTick(); },120); });
    mo.observe(document.body,{childList:true,subtree:true});
    document.addEventListener('click',function(){ setTimeout(calmTick,150); },true);
  }
  calmTick();
  var mem=new URLSearchParams(location.search).get('mem');
  if(mem && /^(due|review|mistakes|mixed|cards)$/.test(mem)) startSession(mem==='review'?'due':mem);
}
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',function(){setTimeout(init,400);}); else setTimeout(init,400);
window.examLearn={load:load, record:record, start:startSession};
})();
