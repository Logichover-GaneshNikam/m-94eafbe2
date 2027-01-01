(function(){
"use strict";
var mq=window.matchMedia('(max-width:600px)');
// Layout choice: 'one' (one question per screen), 'all' (all questions on one page),
// or unset = one on phones, all on larger screens. Saved per device.
var LAYOUT_KEY='exam_quiz_layout';
function layoutPref(){try{var v=localStorage.getItem(LAYOUT_KEY);return v==='one'||v==='all'?v:'';}catch(e){return '';}}
function wantSingle(){var v=layoutPref();return v?v==='one':mq.matches;}
var active=false,list=null,root,bar,stage,panel,panelBody,countBtn,timerEl,scoreEl,controlsBtn,prevBtn,nextBtn,emptyEl,navBox,navGrid,navPages;
var moved=[],ancestors=[],index=0,currentKey=null,pending=null,observer=null,queued=false,initialised=false;
var resultOpen={},savedScroll=0;

function $(id){return document.getElementById(id);}
function make(tag,id,text){var e=document.createElement(tag);if(id)e.id=id;if(text!==undefined)e.textContent=text;return e;}
function button(id,text,fn){var b=make('button',id,text);b.type='button';b.addEventListener('click',fn);return b;}
function getList(){return $('qlist')||$('list')||$('qList');}
function cards(){
 if(!list)return [];
 return Array.prototype.filter.call(list.children,function(c){
   if(c.classList.contains('qp-hide'))return false;
   return c.tagName==='ARTICLE'||c.matches('.qcard,.q,.card')&&!!c.querySelector('.opts,.options');
 });
}
function isQuestionList(){
 var l=getList();if(!l)return false;
 var old=list;list=l;var yes=cards().length>0;list=old;return yes;
}
function key(c){
 if(!c)return null;
 if(c.id)return c.id;
 var h=c.querySelector('.qhead,.qmeta,.meta');
 return (h?h.textContent:'')+'|'+c.textContent.slice(0,180);
}
function move(node,dest){
 var marker=document.createComment('phone-layout');
 node.parentNode.insertBefore(marker,node);
 dest.appendChild(node);
 moved.push({node:node,marker:marker});
}
function isModal(el){
 return el.nodeType===1&&(el.matches('.modal,[role="dialog"]')||/^(modal|resModal)$/.test(el.id));
}
function pager(){
 return {
  prev:$('pgPrev')||$('pPrev')||$('prevPage'),
  next:$('pgNext')||$('pNext')||$('nextPage'),
  el:$('pager')||document.querySelector('.pager')
 };
}
function usable(b){return !!b&&!b.disabled&&b.getAttribute('aria-disabled')!=='true';}
function pageInfo(){
 var p=pager();if(!p.el)return null;
 var m=p.el.textContent.match(/(?:Page|पृष्ठ)[^\d]*(\d+)\s*(?:\/|of|पैकी)\s*(\d+)/i);
 return m?{page:+m[1],pages:+m[2]}:null;
}
function setPanel(open){
 if(!active)return;
 if(open)renderNavigator();
 panel.hidden=!open;
 controlsBtn.setAttribute('aria-expanded',open?'true':'false');
 controlsBtn.textContent=open?'Close':'Controls';
 if(open)panel.style.top=bar.getBoundingClientRect().height+'px';
}
function jump(i,resetScroll){
 var cs=cards();
 if(!cs.length){index=0;currentKey=null;sync();return;}
 index=Math.max(0,Math.min(cs.length-1,i));
 currentKey=key(cs[index]);
 sync(true);
}
function changePage(dir){
 var p=pager(),b=dir>0?p.next:p.prev;
 if(!usable(b))return false;
 pending=dir>0?'first':'last';
 b.click();
 schedule();
 return true;
}
function step(dir){
 var cs=cards(),n=index+dir;
 if(n>=0&&n<cs.length){jump(n,true);return;}
 // Legacy DOM-only review filters stay on the current page.
 if(!(window.qpBank&&window.qpBank.review)&&list&&list.querySelector('.qp-hide,.qp-nomatch'))return;
 var start=Date.now(),guard=0;
 if(!changePage(dir))return;
 if(window.qpBank&&window.qpBank.review&&window.qpBank.review.get()!=='all'){
   // Skip any pages that contain no matching questions.
   while(!cards().length&&guard++<1000&&Date.now()-start<1000){
     if(!changePage(dir))break;
   }
 }
}
function renderNavigator(){
 if(!active)return;
 var cs=cards(),h='';
 for(var i=0;i<cs.length;i++){
   h+='<button type="button" data-pm-go="'+i+'"'+(i===index?' aria-current="true"':'')+'>'+(i+1)+'</button>';
 }
 navGrid.innerHTML=h;
 var info=pageInfo(),p=pager();
 navPages.hidden=!info||info.pages<=1;
 if(!navPages.hidden){
   navPages.firstElementChild.disabled=!usable(p.prev);
   navPages.lastElementChild.disabled=!usable(p.next);
   navPages.children[1].textContent='Page '+info.page+' of '+info.pages;
 }
}
function textSet(el,t){if(el.textContent!==t)el.textContent=t;}
function scoreText(){
 var el=$('liveScore')||$('stScore')||$('sScore')||$('sMarks');
 if(el)return 'Score '+el.textContent.trim();
 var sb=$('scorebar')||document.querySelector('.scorebar');
 if(!sb)return '';
 var pill=sb.querySelector('.pill.sc b');
 if(pill)return 'Score '+pill.textContent.trim();
 if($('ansCount'))return 'Answered '+$('ansCount').textContent.trim();
 var t=(sb.textContent||'').replace(/\s+/g,' ');
 var m=t.match(/(?:Marks|Score|Correct)\s*:?\s*(-?[\d.,]+(?:\s*\/\s*[\d.,]+)?)/i);
 if(m)return (/^Correct/i.test(m[0])?'Correct ':'Score ')+m[1];
 return '';
}
function sync(force){
 if(!active)return;
 if(!list.classList.contains('pm-list'))list.classList.add('pm-list');
 ancestors.forEach(function(a){if(!a.classList.contains('pm-ancestor'))a.classList.add('pm-ancestor');});
 if(!active)return;
 var cs=cards(),changed=false;
 if(cs.length){
   if(pending){
     var target=pending;pending=null;
     if(target==='first')index=0;
     else if(target==='last')index=cs.length-1;
     else if(typeof target==='object'){
       var ti=cs.findIndex(function(c){return c===target.el||(target.id&&c.id===target.id);});
       index=ti>=0?ti:Math.min(index,cs.length-1);
     }
     changed=true;
   }else{
     var found=-1;
     if(currentKey!==null){
       if(cs[index]&&key(cs[index])===currentKey)found=index;
       else if(cs.some(function(c){return c.id;})){
         found=cs.findIndex(function(c){return key(c)===currentKey;});
       }
     }
     if(found>=0)index=found;
     else if(index>=cs.length)index=cs.length-1;
   }
   currentKey=key(cs[index]);
 }
 Array.prototype.forEach.call(list.children,function(c){
   var current=cs.length&&c===cs[index];
   if(c.tagName==='SCRIPT'||c.tagName==='STYLE')return;
   var off=!current;
   // Keep a no-results message if the list itself contains one.
   if(!cs.length)off=false;
   if(c.classList.contains('pm-off')!==off)c.classList.toggle('pm-off',!!off);
   if(c.classList.contains('pm-current')!==!!current){
     c.classList.toggle('pm-current',!!current);changed=true;
   }
 });
 emptyEl.hidden=cs.length>0||!!(list&&list.querySelector('.empty,.qp-nomatch'));
 if(!cs.length)textSet(emptyEl,list.querySelector('.qp-nomatch')?'0 questions match this review filter.':'0 questions match. Change the filters in Controls.');
 var current=cs[index];
 if(current){
   if(force||changed){
     current.classList.remove('pm-tight','pm-extra');
     current.scrollTop=0;
   }
   // Explanations can appear after an answer, so check the current card again.
   if(!current.classList.contains('pm-tight')&&current.scrollHeight>current.clientHeight+2)current.classList.add('pm-tight');
   if(!current.classList.contains('pm-extra')&&current.scrollHeight>current.clientHeight+2)current.classList.add('pm-extra');
 }
 textSet(countBtn,cs.length?'Q '+(index+1)+'/'+cs.length:'Q 0/0');
 var info=pageInfo();
 if(info&&info.pages>1)countBtn.title='Page '+info.page+' of '+info.pages+' — open Question Navigator';
 var te=$('timerDisp')||$('tDisp');
 var tv=te?te.textContent.trim():'';
 textSet(timerEl,tv&&te ? tv : '');
 timerEl.hidden=!timerEl.textContent;
 textSet(scoreEl,scoreText());
 var p=pager();
 prevBtn.disabled=!cs.length? !usable(p.prev):index<=0&&!usable(p.prev);
 nextBtn.disabled=!cs.length? !usable(p.next):index>=cs.length-1&&!usable(p.next);
 if(!panel.hidden){
   // Update navigator only if its size changed; preserve focus while operating controls.
   if(navGrid.children.length!==cs.length)renderNavigator();
 }
 checkResults();
}
function checkResults(){
 var selectors=['#result','#resBox','#resPanel','#resultPanel','#results'];
 selectors.forEach(function(sel){
   var el=document.querySelector(sel);if(!el)return;
   var show=!el.hidden&&!el.classList.contains('hidden')&&el.style.display!=='none'&&el.textContent.trim().length>0;
   if(show&&!resultOpen[sel]&&active){
     setPanel(true);
     setTimeout(function(){el.scrollIntoView({block:'start'});},0);
   }
   resultOpen[sel]=!!show;
 });
}
function schedule(){
 if(queued)return;
 queued=true;
 requestAnimationFrame(function(){
   queued=false;
   if(active)sync(false);
   else maybeEnable();
 });
}
var fitQueued=false;
function scheduleFit(){
 if(fitQueued)return;
 fitQueued=true;
 requestAnimationFrame(function(){
   fitQueued=false;
   if(!active)return;
   var c=cards()[index];if(!c)return;
   if(!c.classList.contains('pm-tight')&&c.scrollHeight>c.clientHeight+2)c.classList.add('pm-tight');
   if(!c.classList.contains('pm-extra')&&c.scrollHeight>c.clientHeight+2)c.classList.add('pm-extra');
 });
}
function maybeEnable(){
 if(wantSingle()&&!active&&isQuestionList())enable();
}
function observe(){
 if(observer)observer.disconnect();
 observer=new MutationObserver(function(records){
   for(var i=0;i<records.length;i++){
     var t=records[i].target;
     if(t.nodeType!==1)t=t.parentElement;
     if(t&&t.closest&&t.closest('#pm-bar,#pm-bottom,#pm-navigator'))continue;
     if(records[i].type==='childList'&&!active){
       schedule();break;
     }
     if(!active)continue;
     if(records[i].type==='attributes'){
       if(records[i].attributeName==='class'){
         if(t===list&&!list.classList.contains('pm-list')){schedule();continue;}
         if(list&&t&&t.parentElement===list){
           var idx=cards().indexOf(t);
           if(idx>=0&&(t.classList.contains('pm-current')!==(idx===index)||t.classList.contains('pm-off')!==(idx!==index)))schedule();
         }
         if(list&&t&&list.contains(t)&&(t===list||t.classList.contains('pm-current')||t.closest('.pm-current'))){
           // Recalculate fit when an existing control reveals or hides content.
           scheduleFit();
         }
         continue;
       }
       if(t&&list&& (t===list||t.parentElement===list))schedule();
       else if(t&&/result|resBox|resPanel/i.test(t.id||''))schedule();
       continue;
     }
     schedule();
   }
 });
 observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class'],characterData:true});
}
function enable(){
 list=getList();if(!list||active)return;
 active=true;savedScroll=window.scrollY;
 if(observer)observer.disconnect();
 root=make('div','pm-root');
 bar=make('div','pm-bar');
 countBtn=button('pm-count','Q 1/1',function(){
   setPanel(true);navBox.hidden=false;renderNavigator();panelBody.scrollTop=0;
 });
 countBtn.setAttribute('aria-label','Question Navigator');
 timerEl=make('span','pm-timer');timerEl.setAttribute('aria-label','Timer');
 scoreEl=make('span','pm-score');
 controlsBtn=button('pm-controls','Controls',function(){setPanel(!!panel.hidden);navBox.hidden=!!$('navgrid');});
 controlsBtn.setAttribute('aria-controls','pm-panel');controlsBtn.setAttribute('aria-expanded','false');
 bar.append(countBtn,timerEl,scoreEl,controlsBtn);
 stage=make('div','pm-stage');
 emptyEl=make('div','pm-empty','No questions match these filters. Change the filters in Controls.');
 emptyEl.hidden=true;
 var bottom=make('div','pm-bottom');
 prevBtn=button('pm-prev','← Prev',function(){step(-1);});
 var navButton=button('pm-navbutton','Questions',function(){setPanel(true);navBox.hidden=false;renderNavigator();panelBody.scrollTop=0;});
 nextBtn=button('pm-next','Next →',function(){step(1);});
 bottom.append(prevBtn,navButton,nextBtn);
 root.append(bar,stage,bottom);
 panel=make('section','pm-panel');panel.hidden=true;panel.setAttribute('aria-label','Controls');
 var head=make('div','pm-panel-head');
 head.append(make('strong',null,'Controls'),button('pm-close','Done',function(){setPanel(false);}));
 panelBody=make('div','pm-panel-body');
 navBox=make('div','pm-navigator');
 navGrid=make('div','pm-navgrid');
 navPages=make('div','pm-navpages');
 navPages.append(
   button('pm-pageprev','← Previous page',function(){changePage(-1);}),
   make('span',null,''),
   button('pm-pagenext','Next page →',function(){changePage(1);})
 );
 navBox.append(make('strong',null,'Question Navigator'),navGrid,navPages);
 navGrid.addEventListener('click',function(e){
   var b=e.target.closest('[data-pm-go]');if(!b)return;
   jump(+b.getAttribute('data-pm-go'),true);setPanel(false);
 });
 panelBody.appendChild(navBox);
 navBox.hidden=!!$('navgrid');
 panel.append(head,panelBody);
 document.body.append(root,panel);
 document.documentElement.classList.add('pm-on');

 var branch=list;
 while(branch.parentElement&&branch.parentElement!==document.body)branch=branch.parentElement;
 // Collect siblings in their original reading order.
 function collect(parent){
   Array.prototype.slice.call(parent.children).forEach(function(child){
     if(child===root||child===panel)return;
     if(child===list)return;
     if(child.contains(list)){
       if(child!==list){child.classList.add('pm-ancestor');ancestors.push(child);collect(child);}
       return;
     }
     if(child.matches('script,style,link'))return;
     if(isModal(child))return;
     move(child,panelBody);
   });
 }
 collect(document.body);
 list.classList.add('pm-list');
 move(branch,stage);
 stage.appendChild(emptyEl);

 // Nested dialogs must remain above the phone view.
 Array.prototype.slice.call(document.querySelectorAll('.modal,[role="dialog"]')).forEach(function(m){
   if(m.parentElement!==document.body&&(panel.contains(m)||root.contains(m)))move(m,document.body);
 });

 var sx=0,sy=0,st=0,tracking=false;
 stage.addEventListener('touchstart',function(e){
   if(e.touches.length!==1){tracking=false;return;}
   sx=e.touches[0].clientX;sy=e.touches[0].clientY;st=Date.now();tracking=true;
 },{passive:true});
 stage.addEventListener('touchend',function(e){
   if(!tracking)return;tracking=false;
   var t=e.changedTouches[0];if(!t)return;
   var dx=t.clientX-sx,dy=t.clientY-sy;
   if(Math.abs(dx)>=55&&Math.abs(dx)>Math.abs(dy)*1.4&&Date.now()-st<1000)step(dx<0?1:-1);
 },{passive:true});
 stage.addEventListener('touchcancel',function(){tracking=false;},{passive:true});

 index=0;pending=null;currentKey=null;
 window.scrollTo(0,0);
 sync(true);
 observe();
}
function disable(){
 if(!active)return;
 if(observer)observer.disconnect();
 for(var i=moved.length-1;i>=0;i--){
   var m=moved[i];
   if(m.marker.parentNode){
     m.marker.parentNode.insertBefore(m.node,m.marker);
     m.marker.parentNode.removeChild(m.marker);
   }
 }
 moved=[];
 ancestors.forEach(function(a){a.classList.remove('pm-ancestor');});ancestors=[];
 if(list){
   list.classList.remove('pm-list');
   Array.prototype.forEach.call(list.children,function(c){c.classList.remove('pm-off','pm-current','pm-tight','pm-extra');});
 }
 if(root)root.remove();if(panel)panel.remove();
 document.documentElement.classList.remove('pm-on');
 active=false;
 window.scrollTo(0,savedScroll);
 observe();
}

document.addEventListener('click',function(e){
 if(!active)return;
 var t=e.target;
 if(!t.closest)return;
 var nav=t.closest('[data-go]');
 if(nav&&nav.closest('#navgrid')){
   var i=+nav.getAttribute('data-go');
   setTimeout(function(){
     var cs=cards(),found=cs.findIndex(function(c){return c.id==='q'+i||c.getAttribute('data-i')===String(i);});
     if(found<0)found=Math.min(i,cs.length-1);
     jump(found,true);setPanel(false);
   },0);
   return;
 }
 if(panel.contains(t)){
   var b=t.closest('button');
   if(b&&(b.closest('#papers,#paperBtns,[data-paper]')||b.matches('[data-paper],[data-pi],[data-review],[data-rev],#topicPrev,#topicNext,#dayPrev,#dayNext,#revWrong,#revUnatt,#revAll'))){
     pending='first';schedule();
   }
   if(b&&(b.id==='pgNext'||b.id==='pgPrev')){if(!e.isTrusted&&pending)return;pending='first';schedule();}
 }
},true);

document.addEventListener('change',function(e){
 if(!active||!panel.contains(e.target))return;
 var t=e.target;
 if(t.tagName==='SELECT'&&!/lang/i.test(t.id)){pending='first';schedule();}
},true);
document.addEventListener('input',function(e){
 if(!active||!panel.contains(e.target))return;
 if(e.target.matches('input[type="search"],#search,#searchBox')){
   setTimeout(function(){pending='first';schedule();},300);
 }
},true);
document.addEventListener('keydown',function(e){
 if(active&&e.key==='Escape'&&!panel.hidden)setPanel(false);
});

// Existing navigator and pagination code scrolls cards into view.
// On phones, only the contents of the current card should scroll.
var nativeScroll=Element.prototype.scrollIntoView;
Element.prototype.scrollIntoView=function(){
 if(active&&list&&(this===list||list.contains(this))){
   var c=this;
   while(c&&c.parentElement!==list)c=c.parentElement;
   if(c){
     var cs=cards(),i=cs.indexOf(c);
     if(i>=0&&i!==index){
       // Ignore general scrolling to the list, but follow jumps to a specific question.
     }
   }
   return;
 }
 return nativeScroll.apply(this,arguments);
};

window.addEventListener('qp-layout',changeMedia);
window.addEventListener('qp-review-start',function(){
 if(active){pending='first';currentKey=null;index=0;sync(true);}
});
window.addEventListener('qp-refresh',function(){if(active)sync(true);});
function changeMedia(){
 if(wantSingle())maybeEnable();else disable();
}
function init(){
 if(initialised)return;initialised=true;
 observe();
 if(mq.addEventListener)mq.addEventListener('change',changeMedia);else mq.addListener(changeMedia);
 maybeEnable();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
