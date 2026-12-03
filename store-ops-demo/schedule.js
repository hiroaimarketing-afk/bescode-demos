"use strict";
const Schedule = (() => {
  const cast=[...Lune.staff,Lune.state.lateCast].map(({id,name,color})=>({id,name,color}));
  const months=new Map();
  const weekday=["日","月","火","水","木","金","土"];
  const slots={early:"早番 18:00–22:00",late:"遅番 22:00–翌02:00"};
  let key="2026-12", draft=null;

  function info() {
    const [year,month]=key.split("-").map(Number);
    const previous=new Date(year,month-2,27);
    return {year,month,label:year+"年"+month+"月",days:new Date(year,month,0).getDate(),
      offset:new Date(year,month-1,1).getDay(),due:(previous.getMonth()+1)+"/27",alertDay:(previous.getMonth()+1)+"/26"};
  }
  function records() {
    if(months.has(key)) return months.get(key);
    const {days}=info(), people={};
    cast.forEach((person,i)=>{
      const seeded=key==="2026-12" && i<4;
      const wishes={};
      if(seeded){
        for(let day=1;day<=days;day++){
          if((day+2*i)%5<2 || (day+i)%7===0) wishes[day]=(day+i)%3 ? "early" : "late";
        }
      }
      people[person.id]={wishes,submitted:seeded,pending:seeded && i===3,note:"",
        confirmed:seeded && i<3 ? {...wishes} : {}, reminded:false};
    });
    const model={people,reminderRan:false,recipients:[]};
    months.set(key,model);return model;
  }
  const action=(label,id,kind="light",attrs="")=>'<button type="button" class="btn '+kind+'" data-roster="'+id+'" '+attrs+'>'+label+'</button>';
  const lineLink=id=>'#invite/'+key+'/'+id;
  const formLink=id=>'#cast/'+key+'/'+id;
  const entriesOn=day=>cast.filter(p=>records().people[p.id].confirmed[day]).map(p=>({name:p.name,slot:records().people[p.id].confirmed[day]}));
  const pendingPeople=()=>cast.filter(p=>!records().people[p.id].submitted);
  function dayLabel(day) {return info().month+"/"+day+"（"+weekday[(info().offset+Number(day)-1)%7]+"）";}
  function publicList() {
    let body="";
    for(let day=1;day<=info().days;day++){
      const list=entriesOn(day);
      if(list.length) body+='<li><b>'+dayLabel(day)+'</b> '+list.map(p=>p.name+" "+slots[p.slot]).join(" ／ ")+'</li>';
    }
    return body||"<li>まだ確定した出勤日はありません。</li>";
  }
  function paint() {
    const {year,month,days,offset}=info();
    drawShiftPoster(document.querySelector("#shift-poster"),year,month,days,offset,entriesOn);
  }
  function staffRow(p) {
    const r=records().people[p.id];
    const status=!r.submitted ? "未提出" : r.pending ? "確認待ち" : "確定済み";
    const detail=r.submitted ? "希望 "+Object.keys(r.wishes).length+"日 ／ 確定 "+Object.keys(r.confirmed).length+"日" : r.reminded?"リマインド済み":"希望の提出待ち";
    return '<div class="roster-row"><div class="roster-row-head">'+personTag(p)+chip(status,r.pending?"warm":r.submitted?"good":"neutral")+'</div><div class="roster-row-foot"><small>'+detail+'</small><div><a href="'+lineLink(p.id)+'" class="cast-link">'+(r.submitted?"本人画面":"LINE案内")+'</a>'+
      (r.submitted?action(r.pending?"希望を確認":"確定日を編集","review/"+p.id,"secondary"):"")+'</div></div></div>';
  }
  function owner() {
    const month=info(),model=records(),missing=pendingPeople();
    const hasConfirmed=cast.some(p=>Object.keys(model.people[p.id].confirmed).length);
    const log=model.reminderRan ? '<p class="reminder-log">配信記録（デモ）　'+(model.recipients.map(id=>cast.find(p=>p.id===id).name).join("・")||"対象者なし")+'</p>' : "";
    return '<div class="month-toolbar">'+action("‹","prev","light",'aria-label="前の月"')+'<strong>'+month.label+'</strong>'+action("›","next","light",'aria-label="次の月"')+'</div>'+
      '<div class="roster-layout"><section class="panel poster-panel"><div class="panel-head"><h2>お客様向け告知画像</h2>'+chip("確定分のみ","cool")+'</div><canvas id="shift-poster" width="1080" height="1350" role="img" aria-label="'+month.label+'のお給仕カレンダー。日別の詳細は確定シフト一覧にあります。"></canvas>'+
      '<div class="poster-foot"><small>縦長 PNG · 1080 × 1350</small>'+action("PNGを保存","download","primary",hasConfirmed?"":"disabled")+'</div><details class="public-list"><summary>確定シフトを一覧で読む</summary><ul>'+publicList()+'</ul></details></section>'+
      '<div>'+panel("希望シフトの回収",'<div class="roster-summary"><strong>'+(cast.length-missing.length)+' <small>/ '+cast.length+' 名提出</small></strong><span>締切 '+month.due+' 21:00</span></div>'+cast.map(staffRow).join(""))+
      panel("LINEリマインド",'<p class="reminder-copy">締切前日の '+month.alertDay+' 18:00 に、その時点の未提出者へフォームを案内します。</p><p class="reminder-target">現在の未提出者：'+(missing.map(p=>p.name).join("・")||"なし")+'</p>'+action(model.reminderRan?"配信記録を確認":"締切前日の配信を試す","reminder","secondary")+log,chip("デモ配信"))+'</div></div>';
  }
  function moveMonth(delta) {
    const m=info(),next=new Date(m.year,m.month-1+delta,1);
    key=next.getFullYear()+"-"+String(next.getMonth()+1).padStart(2,"0");render();
  }
  function reminder() {
    const m=records(),i=info();
    const names=m.reminderRan?m.recipients.map(id=>cast.find(p=>p.id===id)):pendingPeople();
    openModal(m.reminderRan?"リマインドの配信記録":"締切前日の配信を再現",'<p class="modal-sub">'+i.alertDay+' 18:00 · デモ内のLINE案内</p><p><b>'+names.length+'名</b>　'+(names.map(p=>p.name).join("・")||"対象者なし")+'</p><div class="line-bubble">'+i.month+'月の希望シフトを '+i.due+' 21:00 までに提出してください。入れる日がない場合もフォームで回答できます。</div>'+
      (m.reminderRan?names.map(p=>'<a class="cast-link" href="'+lineLink(p.id)+'">'+p.name+'さんの案内を見る →</a>').join("　"):action("この時刻の配信を再現","run-reminder","primary")));
  }
  function review(p) {
    const r=records().people[p.id], requests=Object.entries(r.wishes);
    const rows=requests.map(([day,slot])=>'<label class="review-day"><input type="checkbox" value="'+day+'" '+(r.pending||r.confirmed[day]?"checked":"")+'><b>'+dayLabel(day)+'</b> '+slots[slot]+'</label>').join("");
    openModal(p.name+"さんの希望を確認",'<p class="modal-sub">'+info().label+' · 告知に掲載する勤務日を選択</p>'+
      (r.note?'<p class="private-note"><b>店長への連絡</b><br>'+esc(r.note)+'</p>':"")+
      '<div class="review-list">'+(rows||"今月は勤務希望なし")+'</div><p class="modal-sub">確定すると、このキャストの掲載日を今回の選択で更新します。</p>'+
      action("選択内容を確定","approve/"+p.id,"primary"));
  }
  function calendarButtons() {
    const i=info();
    const headers=weekday.map(d=>'<span class="weekday">'+d+'</span>').join("");
    const blanks='<span aria-hidden="true"></span>'.repeat(i.offset);
    return headers+blanks+Array.from({length:i.days},(_,index)=>{
      const day=index+1,slot=draft.days[day];
      return '<button type="button" class="pick-day '+(slot||"")+'" aria-label="'+dayLabel(day)+(slot?" "+slots[slot]:"")+'" aria-pressed="'+Boolean(slot)+'" data-roster="pick/'+day+'"><b>'+day+'</b><small>'+(slot?(slot==="early"?"早番":"遅番"):"　")+'</small></button>';
    }).join("");
  }
  function castFrame(p,body) {
    return '<div class="cast-card"><div class="cast-mast"><span>☾　喫茶リュヌ</span><small>秋葉原店</small></div><div class="cast-body"><p class="cast-meta">'+info().label+' ／ '+p.name+'さん</p>'+body+'</div></div><div class="cast-demo">営業デモ　<a href="#schedule">店長画面に戻る</a></div>';
  }
  function showInvite(p) {
    const r=records().people[p.id],m=info();
    main.innerHTML=castFrame(p,'<h1>LINEのご案内</h1><small>トーク画面のデモ</small><div class="line-bubble">'+p.name+'さん、'+m.month+'月にお給仕できる日を教えてください。締切は '+m.due+' 21:00 です。</div>'+
      (r.reminded?'<div class="line-bubble"><small>'+m.alertDay+' 18:00 · リマインド</small><br>提出期限が近づいています。下のフォームから希望日を選んでください。</div>':"")+
      (r.submitted?'<p class="receipt-note">提出済み · '+(r.pending?"店長の確認待ち":"確定済み")+'</p>':"")+
      '<a class="btn cast-submit" href="'+formLink(p.id)+'">'+(r.submitted?"提出内容を確認・変更":"希望シフトを入力")+'</a>');
  }
  function showForm(p) {
    const r=records().people[p.id],m=info();
    draft={id:p.id,days:{...r.wishes},slot:"early"};
    main.innerHTML=castFrame(p,'<h1>希望シフトを提出</h1><p class="form-due">締切 '+m.due+' 21:00</p><form id="cast-request"><fieldset><legend>時間帯を選ぶ</legend><div class="shift-options">'+Object.entries(slots).map(([id,label])=>'<button type="button" data-roster="slot/'+id+'" aria-pressed="'+(id===draft.slot)+'">'+label+'</button>').join("")+'</div></fieldset><fieldset><legend>出勤できる日</legend><small>同じ時間帯でもう一度タップすると解除できます。</small><div class="pick-grid">'+calendarButtons()+'</div></fieldset>'+
      '<p class="selection-count" aria-live="polite"></p><label class="no-days"><input type="checkbox" name="unavailable" '+(r.submitted&&!Object.keys(r.wishes).length?"checked":"")+'>今月は勤務希望なし</label>'+
      '<label>店長への連絡（任意・非公開）<textarea maxlength="200" name="note" rows="2" placeholder="例：5日は早番のみ可能です">'+esc(r.note)+'</textarea></label><p class="error" role="alert"></p><button class="btn cast-submit" type="submit">希望を提出</button></form>');
    updatePicker();
  }
  function updatePicker() {
    const f=document.querySelector("#cast-request");
    if(!f) return;
    const disabled=f.elements.unavailable.checked;
    f.querySelector(".pick-grid").innerHTML=calendarButtons();
    f.querySelectorAll(".pick-day, .shift-options button").forEach(b=>b.disabled=disabled);
    f.querySelectorAll(".shift-options button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.roster==="slot/"+draft.slot));
    f.querySelector(".selection-count").textContent=disabled?"勤務希望なし":"選択中 "+Object.keys(draft.days).length+"日";
    f.querySelector(".error").textContent="";
  }
  function castRoute(hash) {
    const match=/^#(cast|invite)\/(\d{4}-(?:0[1-9]|1[0-2]))\/([a-z]+)$/.exec(hash);
    if(!match) return false;
    const p=cast.find(p=>p.id===match[3]);
    if(!p) return false;
    key=match[2];document.body.classList.add("cast-view");
    if(match[1]==="invite") showInvite(p);else showForm(p);
    return true;
  }
  document.addEventListener("submit",event=>{
    if(event.target.id!=="cast-request") return;
    event.preventDefault();
    const f=event.target, days=f.elements.unavailable.checked?{}:{...draft.days};
    if(!Object.keys(days).length&&!f.elements.unavailable.checked) {
      f.querySelector(".error").textContent="希望日を選ぶか、「今月は勤務希望なし」にチェックしてください。";return;
    }
    const p=cast.find(p=>p.id===draft.id),r=records().people[p.id];
    Object.assign(r,{wishes:days,note:f.elements.note.value.trim(),submitted:true,pending:true});
    location.hash=lineLink(p.id);notify("希望を提出しました。店長が内容を確認します。");
  });
  document.addEventListener("change",event=>{
    if(event.target.matches('#cast-request [name="unavailable"]')) updatePicker();
  });
  document.addEventListener("click",event=>{
    const control=event.target.closest("[data-roster]");
    if(!control) return;
    const [type,id]=control.dataset.roster.split("/");
    if(type==="prev"||type==="next") {moveMonth(type==="prev"?-1:1);return;}
    if(type==="review") {review(cast.find(p=>p.id===id));return;}
    if(type==="approve"){
      const r=records().people[id];
      r.confirmed=Object.fromEntries(Array.from(dialog.querySelectorAll(".review-day input:checked"),el=>[el.value,r.wishes[el.value]]));
      r.pending=false;dialog.close();render();notify("確定シフトを告知画像に反映しました");return;
    }
    if(type==="reminder") {reminder();return;}
    if(type==="run-reminder"){
      const model=records();
      if(model.reminderRan) return;
      model.recipients=pendingPeople().map(p=>p.id);
      model.recipients.forEach(id=>model.people[id].reminded=true);
      model.reminderRan=true;dialog.close();render();notify("デモ配信を記録しました（"+model.recipients.length+"名）");return;
    }
    if(type==="slot"){draft.slot=id;updatePicker();return;}
    if(type==="pick"){
      if(draft.days[id]===draft.slot) delete draft.days[id];else draft.days[id]=draft.slot;
      updatePicker();main.querySelector('[data-roster="pick/'+id+'"]').focus({preventScroll:true});return;
    }
    if(type==="download"){
      const link=document.createElement("a");
      link.download="喫茶リュヌ_お給仕カレンダー_"+key+".png";
      link.href=document.querySelector("#shift-poster").toDataURL("image/png");link.click();
    }
  });
  return {owner,paint,castRoute};
})();
