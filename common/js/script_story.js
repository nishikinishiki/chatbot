(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const qs = window.STORY_QUESTIONS, stories = window.STORY_CONTENT;
  const creative = new URLSearchParams(location.search).get('creative');
  const story = Object.prototype.hasOwnProperty.call(stories,creative) ? stories[creative] : stories.owner01;
  const make = (tag,cls,text) => {const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;};
  $('story-title').textContent=story.title;
  $('story-profile').textContent=story.profile;
  $('story-source').href=story.source;
  const video=make('iframe');video.src=story.video;video.title='オーナーインタビュー動画';video.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';video.allowFullscreen=true;video.referrerPolicy='strict-origin-when-cross-origin';$('story-media').append(video);
  const chapters=story.chapters.map((chapter,i)=>{
    const tab=make('button','',chapter.label);tab.type='button';tab.setAttribute('aria-pressed','false');tab.addEventListener('click',()=>selectChapter(i));$('story-tabs').append(tab);return tab;
  });
  function selectChapter(i){chapters.forEach((tab,j)=>tab.setAttribute('aria-pressed',String(i===j)));const c=story.chapters[i];$('story-article').replaceChildren(make('h3','',c.title),make('p','',c.body));}
  selectChapter(0);
  const answers=Object.create(null), fields=Object.create(null), panels=[], segments=[];
  const form=$('story-content-form'),track=$('story-track'),viewport=$('story-viewport'),sheet=document.querySelector('.story-sheet');
  const resize=$('story-resize'),back=$('story-back'),next=$('story-next'),error=$('story-error');
  let index=0, autoTimer=0, expanded=false;
  const reviewIndex=qs.length;
  qs.forEach((q,i)=>{
    const panel=make('section','story-panel');panel.setAttribute('aria-label',q.title);panel.append(make('h3','',q.title));if(q.hint)panel.append(make('p','story-hint',q.hint));
    if(q.options){
      const options=make('div','story-options'+(q.options.length===2?' single':''));
      q.options.forEach(value=>{
        const button=make('button','story-option',value);button.type='button';button.setAttribute('aria-pressed','false');
        button.addEventListener('click',()=>{
          if(index!==i)return;
          answers[q.id]=value;
          Array.from(options.children).forEach(el=>el.setAttribute('aria-pressed',String(el===button)));
          updateNav();clearTimeout(autoTimer);
          autoTimer=setTimeout(()=>{if(index===i)advance();},180);
        });options.append(button);
      });panel.append(options);
    } else {
      const group=make('div','story-fields');
      q.fields.forEach((field,n)=>{
        const wrap=make('div','story-field'+(n>1?' full':''));
        const label=make('label','',field.label),input=make('input');input.id='story-'+field.key;label.htmlFor=input.id;input.type=field.type;input.placeholder=field.placeholder;input.autocomplete=field.autocomplete;input.required=true;input.maxLength=field.type==='tel'?20:field.type==='email'?254:80;
        input.addEventListener('input',()=>{answers[field.key]=input.value;error.textContent='';updateNav();});fields[field.key]=input;wrap.append(label,input);group.append(wrap);
      });panel.append(group);
      const consent=make('p','story-consent');const privacy=make('button','story-link','個人情報のお取り扱い');privacy.type='button';privacy.addEventListener('click',openPrivacy);consent.append(privacy,document.createTextNode('をご確認ください。'));panel.append(consent);
    }
    track.append(panel);panels.push(panel);const segment=make('i');$('story-progress-segments').append(segment);segments.push(segment);
  });
  const review=make('section','story-panel');review.setAttribute('aria-label','入力内容の確認');const reviewList=make('dl','story-review');review.append(make('h3','','入力内容の確認'),reviewList,make('p','story-review-note','入力内容は送信されていません。'));track.append(review);panels.push(review);
  function openPrivacy(){const dialog=$('story-privacy'),frame=dialog.querySelector('iframe');if(!frame.src||frame.getAttribute('src')===null)frame.src=frame.dataset.src;dialog.showModal();}
  $('story-close').addEventListener('click',()=>$('story-privacy').close());
  function normalizePhone(value){return (value||'').normalize('NFKC').replace(/[\s-]/g,'');}
  function valid(i){if(i===reviewIndex)return true;const q=qs[i];if(q.options)return !!answers[q.id];return !!(answers.last_name||'').trim()&&!!(answers.first_name||'').trim()&&fields.email_address.validity.valid&&!!(answers.email_address||'').trim()&&/^0\d{9,10}$/.test(normalizePhone(answers.phone_number))&&!/^(.)\1+$/.test(normalizePhone(answers.phone_number));}
  function updateNav(){back.disabled=index===0;next.disabled=index<reviewIndex&&!valid(index);next.textContent=index===reviewIndex?'入力を修正する':index===reviewIndex-1?'入力内容を確認する':'次へ';const arrow=make('span','','→');arrow.setAttribute('aria-hidden','true');next.append(arrow);$('story-count').textContent=index===reviewIndex?'確認':String(index+1).padStart(2,'0')+' / '+String(qs.length).padStart(2,'0');segments.forEach((el,i)=>{el.className=i<index?'done':i===index?'current':'';});}
  function fillReview(){reviewList.replaceChildren();const values=[['投資状況',answers.has_investment],['年収',answers.annual_income],['職業',answers.occupation],['年齢',answers.age_group],['お名前',(answers.last_name||'')+' '+(answers.first_name||'')],['メールアドレス',answers.email_address],['電話番号',normalizePhone(answers.phone_number)]];values.forEach(([label,value])=>{const row=make('div');row.append(make('dt','',label),make('dd','',value||''));reviewList.append(row);});}
  function layout(){const panel=panels[index];if(!panel)return;panels.forEach(p=>p.style.maxHeight='none');const natural=panel.scrollHeight;const max=sheet.getBoundingClientRect().height;const chrome=Array.from(sheet.children).filter(el=>el!==form).reduce((sum,el)=>{const s=getComputedStyle(el);return sum+el.getBoundingClientRect().height+parseFloat(s.marginTop||0)+parseFloat(s.marginBottom||0);},0);const st=getComputedStyle(sheet),navStyle=getComputedStyle(next.parentElement);const cap=parseFloat(st.maxHeight);const available=Number.isFinite(cap)&&st.maxHeight.endsWith('px')?cap:sheet.parentElement.clientHeight*(innerWidth>=800?1:expanded?.84:innerHeight<550?.77:.56);const limit=Math.max(45,available-chrome-parseFloat(st.paddingTop)-parseFloat(st.paddingBottom)-next.parentElement.offsetHeight-parseFloat(navStyle.marginTop||0)-error.offsetHeight-3);const height=Math.min(natural,limit);panels.forEach(p=>p.style.maxHeight=height+'px');viewport.style.height=height+'px';}
  function go(i){clearTimeout(autoTimer);if(i<0||i>reviewIndex)return;if(i===reviewIndex)fillReview();const focused=document.activeElement;if(focused&&track.contains(focused))focused.blur();index=i;panels.forEach((p,j)=>{p.inert=j!==index;p.setAttribute('aria-hidden',String(j!==index));});track.style.transform='translateX(-'+index*100+'%)';panels[index].scrollTop=0;error.textContent='';updateNav();layout();requestAnimationFrame(layout);}
  function advance(){if(index===reviewIndex){go(reviewIndex-1);return;}if(!valid(index)){error.textContent='入力内容をご確認ください。';layout();return;}go(index+1);}
  form.addEventListener('submit',event=>{event.preventDefault();advance();});back.addEventListener('click',()=>go(index-1));
  resize.addEventListener('click',()=>{expanded=!expanded;sheet.classList.toggle('expanded',expanded);resize.setAttribute('aria-expanded',String(expanded));resize.textContent=expanded?'入力欄を縮める ﹀':'入力欄を広げる ⌃';layout();});
  window.addEventListener('resize',layout);if(window.visualViewport)window.visualViewport.addEventListener('resize',layout);
  // The content and video are never re-rendered when switching questions.
  // No fetch, analytics, storage or production submission is performed.
  go(0);
})();
