(function(){
"use strict";
if(window.__qpLoaded)return;window.__qpLoaded=true;
var LAYOUT_KEY='exam_quiz_layout';
var mq=window.matchMedia('(max-width:600px)');
var tools=null,layoutBox=null,reviewBox=null,reviewBtns={},reviewNote=null,ownReview='all';
var attempts={};try{attempts=JSON.parse(sessionStorage.getItem('qp_attempts_'+location.pathname)||'{}')||{};}catch(e){attempts={};}

function $(id){return document.getElementById(id);}
function make(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function btn(cls,text,fn){var b=make('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;}
function getList(){return $('qlist')||$('list')||$('qList');}
function isCard(c){return c&&c.nodeType===1&&(c.tagName==='ARTICLE'||(c.matches('.qcard,.q,.card')&&!!c.querySelector('.opts,.options')));}
function allCards(){var l=getList();if(!l)return [];return Array.prototype.filter.call(l.children,isCard);}
function layoutPref(){try{var v=localStorage.getItem(LAYOUT_KEY);return v==='one'||v==='all'?v:'';}catch(e){return '';}}
function currentLayout(){var v=layoutPref();return v?v:(mq.matches?'one':'all');}
function inFrame(){try{return window.self!==window.top;}catch(e){return true;}}

/* ---------- attempt tracking (pages keep answers in closures, so remember picks per tab) ---------- */
function cardOf(el){var l=getList();if(!l)return null;var c=el;while(c&&c.parentElement!==l)c=c.parentElement;return c&&isCard(c)?c:null;}
function qtext(card){var q=card.querySelector('.qtext,.qt,.qmr,.qen,p');return (q?q.textContent:card.textContent).replace(/\s+/g,' ').trim().slice(0,160);}
function ckey(card){var o=card.querySelector('.opt[data-qid],.opt[data-q]');if(o)return 'k:'+(o.getAttribute('data-qid')||o.getAttribute('data-q'));if(card.id)return 'id:'+card.id;return 't:'+qtext(card);}
function saveAttempts(){try{sessionStorage.setItem('qp_attempts_'+location.pathname,JSON.stringify(attempts));}catch(e){}}
document.addEventListener('click',function(e){
 var t=e.target;if(!t||!t.closest)return;
 if(t.closest('#xv'))return;
 var o=t.closest('.opt');
 if(o){
   var card=cardOf(o);if(!card||o.disabled)return;
   var os=Array.prototype.indexOf.call(card.querySelectorAll('.opt'),o);
   var k=ckey(card);
   setTimeout(function(){
     var opts=card.querySelectorAll('.opt');
     var picked=Array.prototype.some.call(opts,function(x){return x.matches('.sel,.chosen,.wrong,.bad');})||
       Array.prototype.some.call(opts,function(x){return x.matches('.correct,.ok');})&&!studyMode();
     if(attempts[k]===os&&!picked&&!card.matches('.graded-ok,.graded-bad'))delete attempts[k];
     else attempts[k]=os;
     saveAttempts();
     if(ownReview!=='all')applyOwnReview();
   },60);
   return;
 }
 var r=t.closest('button');
 if(r&&/reset|clear all/i.test((r.id||'')+' '+r.textContent)){setTimeout(function(){ if(confirmUsed){attempts={};saveAttempts();} },50);}
},true);
var confirmUsed=true;
var nativeConfirm=window.confirm;
window.confirm=function(){var v=nativeConfirm.apply(window,arguments);confirmUsed=v;return v;};

function studyMode(){
 var b=document.querySelector('#modeStudy[aria-pressed="true"],#mStudy[aria-pressed="true"],#btnStudy[aria-pressed="true"]');
 return !!b;
}
function status(card){
 if(window.qpBank&&window.qpBank.status){
   var saved=window.qpBank.status(card);
   if(saved)return saved;
 }
 var opts=card.querySelectorAll('.opt');
 var wrong=card.matches('.graded-bad')||!!card.querySelector('.opt.wrong,.opt.bad');
 var answered=wrong||card.matches('.graded-ok')||!!card.querySelector('.opt.sel,.opt.chosen');
 var k=ckey(card);
 if(!answered&&attempts[k]!=null)answered=true;
 var correctMark=!!card.querySelector('.opt.correct,.opt.ok');
 return {answered:answered,wrong:wrong,correct:answered&&!wrong&&correctMark};
}

/* ---------- toolbar: layout switch, review, exam view ---------- */
function buildTools(){
 tools=make('div','qp-tools');tools.id='qp-tools';
 layoutBox=make('div','qp-seg qp-layout');layoutBox.setAttribute('role','group');layoutBox.setAttribute('aria-label','Layout');
 [['one','One per screen'],['all','All on one page']].forEach(function(p){
   var b=btn('qp-segbtn',p[1],function(){setLayout(p[0]);});
   b.setAttribute('data-layout',p[0]);layoutBox.appendChild(b);
 });
 tools.appendChild(layoutBox);
 reviewBox=make('div','qp-seg qp-review');reviewBox.setAttribute('role','group');reviewBox.setAttribute('aria-label','Review');
 reviewBox.appendChild(make('span','qp-lbl','Review:'));
 [['all','All'],['wrong','Wrong Only'],['unatt','Unattempted Only']].forEach(function(p){
   var b=btn('qp-segbtn',p[1],function(){setReview(p[0]);});
   b.setAttribute('data-qp-review',p[0]);reviewBtns[p[0]]=b;reviewBox.appendChild(b);
 });
 tools.appendChild(reviewBox);
 reviewNote=make('span','qp-note');reviewNote.hidden=true;tools.appendChild(reviewNote);
 tools.appendChild(btn('qp-exam','Exam view',openExam));
}
function nativeReviewButtons(){return document.querySelectorAll('[data-review]');}
function nativeReview(){var b=document.querySelector('[data-review].on,[data-review][aria-pressed="true"]');return b?b.getAttribute('data-review'):'all';}
function setReview(v){
 var nb=document.querySelector('[data-review="'+v+'"]');
 if(nb){nb.click();}
 else{
 ownReview=v;
 if(window.qpBank&&window.qpBank.review){
   window.qpBank.review.set(v);
   window.dispatchEvent(new CustomEvent('qp-review-start'));
 }
 applyOwnReview();
}
 setTimeout(syncTools,30);
}
function applyOwnReview(){
 var cs=allCards(),shown=0;
 var integrated=!!(window.qpBank&&window.qpBank.review);
 cs.forEach(function(c){
   var st=status(c),hide=false;
   if(!integrated){
     if(ownReview==='wrong')hide=!st.wrong;
     else if(ownReview==='unatt')hide=st.answered;
   }
   if(c.classList.contains('qp-hide')!==hide)c.classList.toggle('qp-hide',hide);
   if(!hide)shown++;
 });
 var l=getList();if(!l)return;
 var msg=l.querySelector('.qp-nomatch');
 if(cs.length&&!shown){
   if(!msg){msg=make('div','qp-nomatch','0 questions match');l.appendChild(msg);}
 }else if(msg)msg.remove();
 var one=document.documentElement.classList.contains('pm-on');
 if(one){window.dispatchEvent(new Event('qp-refresh'));}
}
function syncTools(){
 if(!tools)return;
 var lay=currentLayout();
 Array.prototype.forEach.call(layoutBox.children,function(b){b.setAttribute('aria-pressed',b.getAttribute('data-layout')===lay?'true':'false');});
 var rv=nativeReviewButtons().length?nativeReview():ownReview;
 Object.keys(reviewBtns).forEach(function(k){reviewBtns[k].setAttribute('aria-pressed',k===rv?'true':'false');});
 tools.hidden=allCards().length===0&&!(window.qpBank&&window.qpBank.review&&ownReview!=='all');
 placeTools();
}
function setLayout(v){
 try{localStorage.setItem(LAYOUT_KEY,v);}catch(e){}
 window.dispatchEvent(new Event('qp-layout'));
 setTimeout(syncTools,50);
}
function placeTools(){
 if(!tools)return;
 // Calm pages keep these controls inside the Settings sheet.
 if(document.documentElement.classList.contains('calm')&&tools.closest('#pm-panel,#calm-sheet'))return;
 var root=$('pm-root');
 if(root){
   var bar=$('pm-bar');
   if(tools.parentNode!==root||tools.previousElementSibling!==bar)root.insertBefore(tools,bar.nextSibling);
   return;
 }
 var l=getList();if(!l)return;
 if(tools.nextElementSibling!==l||tools.parentNode!==l.parentNode)l.parentNode.insertBefore(tools,l);
}
function setLayout_unused(){}

/* ---------- exam type ---------- */
function examKind(){
 var p=location.pathname;
 if(/\/(zp-saral-seva|gpat|mht-cet|mba-cet|nursing-cet|bed-cet|law-cet)\//.test(p))return 'cbt';
 return 'omr';
}

/* ---------- exam view ---------- */
var xv=null,XV=null;
function pageButtons(){
 return {prev:$('pgPrev')||$('pPrev')||$('prevPage'),next:$('pgNext')||$('pNext')||$('nextPage')};
}
function usable(b){return !!b&&!b.disabled&&b.getAttribute('aria-disabled')!=='true';}
function wait(ms){return new Promise(function(r){setTimeout(r,ms);});}
function clickMode(doc,study){
 var re=study?/Study Mode|Show Answers|^\W*Study$/i:/Practice Mode|Answers Hidden|Hide Answers|^\W*Exam Mode$/i;
 var bs=doc.querySelectorAll('button');
 for(var i=0;i<bs.length;i++){if(re.test(bs[i].textContent)){bs[i].click();return true;}}
 return false;
}
function frameCards(doc){var l=doc.getElementById('qlist')||doc.getElementById('list')||doc.getElementById('qList');if(!l)return [];return Array.prototype.filter.call(l.children,isCard);}
function extract(card,n){
 var opts=Array.prototype.map.call(card.querySelectorAll('.opt'),function(o){
   var c=o.cloneNode(true);
   Array.prototype.forEach.call(c.querySelectorAll('.k,.mk,.mark,strong'),function(x){ if(x.classList.contains('k')||x.classList.contains('mk')||x.classList.contains('mark')||/^[✓✗●]$/.test(x.textContent.trim()))x.remove(); });
   return c.innerHTML.replace(/\s*[✓✗]\s*/g,' ').trim();
 });
 var clone=card.cloneNode(true);
 Array.prototype.forEach.call(clone.querySelectorAll('.opts,.options,.expl,.explanation,.keynote,.verdict,.meta,.qmeta,.qhead'),function(x){x.remove();});
 var chips=Array.prototype.map.call(card.querySelectorAll('.meta .chip,.qmeta .tag,.qhead .chip,.meta .tag,.qmeta .chip'),function(x){return x.textContent.trim();});
 var sec=chips.filter(function(t){return t&&!/^(Paper \d+|Answer:.*|✓.*|✗.*|Answered|★.*|Cl \d+|Easy|Medium|Hard|EASY|MEDIUM|HARD|PYQ-style|direct|statement|High probability|Concept|Current Affairs)$/i.test(t);})[0]||'';
 var o0=card.querySelector('.opt');
 var key=o0?(o0.getAttribute('data-qid')||o0.getAttribute('data-q')):null;
 return {n:n,html:clone.innerHTML,opts:opts,sec:sec,key:key||card.id||('t:'+clone.textContent.replace(/\s+/g,' ').trim().slice(0,160)),ans:-1,correct:-1,visited:false,marked:false,saved:false};
}
async function collect(){
 var snap={};try{for(var si=0;si<localStorage.length;si++){var sk=localStorage.key(si);snap[sk]=localStorage.getItem(sk);}}catch(e){}
 var f=document.createElement('iframe');
 f.setAttribute('aria-hidden','true');f.tabIndex=-1;
 f.style.cssText='position:fixed;left:-10000px;top:0;width:1100px;height:900px;border:0;visibility:hidden';
 f.src=location.href;
 document.body.appendChild(f);
 try{
  await new Promise(function(res){f.onload=res;setTimeout(res,8000);});
  await wait(900);
  var doc=f.contentDocument,win=f.contentWindow;
  var out=[],seen={};
  function grab(){
    frameCards(doc).forEach(function(c){
      var q=extract(c,out.length+1);
      var sig=q.key+'|'+q.html.length;
      if(seen[sig])return;seen[sig]=1;out.push(q);
    });
  }
  function pb(){return {prev:doc.getElementById('pgPrev')||doc.getElementById('pPrev')||doc.getElementById('prevPage'),next:doc.getElementById('pgNext')||doc.getElementById('pNext')||doc.getElementById('nextPage')};}
  var p=pb(),guard=0;
  while(usable(p.prev)&&guard++<200){p.prev.click();await wait(120);p=pb();}
  grab();guard=0;
  while(usable(p.next)&&guard++<200){p.next.click();await wait(120);p=pb();grab();}
  // Answer key: show answers in study mode where the page has it.
  var before=frameCards(doc).map(function(c){return !!c.querySelector('.opt.correct,.opt.ok,.opt.study-hi,.opt.ans-hint');});
  clickMode(doc,true);await wait(300);
  p=pb();guard=0;while(usable(p.prev)&&guard++<200){p.prev.click();await wait(100);p=pb();}
  var keys={},found=0;
  function readKeys(){
    frameCards(doc).forEach(function(c){
      var q=extract(c,0),os=c.querySelectorAll('.opt');
      for(var i=0;i<os.length;i++){if(os[i].matches('.correct,.ok,.study-hi,.ans-hint')){keys[q.key]=i;found++;break;}}
    });
  }
  readKeys();
  guard=0;p=pb();
  while(usable(p.next)&&guard++<200){p.next.click();await wait(100);p=pb();readKeys();}
  if(found<out.length){
    // Exam-style papers reveal the key only after Submit.
    clickMode(doc,false);await wait(200);
    p=pb();guard=0;while(usable(p.prev)&&guard++<200){p.prev.click();await wait(100);p=pb();}
    guard=0;
    for(;;){
      frameCards(doc).forEach(function(c){var os=c.querySelectorAll('.opt');if(os.length&&!os[0].disabled)os[0].click();});
      p=pb();if(!usable(p.next)||guard++>200)break;p.next.click();await wait(100);p=pb();
    }
    var sb=doc.getElementById('btnSubmit')||doc.getElementById('bSub')||doc.getElementById('submitBtn');
    if(sb){sb.click();await wait(400);
      var ok=Array.prototype.filter.call(doc.querySelectorAll('.modal button,[role="dialog"] button'),function(b){return /submit|yes|ok|confirm/i.test(b.textContent);})[0];
      if(ok&&ok.offsetParent){ok.click();await wait(300);}
    }
    p=pb();guard=0;while(usable(p.prev)&&guard++<200){p.prev.click();await wait(100);p=pb();}
    readKeys();guard=0;
    while(usable(p.next)&&guard++<200){p.next.click();await wait(100);p=pb();readKeys();}
  }
  out.forEach(function(q){if(keys[q.key]!=null)q.correct=keys[q.key];});
  return out;
 } finally {
  f.remove();
  try{
   var now=[];for(var ni=0;ni<localStorage.length;ni++)now.push(localStorage.key(ni));
   now.forEach(function(k){if(!(k in snap))localStorage.removeItem(k);});
   Object.keys(snap).forEach(function(k){if(localStorage.getItem(k)!==snap[k])localStorage.setItem(k,snap[k]);});
  }catch(e){}
 }
}
function marking(){
 var t=document.body.textContent;
 var negSel=$('negSel');
 if(negSel)return negSel.value==='mpsc'?0.25:0;
 var pressed=Array.prototype.filter.call(document.querySelectorAll('button[aria-pressed="true"]'),function(b){return /MPSC\s*[−-]\s*¼/.test(b.textContent);});
 if(pressed.length)return 0.25;
 if(/\/pyq\.html|talathi-pyq/.test(location.pathname))return 0;
 if(/no negative|no −ve|no -ve/i.test(t))return 0;
 var m=t.match(/[−-]\s*(¼|0\.25|1\/4)/);return m?0.25:0;
}
function timerSeconds(){
 var el=$('timerDisp')||$('tDisp');
 if(el){var m=el.textContent.match(/(\d+):(\d+)/);if(m){var s=(+m[1])*60+(+m[2]);if(s>0)return s;}}
 return 0;
}
function fmt(s){s=Math.max(0,s);var h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;function z(n){return (n<10?'0':'')+n;}return (h?h+':':'')+z(m)+':'+z(x);}

window.qpFirstSection=function(chips){
 return (chips.filter(function(t){return t&&!/^(Paper \d+|Answer:.*|✓.*|✗.*|Answered|★.*|Cl \d+|Easy|Medium|Hard|EASY|MEDIUM|HARD|PYQ-style|direct|statement|High probability|Concept|Current Affairs)$/i.test(String(t).trim());})[0]||'').toString().trim();
};
function collectDirect(){
 if(!window.qpBank||!window.qpBank.exam)return null;
 var seen={};
 return window.qpBank.exam().filter(function(e){
   if(seen['k'+e.key])return false;seen['k'+e.key]=1;return true;
 }).map(function(e,i){
   var q={n:i+1,sec:String(e.sec||''),key:e.key,ans:-1,correct:typeof e.correct==='number'?e.correct:-1,visited:false,marked:false,saved:false};
   var cached=null;
   function load(){
     if(!cached){
       var t=document.createElement('template');
       t.innerHTML=e.render();
       cached=extract(t.content.firstElementChild,i+1);
     }
     return cached;
   }
   Object.defineProperties(q,{
     html:{enumerable:true,get:function(){return load().html;}},
     opts:{enumerable:true,get:function(){return load().opts;}}
   });
   return q;
 });
}
var examOpening=false;
async function openExam(){
 if(xv||examOpening)return;
 var qs=null;
 try{qs=collectDirect();}catch(e){console.error(e);qs=null;}
 if(!qs||!qs.length){
   examOpening=true;
   var loading=make('div','xv-loading','Loading…');loading.id='xv-loading';document.body.appendChild(loading);
   try{qs=await collect();}catch(e){qs=[];}
   finally{examOpening=false;loading.remove();}
 }
 if(!qs.length){return;}
 var kind=examKind();
 var secs=[];
 var secSel=$('secFilter')||$('secSel');
 if(kind==='cbt'&&secSel&&secSel.options.length>2){
   var names=Array.prototype.slice.call(secSel.options,1).map(function(o){return o.textContent.replace(/\s*\(\d+\)\s*$/,'').trim();});
   qs.forEach(function(q){
     var m=names.filter(function(n){return n&&(q.sec===n||q.sec.split(' · ')[0].trim()===n.split(' · ')[0].trim());})[0];
     q.sec=m||q.sec;
   });
   qs.forEach(function(q){if(secs.indexOf(q.sec)<0)secs.push(q.sec);});
   if(secs.length<2)secs=[];
 } else qs.forEach(function(q){q.sec='';});
 var total=timerSeconds();
 XV={qs:qs,kind:kind,secs:secs,cur:0,sec:secs[0]||'',left:total,total:total,timer:null,submitted:false,started:Date.now()};
 buildXV();
}
function buildXV(){
 xv=make('div','xv xv-'+XV.kind);xv.id='xv';xv.setAttribute('role','dialog');xv.setAttribute('aria-label','Exam view');
 var top=make('div','xv-top');
 var title=make('span','xv-title',document.title.split('·')[0].split('|')[0].trim());
 XV.timerEl=make('span','xv-timer');XV.timerEl.hidden=!XV.total;
 var exit=btn('xv-exit','Exit',closeExam);
 top.append(title,XV.timerEl,exit);
 var body=make('div','xv-body');
 var main=make('div','xv-main');
 XV.secbar=make('div','xv-secs');
 XV.secs.forEach(function(s){var b=btn('xv-sec',s,function(){switchSec(s);});b.setAttribute('data-sec',s);XV.secbar.appendChild(b);});
 XV.secbar.hidden=!XV.secs.length;
 XV.qbox=make('div','xv-q');
 var acts=make('div','xv-acts');
 if(XV.kind==='cbt'){
   acts.append(
     btn('xv-btn xv-prev','Previous',function(){go(-1);}),
     btn('xv-btn','Clear Response',clearResp),
     btn('xv-btn xv-mark','Mark for Review & Next',function(){XV.qs[XV.cur].marked=true;XV.qs[XV.cur].saved=XV.pending!=null?true:XV.qs[XV.cur].saved;commit();go(1);}),
     btn('xv-btn xv-save','Save & Next',function(){commit();XV.qs[XV.cur].marked=false;go(1);})
   );
 }else{
   acts.append(
     btn('xv-btn xv-prev','Previous',function(){go(-1);}),
     btn('xv-btn','Clear Response',clearResp),
     btn('xv-btn xv-save','Save & Next',function(){go(1);})
   );
 }
 main.append(XV.secbar,XV.qbox,acts);
 XV.side=make('div','xv-side');
 var sub=btn('xv-btn xv-submit','Submit',showSummary);
 XV.side.appendChild(sub);
 body.append(main,XV.side);
 xv.append(top,body);
 document.body.appendChild(xv);
 document.documentElement.classList.add('xv-open');
 XV.qs[0].visited=true;
 if(XV.kind==='cbt')XV.pending=null;
 renderXV();
 if(XV.total){XV.timer=setInterval(function(){XV.left--;renderTimer();if(XV.left<=0){clearInterval(XV.timer);if(!XV.submitted)finalSubmit();}},1000);}
 renderTimer();
}
function renderTimer(){if(XV&&XV.timerEl)XV.timerEl.textContent=fmt(XV.left);}
function commit(){var q=XV.qs[XV.cur];if(XV.kind==='cbt'&&XV.pending!=null){q.ans=XV.pending;}q.saved=q.ans>=0;}
function clearResp(){var q=XV.qs[XV.cur];q.ans=-1;XV.pending=null;q.saved=false;renderXV();}
function go(d){
 var n=XV.cur+d,qs=XV.qs;
 if(XV.secs.length){
   while(n>=0&&n<qs.length&&qs[n].sec!==XV.sec)n+=d;
 }
 if(n<0||n>=qs.length){renderXV();return;}
 XV.cur=n;XV.pending=null;qs[n].visited=true;renderXV();
}
function switchSec(s){XV.sec=s;var i=XV.qs.findIndex(function(q){return q.sec===s;});if(i>=0){XV.cur=i;XV.qs[i].visited=true;}XV.pending=null;renderXV();}
function jump(i){if(XV.kind==='cbt')commit();XV.cur=i;XV.sec=XV.qs[i].sec;XV.pending=null;XV.qs[i].visited=true;renderXV();}
function pstatus(q,i){
 if(XV.kind==='cbt'){
   if(q.ans>=0&&q.marked)return 'am';
   if(q.marked)return 'mk';
   if(q.ans>=0)return 'an';
   if(q.visited||i===XV.cur)return 'na';
   return 'nv';
 }
 return q.ans>=0?'an':((q.visited||i===XV.cur)?'na':'nv');
}
function renderXV(){
 var q=XV.qs[XV.cur],letters=['A','B','C','D','E'];
 var sel=XV.kind==='cbt'?(XV.pending!=null?XV.pending:q.ans):q.ans;
 var h='<div class="xv-qhead"><span>Question '+(XV.cur+1)+' of '+XV.qs.length+'</span>'+(q.sec?'<span class="xv-chip">'+esc(q.sec)+'</span>':'')+'</div>';
 h+='<div class="xv-qbody">'+q.html+'</div><div class="xv-opts">';
 q.opts.forEach(function(o,i){
   if(XV.kind==='omr'){
     h+='<button type="button" class="xv-opt xv-omr'+(sel===i?' on':'')+'" data-o="'+i+'"><span class="xv-bubble">'+letters[i]+'</span><span class="xv-otext">'+o+'</span></button>';
   }else{
     h+='<label class="xv-opt'+(sel===i?' on':'')+'"><input type="radio" name="xv-opt" data-o="'+i+'"'+(sel===i?' checked':'')+'><span class="xv-k">'+letters[i]+'</span><span class="xv-otext">'+o+'</span></label>';
   }
 });
 h+='</div>';
 XV.qbox.innerHTML=h;
 Array.prototype.forEach.call(XV.qbox.querySelectorAll('[data-o]'),function(el){
   el.addEventListener('click',function(){
     var i=+el.getAttribute('data-o');
     if(XV.kind==='cbt'){XV.pending=i;}else{q.ans=i;q.saved=true;}
     renderXV();
   });
 });
 renderSide();
 Array.prototype.forEach.call(XV.secbar.children,function(b){b.setAttribute('aria-pressed',b.getAttribute('data-sec')===XV.sec?'true':'false');});
 XV.qbox.scrollTop=0;
}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}
function renderSide(){
 var qs=XV.qs,counts={nv:0,na:0,an:0,mk:0,am:0},h='';
 var idx=[];
 qs.forEach(function(q,i){
   if(!XV.secs.length||q.sec===XV.sec){idx.push(i);counts[pstatus(q,i)]++;}
 });
 var size=100,paged=idx.length>200,visible=idx;
 if(paged){
   var position=-1;
   if(XV.paletteCur!==XV.cur||XV.paletteSec!==XV.sec||XV.palettePage==null){
     position=idx.indexOf(XV.cur);
     XV.palettePage=Math.floor(Math.max(0,position)/size);
     XV.paletteCur=XV.cur;XV.paletteSec=XV.sec;
   }
   var pages=Math.ceil(idx.length/size);
   XV.palettePage=Math.max(0,Math.min(XV.palettePage,pages-1));
   visible=idx.slice(XV.palettePage*size,(XV.palettePage+1)*size);
 }
 h+='<div class="xv-grid'+(XV.kind==='omr'?' xv-omrgrid':'')+'">';
 visible.forEach(function(i){var s=pstatus(qs[i],i);h+='<button type="button" class="xv-p xv-'+s+(i===XV.cur?' cur':'')+'" data-go="'+i+'">'+(i+1)+'</button>';});
 h+='</div>';
 var lg='<ul class="xv-legend">';
 if(XV.kind==='cbt'){
   lg+='<li><i class="xv-an"></i>Answered <b>'+counts.an+'</b></li><li><i class="xv-na"></i>Not answered <b>'+counts.na+'</b></li><li><i class="xv-nv"></i>Not visited <b>'+counts.nv+'</b></li><li><i class="xv-mk"></i>Marked for review <b>'+counts.mk+'</b></li><li><i class="xv-am"></i>Answered &amp; marked <b>'+counts.am+'</b></li>';
 }else{
   lg+='<li><i class="xv-an"></i>Answered <b>'+counts.an+'</b></li><li><i class="xv-na"></i>Not answered <b>'+(counts.na+counts.nv)+'</b></li>';
 }
 lg+='</ul>';
 var old=XV.side.querySelector('.xv-pal');if(old)old.remove();
 var pal=make('div','xv-pal');pal.innerHTML=lg+h;
 if(paged){
   var nav=make('div','xv-palnav');
   var pages=Math.ceil(idx.length/size);
   var prev=btn('xv-btn','‹',function(){if(XV.palettePage>0){XV.palettePage--;renderSide();}});
   prev.setAttribute('aria-label','Previous palette questions');prev.disabled=XV.palettePage===0;
   var select=make('select','xv-palselect');select.setAttribute('aria-label','Palette question range');
   var options='';
   for(var k=0;k<pages;k++){
     var a=idx[k*size]+1,z=idx[Math.min(idx.length,(k+1)*size)-1]+1;
     options+='<option value="'+k+'"'+(k===XV.palettePage?' selected':'')+'>'+(a===z?a:a+'–'+z)+'</option>';
   }
   select.innerHTML=options;
   select.addEventListener('change',function(){XV.palettePage=+select.value;renderSide();});
   var next=btn('xv-btn','›',function(){if(XV.palettePage<pages-1){XV.palettePage++;renderSide();}});
   next.setAttribute('aria-label','Next palette questions');next.disabled=XV.palettePage>=pages-1;
   nav.append(prev,select,next);
   pal.insertBefore(nav,pal.querySelector('.xv-grid'));
 }
 XV.side.insertBefore(pal,XV.side.firstChild);
 pal.addEventListener('click',function(e){
   var b=e.target.closest('[data-go]');
   if(b&&pal.contains(b))jump(+b.getAttribute('data-go'));
 });
}
function summaryRows(){
 var groups=XV.secs.length?XV.secs:[''];
 return groups.map(function(s){
   var qs=XV.qs.filter(function(q){return !s||q.sec===s;});
   var an=qs.filter(function(q){return q.ans>=0;}).length;
   var mk=qs.filter(function(q){return q.marked;}).length;
   return {s:s||'All',total:qs.length,an:an,na:qs.length-an,mk:mk};
 });
}
function showSummary(){
 if(XV.kind==='cbt')commit();
 var box=make('div','xv-modal');box.id='xv-summary';
 var rows=summaryRows();
 var h='<div class="xv-dialog"><h2>Summary</h2><table><thead><tr><th>Section</th><th>Questions</th><th>Answered</th><th>Not answered</th>'+(XV.kind==='cbt'?'<th>Marked</th>':'')+'</tr></thead><tbody>';
 rows.forEach(function(r){h+='<tr><td>'+esc(r.s)+'</td><td>'+r.total+'</td><td>'+r.an+'</td><td>'+r.na+'</td>'+(XV.kind==='cbt'?'<td>'+r.mk+'</td>':'')+'</tr>';});
 h+='</tbody></table><div class="xv-dacts"></div></div>';
 box.innerHTML=h;
 var a=box.querySelector('.xv-dacts');
 a.append(btn('xv-btn','Back',function(){box.remove();}),btn('xv-btn xv-submit','Submit',function(){box.remove();finalSubmit();}));
 xv.appendChild(box);
}
function finalSubmit(){
 XV.submitted=true;if(XV.timer)clearInterval(XV.timer);
 var neg=marking(),ok=0,bad=0,un=0,known=0;
 XV.qs.forEach(function(q){ if(q.correct>=0)known++; if(q.ans<0){un++;return;} if(q.correct<0)return; if(q.ans===q.correct)ok++; else bad++; });
 var score=+(ok-bad*neg).toFixed(2);
 var box=make('div','xv-modal');box.id='xv-result';
 var h='<div class="xv-dialog"><h2>Result</h2><div class="xv-kpis">'+
  '<div><b>'+score+'</b><span>Score</span></div><div><b>'+ok+'</b><span>Correct</span></div><div><b>'+bad+'</b><span>Wrong</span></div><div><b>'+un+'</b><span>Unattempted</span></div></div>'+
  (neg?'<p class="xv-small">−'+neg+' for each wrong answer</p>':'')+
  (known<XV.qs.length?'<p class="xv-small">Answer key not available for '+(XV.qs.length-known)+' questions</p>':'')+
  '<div class="xv-dacts"></div></div>';
 box.innerHTML=h;
 var a=box.querySelector('.xv-dacts');
 a.append(btn('xv-btn','Review answers',function(){box.remove();showReview();}),btn('xv-btn xv-submit','Exit',closeExam));
 xv.appendChild(box);
}
function showReview(){
 XV.review=true;
 var q=XV.qs[XV.cur];
 renderXV();
 var r=make('div','xv-review');
 var letters=['A','B','C','D','E'];
 XV.qs.forEach(function(qq,i){
   var st=qq.ans<0?'un':(qq.ans===qq.correct?'ok':'bad');
   r.innerHTML; // noop
 });
 Array.prototype.forEach.call(XV.qbox.querySelectorAll('.xv-opt'),function(el,i){
   if(i===q.correct)el.classList.add('xv-correct');
   else if(i===q.ans)el.classList.add('xv-wrong');
 });
 Array.prototype.forEach.call(XV.qbox.querySelectorAll('input'),function(i){i.disabled=true;});
}
function closeExam(){
 if(XV&&XV.timer)clearInterval(XV.timer);
 if(xv)xv.remove();xv=null;XV=null;
 document.documentElement.classList.remove('xv-open');
}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&xv&&!xv.querySelector('.xv-modal'))closeExam();});

/* ---------- init ---------- */
function init(){
 if(inFrame())return;
 if(!getList())return;
 buildTools();
 syncTools();
 var last=getList();
 new MutationObserver(function(){
   if(!tools)return;
   if(!tools.isConnected)placeTools();
   var l=getList();
   if(l&&ownReview!=='all'){
     var cs=allCards();
     if(cs.some(function(c){var st=status(c);return ownReview==='wrong'?!st.wrong&&!c.classList.contains('qp-hide'):ownReview==='unatt'?st.answered&&!c.classList.contains('qp-hide'):false;})||cs.every(function(c){return c.classList.contains('qp-hide');})&&l.querySelector('.qp-nomatch')==null&&cs.length)applyOwnReview();
   }
   if(nativeReviewButtons().length)syncToolsSoon();
 }).observe(document.body,{childList:true,subtree:true});
 document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('[data-review],[data-review-go],#revWrong,#revUnatt,#revAll'))setTimeout(syncTools,40);},true);
 window.addEventListener('qp-layout',function(){setTimeout(syncTools,20);});
 if(mq.addEventListener)mq.addEventListener('change',function(){setTimeout(syncTools,60);});
}
var syncT=null;
function syncToolsSoon(){if(syncT)return;syncT=setTimeout(function(){syncT=null;syncTools();},80);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){setTimeout(init,300);});else setTimeout(init,300);
})();

/* Load memory features and the calm look (shared, per exam). */
(function(){
 var ref=document.querySelector('script[src*="quiz-plus.js"]');
 var base=ref?ref.src.replace(/quiz-plus\.js.*$/,''):'';
 if(!base||document.querySelector('script[src*="memory.js"]'))return;
 var s=document.createElement('script');s.src=base+'memory.js?v=1';s.defer=true;document.head.appendChild(s);
})();
