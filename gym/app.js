const trainer = '弦森 いつき';
const visits = [['11/27（金）',35],['11/28（土）',48],['11/29（日）',43],['11/30（月）',29],['12/01（火）',34],['12/02（水）',31],['12/03（木）',38]];
const waitingList = [
  ['1','G041','折羽 るい','18:56入館中・館内声かけ可'],
  ['2','G055','鷹見 あお','LINE連絡希望']
];
const leave = [
  ['G032','朝羽 なぎ','2027/01/01','2027年1月1日（自動復帰予定／12月20日に事前確認）',[
    ['2026/11/01','休会開始（2か月間・出張のため）'],['2026/10/18','店頭にて休会届を受付（担当：弦森 いつき）']
  ]],
  ['G009','榎本 さくら','2027/01/01','2027年1月1日',[
    ['2026/11/01','休会開始（2か月間）'],['2026/10/20','店頭にて休会届を受付']
  ]],
  ['G021','佐久間 こう','2027/02/01','2027年2月1日',[
    ['2026/11/01','休会開始（3か月間）'],['2026/10/22','店頭にて休会届を受付']
  ]],
  ['G039','三浦 りお','2027/01/01','2027年1月1日',[
    ['2026/12/01','休会期間を確認'],['2026/11/01','休会開始（2か月間）']
  ]],
  ['G046','柳瀬 しょう','2027/03/01','2027年3月1日',[
    ['2026/11/01','休会開始（4か月間）'],['2026/10/26','店頭にて休会届を受付']
  ]]
];
const cohortExtras = [
  ['G039','三浦 りお','2026/05','デイタイム','休会','2027/01復帰予定'],
  ['G046','柳瀬 しょう','2026/07','フルタイム','休会','2027/03復帰予定'],
  ['G056','野沢 りお','2026/09','デイタイム','退会','—']
];
// The wireframe names the first page and the leave roster. Fill the other
// cohort records with demo-only member numbers for the pagination example.
const surnames = ['片瀬','榊','杉原','岸本','安西','野原','井川','小谷','宮原','新田','古賀'];
const givenNames = ['あき','ゆう','りん','かい','まい','けい','はる','さき'];
const supplemental = Array.from({length:87},(_,index) => [
  'G' + (101+index), surnames[Math.floor(index/8)] + ' ' + givenNames[index%8],
  `2025/${String(index%12+1).padStart(2,'0')}`,index%3 === 0 ? 'デイタイム' : 'フルタイム','利用可','—'
]);
const cohort = [...demoData.cohort,...cohortExtras,...supplemental];
const sampleEntries = [
  ...demoData.arrivals,
  ...supplemental.slice(0,33).map((row,index) => [`17:${String(59-index).padStart(2,'0')}`,row[0],row[1],'自主トレ'])
];
let data, ui;
function reset() {
  data = structuredClone(demoData);
  data.memberLogs = {G017:[
    ['2026/11/28 ｜ 担当：弦森 いつき','初回オリエンテーションの案内メールを送付'],
    ['2026/11/21 ｜ 担当：真白 けい','入会手続き完了。平日の夜に通いたいとのこと']
  ]};
  data.trialLogs = {'巡野 すい':[
    ['12/03 18:52 ｜ 弦森 いつき','体験完了。マシン操作に前向き。ご自宅でプラン確認後、金曜夕方に電話希望'],
    ['12/01 11:20 ｜ 真白 けい','Webから体験予約を受付。筋トレ初心者で基礎フォームを学びたいとのこと']
  ]};
  data.trialPlans = {'巡野 すい':{
    date:'2026-12-04T17:30',method:'電話',note:'金曜夕方に電話連絡（平日夜プランの空き状況と入会キャンペーンを案内）'
  }};
  data.handoffCompleted = new Set();
  data.memberCompleted = new Set();
  data.queue = structuredClone(waitingList);
  data.classLog = [['18:40','G024 佐伯 ゆう様の欠席を登録（予約 6席 → 5席、空き1席発生）']];
  data.passLogs = {G041:[
    ['2026/11/26 19:00 ｜ 担当：弦森 いつき','利用（−1回） ｜ 残 3 → 2回'],
    ['2026/11/19 19:00 ｜ 担当：弦森 いつき','利用（−1回） ｜ 残 4 → 3回']
  ]};
  data.reversible = {};
  data.checkIns = new Map();
  ui = {target:true,showValues:true,memberFilter:0,member:'G017',trial:'巡野 すい',classIndex:3,
    pass:'G041',passFilter:'すべて',keyword:'',membershipTab:0,status:'すべて',page:0,leave:'G032'};
}
const nightClass = () => data.classes[3];
const reservedSeats = () => data.classes.reduce((sum,row) => sum + parseInt(row[3],10),0);
const nightFull = () => parseInt(nightClass()[3],10) === 6;
const pendingHandoffs = () => data.handoffs.filter(row => !data.handoffCompleted.has(row[0])).length;
const gymStatus = value => chip(value,
  /^(体験済み|参加確定|利用可|引き継ぎ済み|対応済み)$/.test(value) ? 'good' :
    /期限間近|待ち|休会$|要声かけ|空き|30日以上/.test(value) ? 'warm' : '');
