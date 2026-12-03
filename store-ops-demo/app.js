"use strict";
const { staff, stock, menu, sales, state, yen, clock, stamp, duration } = Lune;
const main = document.querySelector("#main");
const dialog = document.querySelector("#dialog");
const pages = {
  home: ["営業ダッシュボード","Overview","営業中の数字と、今夜の確認事項。"],
  register: ["会計・レジ金","Register","伝票と現金の動きを照らし合わせる。"],
  shifts: ["勤怠管理","Attendance","日付をまたぐ勤務も、出勤した営業日にまとめて確認。"],
  schedule: ["月間シフト","Cast schedule","希望を集めて出勤日を確定し、お客様向けのカレンダーを作成。"],
  payroll: ["給与・バック","Payroll","勤務時間と注文伝票から、キャスト別の支給見込を確認。"],
  stock: ["在庫・発注","Inventory","残りわずかな商品から、発注と入荷を記録。"]
};
const glyphs = {
  home:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  register:'<path d="M4 11h16l1 9H3zM6 11V4h12v7M7 16h4m4 0h2"/>',
  shifts:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  schedule:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-14 4h3m3 0h3"/>',
  payroll:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m9 8 3 4 3-4m-6 5h6m-6 2h6m-3-3v5"/>',
  stock:'<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10M7 5l10 4"/>',
  arrow:'<path d="m9 6 6 6-6 6"/>', plus:'<path d="M12 5v14M5 12h14"/>',
  receipt:'<path d="M5 3l2 1 3-1 2 1 3-1 3 1 1-1v18l-3-1-3 1-3-1-3 1-2-1zM8 8h8m-8 4h8m-8 4h4"/>',
  moon:'<path d="M20 15a8.5 8.5 0 0 1-11-11 9 9 0 1 0 11 11z"/>',
  users:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m0-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5"/>',
  chart:'<path d="M4 19V5m0 14h16M8 15v-3m5 3V8m5 7V5"/>',
  check:'<path d="m5 12 5 5L20 7"/>', close:'<path d="m6 6 12 12M6 18 18 6"/>'
};
const icon = key => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + glyphs[key] + '</svg>';
const esc = value => String(value).replace(/[&<>"]/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" })[char]);
const chip = (label, tone="neutral") => '<span class="chip '+tone+'">'+label+'</span>';
const button = (label, action, kind="light", symbol="") => '<button type="button" class="btn '+kind+'" data-action="'+action+'">'+(symbol ? icon(symbol) : "")+label+'</button>';
const personTag = p => '<span class="person"><span class="avatar '+p.color+'">'+p.name[0]+'</span>'+p.name+'</span>';
const who = sale => staff.find(p => p.id === sale.cast)?.name || "—";
const method = s => s.pay === "cash" ? "現金" : "キャッシュレス";
let current = "home";
let paymentFilter = "all";
let shiftFilter = "all";
let stockFilter = "all";
let chartMode = "売上";
let toastTimer;
function notify(message) {
  const el = document.querySelector("#toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
}
function tabs(group, options, selected) {
  return '<div class="segments">'+options.map(([id,label]) => '<button type="button" data-filter="'+group+'" data-id="'+id+'" aria-pressed="'+(id===selected)+'">'+label+'</button>').join("")+'</div>';
}
function panel(title, body, side="") {
  return '<section class="panel"><div class="panel-head"><h2>'+title+'</h2>'+side+'</div>'+body+'</section>';
}
function metric(title, value, hint, name, color) {
  return '<div class="metric"><div class="metric-label"><i class="tile '+color+'">'+icon(name)+'</i>'+title+'</div><strong>'+value+'</strong><small>'+hint+'</small></div>';
}
function table(head, rows) {
  return '<div class="table-wrap" tabindex="0" aria-label="一覧表"><table><thead><tr>'+head.map(label=>'<th scope="col">'+label+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>';
}
function slipRows(list) {
  return table(["伝票 / 時刻","メニュー","担当","決済","金額"],list.slice().reverse().map(s=>'<tr><td><b>#'+s.id+'</b><small>'+stamp(s.time)+'</small></td><td>'+menu[s.item].name+' × '+s.qty+'</td><td>'+who(s)+'</td><td>'+method(s)+'</td><td class="money">'+yen(Lune.amount(s))+'</td></tr>'));
}
function chart() {
  const bins = Array.from({length:7},(_,i)=>sales.filter(s=>Math.floor(s.time/60)===18+i));
  const value = list => chartMode==="売上" ? Lune.total(list) : list.length;
  const peak = Math.max(...bins.map(value));
  const step = chartMode==="売上" ? 10000 : 1;
  const top = Math.ceil(peak / (step * 3)) * step * 3;
  const bars = bins.map((list,i)=>{
    const cash = value(list.filter(s=>s.pay==="cash")), card = value(list)-cash;
    const time = (18+i)%24+"時";
    const unit = chartMode==="売上" ? yen(value(list)) : value(list)+"件";
    return '<div class="bar-col" tabindex="0" aria-label="'+time+' '+unit+'"><div class="bar" style="height:'+value(list)/top*100+'%"><i style="flex:'+card+'"></i><b style="flex:'+cash+'"></b></div><label>'+time+'</label><span class="bar-pop">'+unit+'</span></div>';
  }).join("");
  const axis = [3,2,1,0].map(i=>'<span>'+(chartMode==="売上" ? top*i/3/10000+"万" : top*i/3+"件")+'</span>').join("");
  return panel("時間帯別の売上・会計",'<div class="legend"><span>現金</span><span>キャッシュレス</span></div><div class="plot"><div class="axis">'+axis+'</div><div class="bars">'+bars+'</div></div>',
    tabs("chart",[["売上","売上"],["件数","件数"]],chartMode));
}
function task(name, title, sub, target, tone) {
  return '<button class="task" data-action="'+target+'"><i class="tile '+tone+'">'+icon(name)+'</i><span><strong>'+title+'</strong><small>'+sub+'</small></span>'+icon("arrow")+'</button>';
}
function dashboard() {
  const revenue=Lune.total(sales), goal=180000;
  const active=staff.filter(p=>p.end===null).length;
  const low=stock.filter(p=>p.qty<=p.threshold && !p.pending).length;
  const backs=staff.reduce((total,p)=>total+Lune.pay(p).back,0);
  return '<section class="hero"><div class="hero-content"><span class="live"><i></i>'+(state.close?"レジ締め済み":"営業中")+'</span><div class="hero-label">本日の売上</div><div class="hero-number">'+yen(revenue)+'</div><div class="goal"><div><span>売上目標 '+yen(goal)+'</span><strong>'+Math.round(revenue/goal*100)+'%</strong></div><div class="track"><i style="width:'+Math.min(100,revenue/goal*100)+'%"></i></div></div></div><div class="sky-art" aria-hidden="true"><div class="orbit o1"></div><div class="orbit o2"></div><div class="orbit o3"></div><div class="art-moon"></div><b class="star s1">✦</b><b class="star s2">✧</b><b class="star s3">✦</b><span class="art-label">CAFÉ LUNE &nbsp; / &nbsp; AKIHABARA</span></div></section>'+
    '<div class="metrics">'+metric("レジ理論残高",yen(Lune.expected()),"釣銭準備金・出金を含む","register","blue")+metric("勤務中のキャスト",active+'<em> / '+staff.length+' 名</em>',"今夜の出勤 "+staff.length+"名","users","lilac")+metric("本日のバック合計",yen(backs),"チェキ・ドリンク・ボトル","payroll","peach")+'</div>'+
    '<div class="duo">'+chart()+panel("今夜の確認事項",'<div class="tasks">'+task("stock",low ? "発注目安に達した商品" : "在庫と発注状況",low ? low+"品目の残数を確認" : "発注済み・入荷済みを確認","go-stock","peach")+task("register",state.close?"レジ締めの記録":"レジ金の照合",state.close?"実査額と差額メモを確認":"現金を数えて理論残高と照合","go-register","blue")+task("payroll","キャスト別のバック","注文伝票と支給見込を確認","go-payroll","lilac")+'</div>')+'</div>'+
    panel("直近の会計",slipRows(sales.slice(-3)),button("伝票一覧へ","go-register","link"));
}
function register() {
  const expected=Lune.expected(), close=state.close;
  const records=sales.filter(s=>paymentFilter==="all" || s.pay===paymentFilter);
  return '<div class="metrics">'+metric("レジ理論残高",yen(expected),"準備金 ＋ 現金売上 − 出金","register","blue")+metric("現金売上",yen(Lune.cash()),"釣銭準備金 "+yen(Lune.opening),"receipt","mint")+metric("キャッシュレス売上",yen(Lune.total(sales)-Lune.cash()),"レジ現金の集計対象外","payroll","lilac")+'</div>'+
    panel("レジ締め",'<div class="reconcile"><div><b>'+(close?"実査額 "+yen(close.actual):"現金の出入り")+'</b><p>'+(close?"差額 "+yen(close.actual-expected)+"　／　"+esc(close.note||"一致を確認"):"開店準備金 "+yen(Lune.opening)+" ＋ 現金売上 "+yen(Lune.cash())+" − 備品立替出金 "+yen(Lune.pettyCash))+'</p></div>'+button(close?"締めを解除":"実査額を入力",close?"reopen":"close-register","secondary")+'</div>',chip(close?"締め済み":"未締め",close?"good":"warm"))+
    panel("会計伝票",slipRows(records),tabs("payment",[["all","すべて"],["cash","現金"],["card","キャッシュレス"]],paymentFilter));
}
function shifts() {
  const people=staff.filter(p=>shiftFilter==="all" || (p.end===null ? "active" : "ended")===shiftFilter);
  return panel("今夜の勤務表",table(["キャスト","状態","出勤","退勤","休憩","実働","操作"],people.map(p=>'<tr><td>'+personTag(p)+'</td><td>'+chip(p.end===null?"勤務中":"退勤済",p.end===null?"good":"neutral")+'</td><td>'+stamp(p.start)+'</td><td>'+(p.end===null?"—":stamp(p.end))+'</td><td>'+p.breakMinutes+'分</td><td>'+duration(Lune.pay(p).minutes)+'</td><td>'+button(p.end===null?"退勤を記録":"打刻を確認","shift-"+p.id,"light")+'</td></tr>')),tabs("shift",[["all","全員"],["active","勤務中"],["ended","退勤済"]],shiftFilter))+
    (state.lateCast && shiftFilter==="all" ? panel("これから出勤",'<div class="reconcile">'+personTag(state.lateCast)+'<small>遅番・未打刻</small>'+button("出勤を記録","clock-in","secondary")+'</div>') : "")+
    '<div class="info">'+icon("moon")+'<div><b>翌 00:40 の勤務状況</b><p>11月26日になった後の打刻も、11月25日の営業日と給与明細に反映されます。</p></div></div>';
}
function payroll() {
  const totals=staff.map(Lune.pay);
  const sum=key=>totals.reduce((n,p)=>n+p[key],0);
  return '<div class="metrics">'+metric("支給見込合計",yen(sum("gross")),"11月25日営業分・控除前","payroll","blue")+metric("勤務給・深夜加算",yen(sum("base")+sum("extra")),"休憩を除いた勤務時間で集計","shifts","mint")+metric("注文バック",yen(sum("back")),"担当付き伝票から集計","receipt","peach")+'</div>'+
    panel("キャスト別の支給見込",table(["キャスト","勤務給","深夜加算","注文バック","合計","本人向け表示"],staff.map(p=>{
      const pay=Lune.pay(p);
      return '<tr><td>'+personTag(p)+'</td><td>'+yen(pay.base)+'</td><td>'+yen(pay.extra)+'</td><td>'+yen(pay.back)+'</td><td class="money">'+yen(pay.gross)+'</td><td>'+button("個人明細","pay-"+p.id)+'</td></tr>';
    })),chip("営業日単位の試算"));
}
function inventory() {
  const status=s=>s.pending?"発注済":s.qty<=s.threshold?"要発注":"適正在庫";
  const filtered=stock.filter(s=>stockFilter==="all" || (stockFilter==="low" ? status(s)==="要発注" : !!s.pending));
  return panel("商品・資材の在庫",'<div class="stocks">'+(filtered.map(s=>'<article class="stock"><div class="stock-title"><i class="tile '+(s.id==="film"?"lilac":s.id==="soda"?"blue":"peach")+'">'+icon("stock")+'</i>'+chip(status(s),s.pending?"cool":s.qty<=s.threshold?"warm":"good")+'</div><h3>'+s.name+'</h3><small>'+s.vendor+'</small><div class="qty">'+s.qty+'<em> '+s.unit+'</em></div><p>発注目安 '+s.threshold+s.unit+'以下</p><div class="stock-foot"><small>'+(s.pending?"入荷待ち "+s.pending+s.unit:s.received?"入荷記録 "+s.received+s.unit:"発注単位 "+s.lot+s.unit)+'</small>'+button(s.pending?"入荷を記録":"発注を記録","stock-"+s.id,"secondary")+'</div></article>').join("")||'<p class="empty">該当する商品はありません。</p>')+'</div>',tabs("stock",[["all","すべて"],["low","要発注"],["pending","入荷待ち"]],stockFilter));
}
const views={home:dashboard,register,shifts,schedule:Schedule.owner,payroll,stock:inventory};
function render() {
  const [title, english, subtitle]=pages[current];
  document.querySelector("#crumb").textContent=title;
  document.querySelector("#nav").innerHTML=Object.entries(pages).map(([key,[name]])=>'<a href="#'+key+'" '+(key===current?'aria-current="page"':'')+'>'+icon(key)+'<span>'+name+'</span></a>').join("");
  main.innerHTML='<div class="page-head"><div><div class="eyebrow"><i></i>'+english+'</div><h1>'+title+'</h1><p>'+subtitle+'</p></div>'+((current==="home"||current==="register")&&!state.close ? button("会計を登録","sale","primary","plus"):"")+'</div>'+views[current]();
  if (current==="schedule") Schedule.paint();
}
function route() {
  if (dialog.open) dialog.close();
  if (Schedule.castRoute(location.hash)) { window.scrollTo(0,0); return; }
  document.body.classList.remove("cast-view");
  current=Object.hasOwn(pages,location.hash.slice(1)) ? location.hash.slice(1) : "home";
  render(); window.scrollTo(0,0);
}
function openModal(title, html) {
  document.querySelector("#dialog-body").innerHTML='<div class="modal-head"><h2 id="dialog-title">'+title+'</h2><button type="button" class="icon-btn" data-action="dismiss" aria-label="閉じる">'+icon("close")+'</button></div>'+html;
  dialog.showModal();
}
function form(type, body, submit) {
  return '<form data-form="'+type+'">'+body+'<p class="error" role="alert"></p><div class="form-end">'+button("キャンセル","dismiss")+'<button class="btn primary" type="submit">'+submit+'</button></div></form>';
}
function salePreview() {
  const f=dialog.querySelector("form");
  const item=menu[f.elements.namedItem("item").value], qty=Number(f.elements.qty.value)||0;
  f.elements.cast.disabled=!item.back;
  f.elements.cast.required=!!item.back;
  const supply=stock.find(s=>s.id===item.stock);
  f.querySelector(".calc").innerHTML='<span>会計金額<strong>'+yen(item.price*qty)+'</strong></span><small>担当バック '+yen(item.back*qty)+(supply?'　／　在庫 '+supply.qty+supply.unit:'')+'</small>';
}
function showSale() {
  openModal("会計を登録",form("sale",'<label>メニュー<select name="item">'+Object.entries(menu).map(([id,x])=>'<option value="'+id+'">'+x.name+'　'+yen(x.price)+'</option>').join("")+'</select></label><div class="form-grid"><label>数量<input type="number" name="qty" value="1" min="1" max="99" required></label><label>担当キャスト<select name="cast">'+staff.filter(p=>p.end===null).map(p=>'<option value="'+p.id+'">'+p.name+'</option>').join("")+'</select></label></div><label>決済方法<select name="method"><option value="cash">現金</option><option value="card">キャッシュレス</option></select></label><div class="calc"></div>',"会計を確定"));
  salePreview();
}
function closePreview() {
  const f=dialog.querySelector("form"), value=f.elements.actual.value;
  const diff=Number(value)-Lune.expected();
  f.querySelector("output").textContent=value===""?"実査額を入力":(diff===0?"一致":diff>0?"過多":"不足")+"　"+yen(Math.abs(diff));
  f.elements.note.required=value!=="" && diff!==0;
}
function payDetail(id) {
  const p=staff.find(x=>x.id===id), pay=Lune.pay(p);
  const lines=Lune.castSales(id).slice().reverse().map(s=>'<li><span><b>'+menu[s.item].name+'</b><small>#'+s.id+' · '+stamp(s.time)+'　'+s.qty+'点 × '+yen(menu[s.item].back)+'</small></span><strong>'+yen(menu[s.item].back*s.qty)+'</strong></li>');
  openModal(p.name+"さんの個人明細",'<p class="modal-sub">11月25日営業分 · 控除前の試算</p><div class="calc"><span>支給見込<strong>'+yen(pay.gross)+'</strong></span></div><dl class="detail"><dt>勤務給　'+duration(pay.minutes)+' × 時給 '+yen(p.rate)+'</dt><dd>'+yen(pay.base)+'</dd><dt>深夜加算　'+duration(pay.night)+' × 時給の25%</dt><dd>'+yen(pay.extra)+'</dd><dt>注文バック</dt><dd>'+yen(pay.back)+'</dd></dl><h3>バックの対象伝票</h3><ul class="lines">'+lines.join("")+'</ul>');
}
function act(action) {
  if (action.startsWith("go-")) { location.hash=action.slice(3); return; }
  if (action==="dismiss") { dialog.close(); return; }
  if (action==="sale") { showSale(); return; }
  if (action==="clock-in" && state.lateCast) {
    openModal(state.lateCast.name+"さんの出勤",form("clock-in","<p>翌 00:40 を出勤時刻として11月25日営業分に記録します。</p>","出勤を確定")); return;
  }
  if (action==="close-register") {
    openModal("レジ金を照合",form("reconcile",'<p>理論残高 <b>'+yen(Lune.expected())+'</b></p><label>数えた現金（円）<input name="actual" type="number" min="0" max="99999999" required></label><div class="calc">照合結果 <output></output></div><label>差額メモ（不一致の場合は必須）<input name="note" maxlength="120" placeholder="例：備品の立替レシートを再確認"></label>',"照合して締める")); closePreview(); return;
  }
  if (action==="reopen") { state.close=null; render(); notify("締めを解除しました"); return; }
  if (action.startsWith("pay-")) { payDetail(action.slice(4)); return; }
  if (action.startsWith("shift-")) {
    const p=staff.find(s=>s.id===action.slice(6));
    const text='<div class="calc"><span>勤務時間<strong>'+stamp(p.start)+' − '+stamp(p.end??Lune.now)+'</strong></span><small>休憩 '+p.breakMinutes+'分　／　実働 '+duration(Lune.pay(p).minutes)+'</small></div>';
    openModal(p.name+"さんの打刻",p.end===null ? form(action,text+'<p>翌 00:40 を退勤時刻として11月25日営業分に記録します。</p>',"退勤を確定"):text); return;
  }
  if (action.startsWith("stock-")) {
    const s=stock.find(i=>i.id===action.slice(6));
    openModal(s.pending?"入荷を記録":"発注を記録",form(action,'<p><b>'+s.name+'</b>　'+s.vendor+'</p>'+(s.pending?'<div class="calc">入荷数 <strong>'+s.pending+s.unit+'</strong></div>':'<label>発注数（'+s.unit+'・'+s.lot+s.unit+'単位）<input name="qty" required type="number" value="'+s.lot+'" step="'+s.lot+'" min="'+s.lot+'" max="9999"></label>')+'<p>デモ店舗内の記録です。</p>',s.pending?"入荷を確定":"発注を確定"));
  }
}
document.addEventListener("click",event=>{
  const ctrl=event.target.closest("[data-action],[data-filter]");
  if (!ctrl) return;
  if (ctrl.dataset.action) { act(ctrl.dataset.action); return; }
  const { filter, id }=ctrl.dataset;
  if (filter==="chart") chartMode=id;
  if (filter==="payment") paymentFilter=id;
  if (filter==="shift") shiftFilter=id;
  if (filter==="stock") stockFilter=id;
  render();
  main.querySelector('[data-filter="'+filter+'"][aria-pressed="true"]')?.focus({preventScroll:true});
});
dialog.addEventListener("input",event=>{
  const type=event.target.form?.dataset.form;
  if (type==="sale") salePreview();
  if (type==="reconcile") closePreview();
});
dialog.addEventListener("submit",event=>{
  event.preventDefault();
  const f=event.target, data=new FormData(f), type=f.dataset.form;
  let message;
  try {
    if (type==="sale") {
      Lune.addSale(data.get("item"),Number(data.get("qty")),data.get("cast"),data.get("method"));
      message="伝票 #"+sales.at(-1).id+" を登録しました";
    } else if (type==="reconcile") {
      const actual=Number(data.get("actual")), note=data.get("note").trim();
      if (actual!==Lune.expected() && !note) throw Error("差額の確認内容を入力してください。");
      state.close={actual,note}; message="レジ締めを記録しました";
    } else if (type==="clock-in" && state.lateCast) {
      staff.push({...state.lateCast,start:Lune.now,end:null,breakStart:0,breakMinutes:0});
      state.lateCast=null; message="翌 00:40 の出勤を記録しました";
    } else if (type.startsWith("shift-")) {
      staff.find(p=>p.id===type.slice(6)).end=Lune.now; message="翌 00:40 の退勤を記録しました";
    } else if (type.startsWith("stock-")) {
      const s=stock.find(s=>s.id===type.slice(6));
      if (s.pending) { s.qty+=s.pending; s.received+=s.pending; s.pending=0; message="入荷数を在庫に反映しました"; }
      else { s.pending=Number(data.get("qty")); message="発注を記録しました"; }
    }
    dialog.close(); render(); notify(message);
  } catch (error) { f.querySelector(".error").textContent=error.message; }
});
window.addEventListener("hashchange",route);
route();