function dashboard() {
  const done = data.trials.filter(row => row[4] === '体験済み').length;
  const awaiting = data.trials.filter(row => row[4] === '来館待ち').length;
  const toggles = toolbar(
    checkbox('目安ライン（50人）を表示',ui.target,value => { ui.target = value; render(); }) +
    checkbox('日別数値を表示',ui.showValues,value => { ui.showValues = value; render(); })
  );
  const chart = panel('直近7日間の来館人数','<p class="muted">12月3日は19:00時点の人数</p>' + toggles +
    lineChart('直近7日間の来館人数',visits,{target:ui.target ? 50 : 0,showValues:ui.showValues}) +
    `<div class="legend"><span><i style="background:#52A0D6"></i>来館人数</span>${ui.target ? '<span><i style="background:#F79A2B"></i>目安50人・達成率76％</span>' : ''}</div>`);
  const checks = tasks([
    ['要声かけ','入会直後の会員へ声かけ','峰瀬 りく様（G017）は入会12日目で来館1回です','#member-outreach?id=G017','詳細を見る',data.memberCompleted.has('G017')],
    ['引き継ぎ','体験後の連絡を引き継ぐ','巡野 すい様は金曜夕方に電話をご希望です','#trials?id=' + encodeURIComponent('巡野 すい'),'対応待ちを開く',data.handoffCompleted.has('巡野 すい')],
    ['空き1席',nightFull() ? '夜のストレッチの参加が確定しました' : '夜のストレッチに空きが1席出ました',
      `20:00開始の回／順番待ち ${data.queue.length}人`,'#classes?id=20:00','順番待ちへ',nightFull()]
  ]);
  const entries = data.arrivals.map(row => ({
    cells:row.map(esc),href:row[1] === 'G017' ? '#member-outreach?id=G017' : '#passes?id=' + row[1]
  }));
  return hero('本日の来館状況（19:00時点）','今日の来館',38,'人','1日の目安 50人に対して 76％（同じ日の再入館は1人として集計）',
    76,'#member-outreach','会員への声かけを開く') + metrics([
    ['今日の体験予約',data.trials.length + '件',`来館済み ${done}件・これから ${awaiting}件`,1],
    ['今日のレッスン予約',reservedSeats() + '席',`全24席（夜のストレッチ ${nightFull() ? '満席' : '1席空き'}）`,4],
    ['11月の会員継続率','92％','月初100人中92人が月末も利用可',5]
  ]) + `<div class="duo">${chart}${checks}</div>` +
    panel('直近の入館',table(['時刻','会員番号','氏名','利用内容'],entries));
}
function memberOutreach(params) {
  const fromDashboard = params.has('id');
  const labels = ['すべて (8)','入会直後・来館1回以下 (3)','30日以上来館なし (4)','対象外・休会中 (1)'];
  const matches = [() => true,row => row[6].startsWith('入会直後'),row => row[6].startsWith('30日'),row => row[0] === 'G032'];
  const filter = fromDashboard ? 0 : ui.memberFilter;
  const visible = data.members.filter(matches[filter]);
  const current = visible.find(row => row[0] === (params.get('id') || ui.member)) || visible[0];
  const update = () => { if (fromDashboard) location.hash = 'member-outreach'; else render(); };
  const reconcile = () => {
    const known = new Set([...cohort,...data.newcomers,...data.members,...data.passes].map(row => row[0]));
    data.checkIns = new Map(sampleEntries.filter(row => known.has(row[1])).map(row => [row[1],row]));
    for (const row of data.members) {
      if (row[0] !== 'G032' && data.checkIns.has(row[0])) row[3] = '2026/12/03';
    }
    render();
  };
  const filters = toolbar(segments(labels.map((label,index) => [index,label]),filter,value => { ui.memberFilter = value; update(); },'区分') +
    button('入館ファイル（38人分）を照合',reconcile,'primary'));
  const result = data.checkIns.size ? `<div class="notice">${data.checkIns.size}人分の入館記録を照合しました（G017の本日の入館を確認済み／休会中のG032は対象外のまま除外）</div>` : '';
  const list = table(['会員番号','氏名','入会日','最終来館','来館回数','次の確認日','区分・状態'],visible.map(row => ({
    cells:[...row.slice(0,6).map(esc),gymStatus(data.memberCompleted.has(row[0]) ? '対応済み' : row[6])],
    selected:row === current,onClick:() => { ui.member = row[0]; ui.memberFilter = filter; update(); }
  })));
  const [id,name,joined,last,visitsCount,,category] = current;
  const left = panel('対応一覧',filters + result + list);
  if (id === 'G032') return split(left,panel(id + ' ' + name,
    '<p class="notice">休会中のため声かけ対象外です（最終来館：34日前 ／ 休会期間：2026/11/01〜12/31）</p>'));
  const history = data.memberLogs[id] || [];
  const isRiku = id === 'G017';
  const overview = `<div class="summary">${gymStatus('利用可')}${isRiku ? ' フルタイム会員' : ''}
    <p>入会：${joined}${isRiku ? '（入会12日目）' : ''} ／ 来館：${visitsCount}<br>${isRiku ? '入会14日以内・来館1回以下のため声かけ対象' : category}</p></div>`;
  const seen = isRiku ? [['2026/12/03 18:47','自主トレ（本日初回利用）']] : last === '来館なし' ? [] : [[last,'最終来館']];
  const formHtml = form(`<label>対応内容<textarea name="note" required placeholder="声かけ内容や次回の目標を入力（例：本日18:47に来館中。器具の使い方を声かけし、次回12/7の来館を予定）"></textarea></label>
    <label>次回確認日<input type="date" name="next" value="2026-12-10" required></label>${submitButton('対応履歴を記録する')}`,values => {
    const note = values.get('note').trim();
    if (!note) return;
    current[5] = values.get('next').replaceAll('-','/');
    data.memberCompleted.add(id);
    (data.memberLogs[id] ??= []).unshift(['2026/12/03 19:00 ｜ 担当：弦森 いつき',note]);
    render();
    toast('対応履歴を記録しました');
  });
  return split(left,panel(id + ' ' + name,overview + block(`直近の入館履歴（${seen.length}件）`,log(seen)) +
    block(`対応履歴（${history.length}件）`,log(history)) + block('声かけ記録を追加',formHtml)));
}
function trials(params) {
  const name = params.get('id') || ui.trial;
  const chosen = data.trials.find(row => row[1] === name);
  const handoff = data.handoffs.find(row => row[0] === name);
  const selectTrial = value => {
    ui.trial = value;
    if (params.has('id')) location.hash = 'trials';
    else render();
  };
  const todays = table(['時刻','氏名','体験内容','担当','来館状態'],data.trials.map(row => ({
    cells:[...row.slice(0,4).map(esc),gymStatus(row[4])],selected:row === chosen,onClick:() => selectTrial(row[1])
  })));
  const outstanding = table(['氏名','体験日','連絡期限','希望手段・時間帯','引き継ぎ担当','状態'],data.handoffs.map(row => ({
    cells:[...row.map(esc),gymStatus(data.handoffCompleted.has(row[0]) ? '引き継ぎ済み' : '連絡待ち')],
    selected:row === handoff,onClick:() => selectTrial(row[0])
  })));
  const left = panel(`今日の体験予約（${data.trials.length}件）`,todays) +
    panel(`体験後の対応待ち（${pendingHandoffs()}件）`,outstanding);
  if (!chosen && !handoff) return split(left,panel('体験予約の詳細','<p class="empty">体験予約を選択してください。</p>'));
  const status = chosen?.[4] || '体験済み';
  const person = chosen?.[3] || handoff[4];
  const history = data.trialLogs[name] || [];
  const plan = data.trialPlans[name] || {date:'',method:handoff?.[3].startsWith('LINE') ? 'LINE' : '電話',note:''};
  const overview = `<div class="summary">${gymStatus(status)} <strong>${name}</strong><p>${chosen ?
    `12/03（木）${chosen[0]} ${name === '巡野 すい' ? '筋トレ体験' : chosen[2]}` : handoff[1]}<br>担当：${person}${handoff ? '<br>希望手段・時間帯：'+handoff[3] : ''}</p></div>`;
  const save = form(`<div class="actions" role="group" aria-label="来館状態">${['体験済み','来館待ち','キャンセル'].map(value =>
    `<label class="check"><input type="radio" name="status" value="${value}" ${value === status ? 'checked' : ''}>${value}</label>`).join('')}</div>
    <label>連絡予定日時<input type="datetime-local" name="date" value="${esc(plan.date)}"></label>
    <label>希望手段<select name="method">${optionList(['電話','LINE','メール'],plan.method)}</select></label>
    <label>引き継ぎメモ<textarea name="note">${esc(plan.note)}</textarea></label>
    ${submitButton('体験結果・連絡予定を保存')}`,values => {
    const date = values.get('date');
    const method = values.get('method');
    const note = values.get('note');
    const next = values.get('status');
    if (chosen) chosen[4] = next;
    data.trialPlans[name] = {date,method,note};
    let message = '来館状態を「' + next + '」に更新';
    if (date) {
      const [,month,day,time] = date.split(/[-T]/);
      message = `連絡予定（${Number(month)}/${Number(day)} ${time} ${method}）を確定`;
      if (handoff) data.handoffCompleted.add(name);
    } else {
      data.handoffCompleted.delete(name);
    }
    (data.trialLogs[name] ??= []).unshift([`12/03 19:00 ｜ ${person}`,message + (note ? ' ／ ' + note : '')]);
    render();
    toast('体験結果・連絡予定を保存しました');
  });
  return split(left,panel(name,overview + block(`引き継ぎ履歴（${history.length}件）`,log(history)) +
    block('体験結果・連絡予定を記録',save)));
}
function classes(params) {
  const linked = data.classes.findIndex(row => row[0] === params.get('id'));
  const index = linked < 0 ? ui.classIndex : linked;
  const current = data.classes[index];
  const [time,name,person,seats,waiting,status] = current;
  const cards = `<div class="cards four">${data.classes.map((row,i) =>
    `<button class="card-button ${i === index ? 'selected' : ''}" type="button" aria-pressed="${i === index}" data-click="${action(() => {
      ui.classIndex = i;
      if (params.has('id')) location.hash = 'classes';
      else render();
    })}"><strong>${row[0]}　${row[1]}</strong><small>${row[2]}</small><span>予約 ${row[3]} ／ 待ち ${row[4]}</span>${gymStatus(row[5])}</button>`).join('')}</div>`;
  const top = panel('今日のレッスン（4本・全24席）',cards);
  if (index !== 3) return split(top,panel(time + ' ' + name,`<p class="summary">担当：${person}<br>予約 ${seats} ／ 順番待ち ${waiting}<br>${gymStatus(status)}</p>`));
  const roster = table(['席順','会員番号','氏名','予約経路','状態'],data.roster.map(row => ({
    cells:[...row.slice(0,4).map(esc),gymStatus(row[4])]
  })));
  const confirm = row => {
    if (nightFull() || data.queue[0] !== row) return;
    const count = parseInt(nightClass()[3],10)+1;
    nightClass()[3] = count + '／6席';
    nightClass()[5] = '満席';
    data.queue.shift();
    nightClass()[4] = data.queue.length + '人';
    data.roster.splice(count-1,0,[String(count),row[1],row[2],'順番待ち','参加確定']);
    data.classLog.unshift(['19:00',`${row[1]} ${row[2]}様を案内し参加確定`]);
    render();
    toast(`${row[2]}様の参加を確定しました`);
  };
  const queue = data.queue.map((row,i) => `<li>${chip('待ち'+row[0]+'番','warm')} <strong>${row[1]} ${row[2]}</strong>
    <small>${row[3]}</small>${button('参加を確定する',() => confirm(row),'primary',nightFull() || i !== 0)}</li>`).join('');
  return split(top + panel(time + ' ' + name + 'の予約一覧',roster),
    panel('空き枠カード',`<p class="summary"><strong>20:00 夜のストレッチ：${nightFull() ? '満席（空きなし）' : '空き 1席'}</strong>
    <br>${nightFull() ? '順番待ちから参加を確定しました' : 'G024 佐伯 ゆう様の欠席登録により1席空きました'}</p>` +
    block(`順番待ちリスト（${data.queue.length}人）`,`<ul class="log">${queue}</ul>`) +
    block(`案内履歴（${data.classLog.length}件）`,log(data.classLog))));
}
function passes(params) {
  const passStatus = ['すべて','利用可','期限間近','期限切れ'];
  const filter = params.has('id') ? 'すべて' : ui.passFilter;
  const keyword = params.has('id') ? '' : ui.keyword;
  const options = passStatus.map(status => [status,`${status} (${data.passes.filter(row => status === 'すべて' || row[5] === status).length})`]);
  const rows = data.passes.filter(row => (filter === 'すべて' || row[5] === filter) &&
    row.slice(0,2).some(item => item.replaceAll(' ','').toLowerCase().includes(keyword.replaceAll(' ','').toLowerCase())));
  const current = rows.find(row => row[0] === (params.get('id') || ui.pass)) || rows[0];
  const update = () => { if (params.has('id')) location.hash = 'passes'; else render(); };
  const filters = toolbar(search('会員番号・氏名で検索',keyword,value => { ui.keyword = value; ui.passFilter = filter; update(); }) +
    segments(options,filter,value => { ui.passFilter = value; ui.keyword = keyword; update(); },'券の状態'));
  const list = table(['会員番号','氏名','券種','残数','有効期限','状態'],rows.map(row => ({
    cells:[...row.slice(0,5).map(esc),gymStatus(row[5])],selected:row === current,onClick:() => {
      ui.pass = row[0]; ui.passFilter = filter; ui.keyword = keyword; update();
    }
  })));
  const left = panel('回数券一覧',filters + list);
  if (!current) return split(left,panel('回数券の詳細','<p class="empty">該当する回数券はありません。</p>'));
  const [id,name,type,balance,expiry,status] = current;
  const [remaining,capacity] = balance.split('／').map(value => parseInt(value,10));
  const expired = status === '期限切れ';
  const expiryDate = expiry.split('/').map(Number);
  const days = (Date.UTC(expiryDate[0],expiryDate[1]-1,expiryDate[2]) - Date.UTC(2026,11,3))/86400000;
  const history = data.passLogs[id] || [];
  const dateLabel = `${expiryDate[0]}年${expiryDate[1]}月${expiryDate[2]}日まで${expired ? '' : `（あと${days}日）`}`;
  const change = delta => {
    if (expired || (delta < 0 ? remaining === 0 : !data.reversible[id])) return;
    const newCount = remaining + delta;
    const title = delta < 0 ? '利用（−1回）' : '取り消し（＋1回）';
    data.reversible[id] = (data.reversible[id] || 0) - delta;
    current[3] = `${newCount}／${capacity}回`;
    (data.passLogs[id] ??= []).unshift(['2026/12/03 19:00 ｜ 担当：弦森 いつき',`${title} ｜ 残 ${remaining} → ${newCount}回`]);
    render();
    toast(delta < 0 ? '回数券の1回利用を記録しました' : '直前の利用を取り消しました');
  };
  return split(left,panel(id + ' ' + name,`<div class="summary"><strong>${type}</strong> ${gymStatus(status)}
    <p>残り ${remaining}回（全${capacity}回）<br>${dateLabel}</p>
    <div class="track" role="progressbar" aria-label="回数券の残数" aria-valuemax="${capacity}" aria-valuenow="${remaining}"><i style="width:${remaining/capacity*100}%"></i></div></div>
    ${expired ? `<p class="notice">有効期限（${expiry}）を過ぎているため利用できません。継続利用をご希望の場合は新規購入をご案内ください。</p>` : ''}
    ${block('回数券の操作',`<div class="actions">${button('1回利用を記録する',() => change(-1),'primary',expired || remaining === 0)}
    ${button('直前の利用を取り消す',() => change(1),'',expired || !data.reversible[id])}</div>`)}
    ${block('利用履歴',log(history))}`));
}
function membership() {
  const chart = panel('月別の会員継続率（6〜11月）',
    lineChart('月別の会員継続率',data.trend.map(row => [row[0],parseInt(row[3],10)]),
      {min:88,max:100,ticks:[88,92,96,100],unit:'％'}) +
    '<p class="muted">継続率 ＝ 月初在籍会員のうち、月末時点でも利用可能な人数の割合（当月入会は集計外）</p>');
  const tabs = segments([[0,'11月の月初会員一覧（100件・集計対象）'],[1,'11月の当月入会（7件・集計外）']],ui.membershipTab,value => {
    ui.membershipTab = value;
    render();
  },'会員一覧の集計対象');
  const options = ['すべて','利用可','休会','退会'].map(status => [status,status === 'すべて' ? status :
    `${status} (${cohort.filter(row => row[4] === status).length})`]);
  const filtered = cohort.filter(row => ui.status === 'すべて' || row[4] === ui.status);
  const start = ui.page * 10;
  const selectLeave = id => { ui.leave = id; render(); };
  const cohortTable = table(['会員番号','氏名','入会月','プラン','11月末区分','備考'],filtered.slice(start,start+10).map(row => ({
    cells:[...row.slice(0,4).map(esc),gymStatus(row[4]),esc(row[5])],
    onClick:row[4] === '休会' ? () => selectLeave(row[0]) : undefined,selected:row[0] === ui.leave
  })));
  const pagination = `<div class="toolbar block">${button('前へ',() => { ui.page--; render(); },'',ui.page === 0)}
    <small>${start+1}〜${Math.min(start+10,filtered.length)}件 / 全${filtered.length}件</small>
    ${button('次へ',() => { ui.page++; render(); },'',start+10 >= filtered.length)}</div>`;
  const list = panel(ui.membershipTab === 0 ? '11月の月初会員一覧' : '11月の当月入会',
    toolbar(tabs) + (ui.membershipTab === 0 ?
      toolbar(segments(options,ui.status,value => { ui.status = value; ui.page = 0; render(); },'月末区分')) + cohortTable + pagination :
      table(['会員番号','氏名','入会日','プラン','集計扱い'],plainRows(data.newcomers))));
  const [id,name,,returnLabel,history] = leave.find(row => row[0] === ui.leave);
  const breakdown = `<div class="cards breakdown">${options.slice(1).map(([status]) =>
    `<div class="summary">${gymStatus(status)}<strong>${cohort.filter(row => row[4] === status).length}人</strong></div>`).join('')}</div>`;
  const leaveList = table(['会員番号','氏名','復帰予定'],leave.map(row => ({
    cells:row.slice(0,3).map(esc),onClick:() => selectLeave(row[0]),selected:row[0] === id
  })));
  return split(chart + list, panel('11月末の内訳（月初100人基準）',breakdown) +
    panel('休会中の会員一覧（5件）',leaveList) +
    panel(id + ' ' + name,`<div class="summary"><strong>復帰予定日</strong><p>${returnLabel}</p></div>` + block('異動履歴（2件）',log(history))));
}
reset();
start({
  reset,
  views:{
    home:['ダッシュボード',dashboard],
    'member-outreach':['会員への声かけ',memberOutreach],
    trials:['体験予約・連絡',trials],
    classes:['レッスン・順番待ち',classes],
    passes:['回数券',passes],
    membership:['継続・休会',membership]
  },
  badges:() => ({
    'member-outreach':data.members.length-1-data.memberCompleted.size,trials:pendingHandoffs(),
    classes:nightFull() ? 0 : 1,passes:data.passes.filter(row => row[5] === '期限間近').length
  })
});
