const staff = ['糸澄 まどか', '絹守 すず', '織丘 せり'];
const menus = ['カット（60分）','カット＋透明感カラー（90分）','根元カラー（60分）','トリートメント＋ブロー（60分）'];
const colors = ['#52A0D6','#223965','#9C89C9'];
const dates = {
  today:['12月5日（土）','12/5'], tomorrow:['12月6日（日）','12/6'], future:['12月8日（火）','12/8']
};
const waitingSlots = [
  ['today','15:00–16:00',staff[0],'2番席','60分',[0,1],'本日・要案内'],
  ['tomorrow','11:00–12:00',staff[1],'3番席','60分',[2,3],'明日'],
  ['future','13:30–15:00',staff[2],'1番席','90分',[4],'空きあり']
];
let data, ui;
function reset() {
  data = structuredClone(demoData);
  data.tomorrow = [];
  data.filled = {};
  data.notes = {'紡木 ゆら':[
    ['2026/10/24 ｜ カット＋透明感カラー ｜ 糸澄 まどか','7トーンのベージュ、前髪は眉下。毛先の乾燥がやや気になるため軽めのオイルで仕上げ。'],
    ['2026/09/05 ｜ カット＋トリートメント ｜ 糸澄 まどか','鎖骨下3cmのレイヤー。結べる長さを残す希望。分け目は左寄り。'],
    ['2026/07/18 ｜ カット＋透明感カラー ｜ 糸澄 まどか','8トーンのアッシュベージュ。赤みが出やすいため補色を少し強めに配合。']
  ]};
  data.contacts = {'霞野 りと':[
    ['2026/10/14 ｜ 来店時メモ','次回は11月末ごろに根元カラー予定とお話し済み'],
    ['2026/08/25 ｜ LINE連絡','根元カラーのご案内を送付 → 8/29に予約確定']
  ]};
  ui = {series:-1, channel:'すべて', showCancelled:true, menus:{}, client:'紡木 ゆら', keyword:'', staff:'すべて',
    outreach:'未対応', contact:'霞野 りと', slot:0, slip:'B014', importResult:''};
}
const cancelled = row => row[7].startsWith('キャンセル');
const activeToday = () => data.today.filter(row => !cancelled(row));
const currency = value => value.toLocaleString('ja-JP') + '円';
const numeric = value => Number(value.replace(/[^0-9]/g,''));
const sum = rows => rows.reduce((total,row) => total + numeric(row[6]),0);
const byCategory = category => data.sales.filter(row => row[5] === category);
const slipCount = () => new Set(data.sales.map(row => row[0])).size;
const pending = () => data.outreach.filter(row => row[5] === '未対応');
const timeMinutes = time => Number(time.slice(0,2)) * 60 + Number(time.slice(3,5));
const times = row => row[1].split('–').map(timeMinutes);
function intersects(row, start, finish) {
  const [from,to] = times(row);
  return !cancelled(row) && from < finish && to > start;
}
const scheduleLink = (day, id = '') => `#schedule?day=${day}${id ? '&id=' + id : ''}`;
const matching = slot => waitingSlots[slot][5].map(index => data.waiting[index])
  .filter(row => !['今回辞退','予約確定'].includes(row[5]));
function changedBooking(day, row, message) {
  const [time] = row[1].split('–');
  const short = dates[day][1] + ' ' + time;
  const name = row[4];
  const client = data.clients.find(item => item[0] === name);
  const contact = data.outreach.find(item => item[0] === name);
  if (client) client[4] = short;
  if (contact) { contact[4] = short; contact[5] = '予約済み'; }
  data.updates.unshift(['13:30', dates[day][0].split('（')[0] + ' ' + time, name, row[2],message]);
}
function barChart(bookings) {
  const buckets = Array.from({length:7}, () => [0,0,0]);
  for (const row of bookings) buckets[Number(row[1].slice(0,2))-10][staff.indexOf(row[2])]++;
  const count = ui.series === -1 ? bookings.length : bookings.filter(row => row[2] === staff[ui.series]).length;
  const svg = `<svg class="chart" viewBox="0 0 600 176" role="img" aria-label="${esc(buckets.map((row,i) => (10+i) + '時台：' + row.join('・') + '件').join('、'))}">
    ${[0,1,2,3].map(tick => `<line class="gridline" x1="32" x2="586" y1="${144-tick*39}" y2="${144-tick*39}"/><text x="21" y="${148-tick*39}" text-anchor="end">${tick}</text>`).join('')}
    ${buckets.map((bucket,index) => {
      let base = 144;
      const x = 48 + index * 80;
      const bars = bucket.map((value,series) => {
        base -= value * 39;
        return value ? `<rect x="${x}" y="${base}" width="38" height="${value*39}" fill="${colors[series]}" opacity="${ui.series === -1 || ui.series === series ? 1 : .23}"><title>${10+index}時台・${staff[series]}：${value}件</title></rect>` : '';
      });
      return bars.join('') + `<text x="${x+19}" y="164" text-anchor="middle">${10+index}時台</text>`;
    }).join('')}</svg>`;
  const toggles = segments([[-1,'すべて表示'],...staff.map((person,index) => [index,person.split(' ')[0]])],ui.series,value => { ui.series = value; render(); },'担当者別の表示');
  return panel('時間帯別・担当者別の予約件数', `<p class="muted">横軸：予約開始時刻 ／ 縦軸：件数（合計 ${bookings.length}件）</p>
    ${svg}<div class="legend">${staff.map((name,i) => `<span><i style="background:${colors[i]}"></i>${name}</span>`).join('')}</div>`,
  toggles + (ui.series < 0 ? '' : chip(`${staff[ui.series]}：${count}件`)));
}
function dashboard() {
  const bookings = activeToday();
  const completed = bookings.filter(row => row[7] === '施術完了').length;
  const unresolved = pending();
  const unclassified = byCategory('未分類').length;
  const percent = Math.round(bookings.length / 15 * 100);
  const candidates = matching(0);
  const waitingDone = Boolean(data.filled[0]) || !candidates.length;
  const tasksHtml = tasks([
    ['要対応','15時のキャンセル枠をご案内',waitingDone ? '糸澄 まどか・60分枠（2番席）／案内対応が完了しました' : `糸澄 まどか・60分枠（2番席）／お待ち候補 ${candidates.length}人`,'#waitlist?slot=0','キャンセル待ちへ',waitingDone],
    ['要確認',unresolved.length ? `来店の目安を過ぎた方が${unresolved.length}人います` : '来店のお声かけの対応が完了しました',
      unresolved.length ? `${unresolved[0][0]}様は前回から${parseInt(unresolved[0][3],10)}日経過しています` : '未対応のお客さまは0人です','#outreach?filter=initial','未対応を見る',!unresolved.length],
    ['未設定',unclassified ? '売上区分が未設定の商品が1品あります' : 'ひだまりバームの売上区分を設定しました','ひだまりバーム（2,400円）／伝票 B014','#sales?id=B014','伝票を開く',!unclassified]
  ]);
  const updates = data.updates.slice(0,4).map(row => {
    const day = Object.keys(dates).find(key => row[1].startsWith(dates[key][0].split('（')[0]));
    const booking = data[day].find(item => item[4] === row[2]);
    return {cells:row.map(esc),href:scheduleLink(day,booking[0])};
  });
  return hero('本日の予約状況','今日の予約',bookings.length,'件',`1日の目安 15件に対して ${percent}％（キャンセル済み ${data.today.filter(cancelled).length}件）`,
    percent,'#schedule','予約・空き枠を開く') + metrics([
      ['施術完了',completed+'件',`本日の残り予約 ${bookings.length-completed}件`,1],
      ['お声かけ未対応',unresolved.length+'人','来店目安を過ぎたお客さま',3],
      ['取り込み済み売上',currency(sum(data.sales)),`当日${slipCount()}伝票（未分類 ${unclassified}品${unclassified ? 'あり' : ''}）`,5]
    ]) + `<div class="duo">${barChart(bookings)}${tasksHtml}</div>` +
    panel('直近の予約更新',table(['更新時刻','予約日時','お客さま','担当','変更内容'],updates),'<small>行をクリックすると予約・空き枠の該当日を開きます</small>');
}
function schedule(params) {
  const day = Object.hasOwn(dates,params.get('day')) ? params.get('day') : 'today';
  const bookings = data[day];
  const selected = bookings.find(row => row[0] === params.get('id'));
  const visible = bookings.filter(row => ui.showCancelled || !cancelled(row));
  const controls = toolbar(segments(Object.entries(dates).filter(([key]) => key !== 'tomorrow' || data.tomorrow.length || day === key)
    .map(([key,[label]]) => [key,label + (key === 'today' ? '本日' : '')]),day,key => { location.hash = scheduleLink(key); },'日付') +
    segments(['すべて','ネット','LINE','電話'].map(name => [name,name]),ui.channel,value => { ui.channel = value; render(); },'受付経路') +
    checkbox('キャンセル履歴表示',ui.showCancelled,value => { ui.showCancelled = value; render(); }) +
    `<small>${visible.filter(row => ui.channel === 'すべて' || row[6] === ui.channel).length}件</small>`);
  const axis = Array.from({length:16},(_,i) => `<span style="top:${Math.min(i*60,884)}px">${10+Math.floor(i/2)}:${i%2 ? '30' : '00'}</span>`).join('');
  const calendar = `<div class="table-wrap"><div class="calendar"><div></div>${staff.map(name => `<div class="calendar-head">${chip(name,'staff')}</div>`).join('')}
    <div class="calendar-axis">${axis}</div>${staff.map(name => `<div class="calendar-lane">${visible.filter(row => row[2] === name).map(row => {
      const [start,end] = times(row);
      const kind = `${cancelled(row) ? ' cancelled' : ''}${row === selected ? ' selected' : ''}${ui.channel !== 'すべて' && row[6] !== ui.channel ? ' dim' : ''}`;
      return `<a class="card-button booking${kind}" href="${scheduleLink(day,row[0])}" style="top:${(start-600)*2}px;height:${(end-start)*2-3}px" ${row === selected ? 'aria-current="true"' : ''}>
      <strong>${row[1]}</strong><strong>${row[4]}</strong><span>${row[5]}</span><span>${row[3]} ／ ${row[6]}</span>${chip(row[7],cancelled(row) ? 'warm' : row[7] === '施術完了' ? 'good' : '')}</a>`;
    }).join('')}</div>`).join('')}</div></div>`;
  const minute = selected ? times(selected)[0] : day === 'today' ? 810 : 660;
  const seats = [1,2,3].map(index => {
    const seat = index + '番席';
    const booked = bookings.find(row => row[3] === seat && intersects(row,minute,minute+1));
    const next = bookings.filter(row => row[3] === seat && !cancelled(row) && times(row)[0] > minute).sort((a,b) => times(a)[0]-times(b)[0])[0];
    return [seat,booked ? `使用中（${booked[1]} ${booked[4]}／${booked[2].split(' ')[0]}）` : next ? `空き（次回 ${next[1].slice(0,5)} ${next[4]}）` : '空き'];
  });
  const seatPanel = panel('施術席の使用状況（全3席）',log(seats));
  const detail = selected ? bookingDetail(selected,bookings) : '<p class="empty">予約カードを選ぶと詳細を表示します。</p>';
  return split(panel('2026年' + dates[day][0],controls + calendar),seatPanel + panel('選択中の予約詳細・日時変更',detail));
}
function bookingDetail(row, bookings) {
  const menu = ui.menus[row[0]] || row[5];
  const overview = `<div class="summary"><strong>${row[4]}</strong><br>${row[1]} ／ ${row[3]} ／ ${row[6]}<br>${row[5]}<br>${chip(row[2],'staff')} ${chip(row[7])}</div>`;
  if (row[0] !== 'R22') return overview;
  if (row[7] === '予約確定') return overview;
  const duration = menu.includes('90分') ? 90 : 60;
  const options = [840,900].map((minute,index) => {
    const busy = bookings.filter(other => other !== row && intersects(other,minute,minute+duration));
    const available = !busy.some(other => other[2] === row[2]) && !busy.some(other => other[3] === '2番席');
    const end = minute + duration;
    const interval = `${minute/60}:00–${Math.floor(end/60)}:${end%60 ? '30' : '00'}`;
    return {available,interval,index};
  });
  return overview + block('変更候補枠の照合結果',form(`
    <label>メニュー ${select('メニュー',menus,menu,value => { ui.menus[row[0]] = value; render(); })}</label>
    ${options.map(({available,interval,index}) => `<label class="summary"><span><input type="radio" name="slot" value="${index}" ${available ? 'checked' : 'disabled'}>
      12月8日（火）${interval} ${chip(available ? '案内可（2番席）' : '満席',available ? 'good' : 'warm')}</span>
      <small>${available ? `勤務・所要${duration}分・2番席の空きを確認済み` : '14時は1〜3番席すべて予約済み、糸澄も施術中のため案内不可'}</small></label>`).join('')}
    ${submitButton('選んだ枠へ予約を変更する')}`,values => {
    const option = options[Number(values.get('slot'))];
    if (!option?.available) return;
    row[1] = option.interval;
    row[3] = '2番席';
    row[5] = menu;
    row[7] = '予約確定';
    changedBooking('future',row,'予約日時を変更');
    render();
    toast('紡木 ゆら様の予約を12月8日 15:00（2番席）へ変更しました');
  }));
}
function clients() {
  const visible = data.clients.filter(row => (ui.staff === 'すべて' || row[2].startsWith(ui.staff)) &&
    [row[0],row[3]].some(value => value.replaceAll(' ','').includes(ui.keyword.replaceAll(' ',''))));
  const current = visible.find(row => row[0] === ui.client) || visible[0];
  const filters = toolbar(search('氏名・メニューで検索',ui.keyword,value => { ui.keyword = value; render(); }) +
    select('担当',['すべて',...staff.map(name => name.split(' ')[0])],ui.staff,value => { ui.staff = value; render(); }));
  const list = table(['氏名','最終来店','担当','前回メニュー','次回予約'],visible.map(row => ({
    cells:[esc(row[0]),row[1],chip(row[2],'staff'),esc(row[3]),row[4]],
    selected:row === current,onClick:() => { ui.client = row[0]; render(); }
  })));
  if (!current) return split(panel('顧客一覧（8人）',filters + list),panel('お客さま詳細','<p class="empty">該当するお客さまはいません。</p>'));
  const [name,last,person,previous,next] = current;
  const history = data.notes[name] || [];
  const detail = `<div class="summary">${chip(person,'staff')}<p>最終来店 ${last} ／ 次回予約 ${next}${name === '紡木 ゆら' ? ` ／ 来店回数 ${history.length}回` : ''}</p></div>` +
    block(`来店履歴・仕上がりメモ（${history.length}件）`,log(history)) +
    block('今日の仕上がりメモを追加',form(`<small>2026/12/05（当日記録）</small>
      <label>メニュー<select name="menu">${optionList([...new Set([previous,...menus])],previous)}</select></label>
      <label>仕上がりメモ<textarea name="note" required placeholder="仕上がりの配合やご希望を記入（例：顔まわりは長めを希望）"></textarea></label>
      <div class="actions">${button('見本を入力',() => { const field = $('textarea[name="note"]'); field.value = '顔まわりは長めを希望'; field.focus(); })}${submitButton('記録を追加する')}</div>`,
    values => {
      const note = values.get('note').trim();
      if (!note) return;
      (data.notes[name] ??= []).unshift([`2026/12/05 ｜ ${values.get('menu')} ｜ ${person}`,note]);
      current[1] = '2026/12/05';
      render();
      toast('仕上がりメモを追加しました');
    }));
  return split(panel('顧客一覧（8人）',filters + list),panel(name,detail));
}
function outreach(params) {
  const forceInitial = params.get('filter') === 'initial';
  const filter = forceInitial ? '未対応' : ui.outreach;
  const options = ['未対応','連絡済み','予約済み','案内不要','すべて'].map(status =>
    [status,`${status} (${data.outreach.filter(row => status === 'すべて' || row[5] === status).length})`]);
  const visible = data.outreach.filter(row => filter === 'すべて' || row[5] === filter);
  const current = visible.find(row => row[0] === (forceInitial ? '霞野 りと' : ui.contact)) || visible[0];
  const selectFilter = value => {
    ui.outreach = value;
    if (forceInitial) location.hash = 'outreach';
    else render();
  };
  const list = table(['氏名','前回メニュー','目安日数','経過日数','次回予約','対応状況'],visible.map(row => ({
    cells:[...row.slice(0,5).map(esc),chip(row[5],row[5] === '未対応' ? 'warm' : 'good')],
    selected:row === current,onClick:() => { ui.contact = row[0]; selectFilter(filter); }
  })));
  const left = panel('対象確認表（8人）',toolbar(segments(options,filter,selectFilter,'対応状況')) + list);
  if (!current) return split(left,panel('お客さま概要','<p class="empty">該当するお客さまはいません。</p>'));
  const [name,menu,goal,days,next,status] = current;
  const isRito = name === '霞野 りと';
  const history = data.contacts[name] || [];
  const message = isRito ? '霞野 りと様\n髪のアトリエ ひだまり・清澄白河店です。前回の根元カラーから約7週間が経ちました。そろそろ根元の伸びが気になる頃かと存じます。12月中旬のご予約も承っておりますので、ご都合のよいお日にちがありましたらお気軽にご返信ください。' :
    `${name}様\n髪のアトリエ ひだまり・清澄白河店です。次回の${menu}のご予約を承っております。ご都合のよいお日にちがありましたらお気軽にご返信ください。`;
  const overview = `<div class="summary">${chip(status,status === '未対応' ? 'warm' : 'good')}${isRito ? ' ' + chip(staff[0],'staff') : ''}
    <p>前回：${menu}${isRito ? '（2026/10/14）' : ''} ／ 目安：${goal}<br>経過：${isRito ? '52日（目安を7日超過）' : days} ／ ${isRito ? '希望連絡先：LINE' : '次回予約：' + next}</p></div>`;
  const record = nextStatus => {
    current[5] = nextStatus;
    (data.contacts[name] ??= []).unshift(['2026/12/05 13:30',nextStatus === '連絡済み' ? (isRito ? 'LINEでお声かけを送信' : 'お声かけを送信') : '案内不要として記録']);
    render();
    toast(`${name}様を${nextStatus}として記録しました`);
  };
  const copy = async element => {
    const field = $('#message');
    const value = field.value;
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      field.select();
      if (!document.execCommand('copy')) { toast('案内文を選択しました。コピーしてください'); return; }
    }
    element.textContent = 'コピーしました';
    toast('案内文をコピーしました');
    setTimeout(() => { element.textContent = '案内文をコピー'; },1600);
  };
  return split(left,panel(name,overview + block(`連絡履歴（${history.length}件）`,log(history)) +
    block('お声かけ案内文',`<textarea id="message" aria-label="お声かけ案内文">${esc(message)}</textarea><div class="actions">
    ${button('案内文をコピー',copy)}${button('連絡済みとして記録',() => record('連絡済み'),'primary',status !== '未対応')}
    ${button('案内不要にする',() => record('案内不要'),'',
      status !== '未対応')}</div>`)));
}
function waitlist(params) {
  const routeSlot = params.has('slot') ? Number(params.get('slot')) : ui.slot;
  const index = Object.hasOwn(waitingSlots,routeSlot) ? routeSlot : 0;
  const [day,interval,person,seat,duration] = waitingSlots[index];
  const contenders = matching(index);
  const candidate = contenders[0];
  const [start,end] = interval.split('–').map(timeMinutes);
  const occupied = data[day].some(row => intersects(row,start,end) && (row[2] === person || row[3] === seat));
  const slotLabel = dates[day][0] + interval;
  const cards = `<div class="cards">${waitingSlots.map(([date,time,staffName,seatName,length,,status],i) =>
    `<button type="button" class="card-button ${i === index ? 'selected' : ''}" aria-pressed="${i === index}" data-click="${action(() => {
      ui.slot = i;
      if (params.has('slot')) location.hash = 'waitlist';
      else render();
    })}"><strong>${dates[date][0]}${time}</strong><span>${staffName} ／ ${seatName}</span><span>${length} ／ 候補 ${data.filled[i] ? 0 : matching(i).length}人</span>${chip(data.filled[i] ? '案内完了' : status,data.filled[i] ? 'good' : i === 0 ? 'warm' : '')}</button>`).join('')}</div>`;
  const list = table(['受付順','お客さま','希望曜日・時間帯','指名','希望メニュー（所要）','状態'],data.waiting.map(row => ({
    cells:[...row.slice(0,5).map(esc),chip(row[5],row[5] === '案内待ち' ? 'warm' : row[5] === '予約確定' ? 'good' : '')],
    match:!data.filled[index] && contenders.includes(row)
  })));
  const main = panel('空いた枠（3件）',cards) + panel('キャンセル待ち登録一覧（6件）',list);
  const description = `<div class="summary"><strong>${slotLabel}</strong><br>${person} ／ ${seat} ／ ${duration}</div>` +
    (index === 0 ? '<p class="muted">※ 15:15〜の織丘担当（織瀬ゆの様）は1番席を使用するため、2番席でご案内できます。</p>' : '');
  if (data.filled[index] || !candidate) return split(main,panel('選択枠の条件',description +
    block('ご案内状況',chip(data.filled[index] ? '案内完了' : '候補なし',data.filled[index] ? 'good' : ''))));
  const initialMessage = '本日15:00〜16:00に糸澄担当の空きが出ました。根元カラー（60分）でご案内可能です。ご都合いかがでしょうか。';
  const contactMessage = index === 0 && candidate[0] === '1番' ? initialMessage :
    `${slotLabel}に${person.split(' ')[0]}担当の空きが出ました。${candidate[4]}でご案内可能です。ご都合いかがでしょうか。`;
  const accept = () => {
    if (occupied || data.filled[index]) return;
    const row = ['W0'+(index+1),interval,person,seat,candidate[1],candidate[4],'LINE','予約確定'];
    data[day].push(row);
    data.filled[index] = true;
    candidate[5] = '予約確定';
    changedBooking(day,row,'キャンセル待ちから確定');
    render();
    toast(`${candidate[1]}様の予約を確定し、予約表に反映しました`);
  };
  const refuse = () => {
    candidate[5] = '今回辞退';
    render();
    toast(`${candidate[1]}様の辞退を記録しました`);
  };
  const title = `案内する候補（現在 ${candidate[0].replace('番','')}番目／全${waitingSlots[index][5].length}人）`;
  return split(main,panel('選択枠の条件',description + block(title,
    `<p><strong>${candidate[0]}：${candidate[1]}</strong></p><small>${index === 0 && candidate[0] === '1番' ? 'LINE希望 ／ ' : ''}${candidate[4]} ／ ${candidate[3]}</small>
    ${occupied ? '<p class="notice">予約表上、この枠は使用中です。</p>' : ''}
    <label class="fields">連絡メモ・案内文<textarea>${esc(contactMessage)}</textarea></label>
    <div class="actions">${button('承諾・予約表に反映する',accept,'primary',occupied)}${button('辞退・次の候補を表示',refuse)}</div>`)));
}
function sales(params) {
  const selected = params.get('id') || ui.slip;
  const categories = ['施術','店販','未分類'];
  const summary = categories.map(category => byCategory(category));
  const cards = metrics(summary.map((rows,i) => [
    ['施術売上','店販売上','未分類'][i],currency(sum(rows)),`明細${rows.length}行${i === 2 && rows.length ? '・要設定' : ''}`,5
  ]));
  const list = table(['伝票番号','時刻','お客さま／種別','担当','明細内容','区分','金額'],data.sales.map(row => ({
    cells:[...row.slice(0,3).map(esc),chip(row[3],'staff'),esc(row[4]),chip(row[5],row[5] === '未分類' ? 'warm' : ''),row[6]],
    selected:row[0] === selected,onClick:() => {
      ui.slip = row[0];
      if (params.has('id')) location.hash = 'sales';
      else render();
    }
  })));
  const dayRows = [[data.days[0][0],slipCount()+'件',...summary.map(rows => currency(sum(rows))),currency(sum(data.sales))],...data.days.slice(1)];
  const left = cards + panel('本日の伝票一覧',`<div class="summary">当日${slipCount()}伝票 合計：<strong>${currency(sum(data.sales))}</strong></div>` + list) +
    panel('直近3日間の日別集計',table(['営業日','伝票数','施術売上','店販売上','未分類','合計'],plainRows(dayRows)));
  const lines = data.sales.filter(row => row[0] === selected);
  const unresolved = lines.find(row => row[5] === '未分類');
  const classify = unresolved ? block('売上区分を設定',form(
    `<div class="actions"><label class="check"><input type="radio" name="category" value="施術">施術</label>
    <label class="check"><input type="radio" name="category" value="店販" checked>店販</label></div>${submitButton('区分を確定する')}`,values => {
      unresolved[5] = values.get('category');
      render();
      toast('ひだまりバームの売上区分を確定しました');
    })) : '';
  const importPanel = panel('レジ明細ファイルの取り込み（見本）',`<p class="summary"><strong>pos_20261205_1330.csv</strong><br>
    2伝票：B014［登録済み］・B015［新規／桐生しほ・カット 6,000円］</p><div class="block">${button('見本ファイルを取り込む',() => {
      const sample = [
        ['B014',data.sales.filter(row => row[0] === 'B014')],
        ['B015',[['B015','13:30','桐生 しほ',staff[0],'カット','施術','6,000円']]]
      ];
      const existing = new Set(data.sales.map(row => row[0]));
      const imported = sample.filter(([id]) => !existing.has(id));
      const duplicates = sample.filter(([id]) => existing.has(id)).map(([id]) => id);
      data.sales.push(...imported.flatMap(([,rows]) => rows));
      ui.importResult = imported.length ? '取り込み完了：新規 1伝票（B015・6,000円）を追加 ／ 重複スキップ 1伝票（B014）' :
        `取り込み完了：新規 0伝票 ／ 重複スキップ ${duplicates.length}伝票（${duplicates.join('・')}）`;
      render();
      toast(ui.importResult);
    },'primary')}</div>${ui.importResult ? `<p class="notice">${esc(ui.importResult)}</p>` : ''}`);
  return split(left,panel('伝票 ' + selected,lines.length ? `<div class="summary">${lines[0][1]} ／ 担当：${lines[0][3]} ／ 合計 ${currency(sum(lines))}</div>` +
    log(lines.map(row => [row[5],`${row[4]} ｜ ${row[6]}`])) + classify : '<p class="empty">伝票を選択してください。</p>') + importPanel);
}
reset();
start({
  reset,
  views:{
    home:['ダッシュボード',dashboard],
    schedule:['予約・空き枠',schedule],
    'client-notes':['仕上がりメモ',clients],
    outreach:['来店のお声かけ',outreach],
    waitlist:['キャンセル待ち',waitlist],
    sales:['施術・店販売上',sales]
  },
  badges:() => ({schedule:activeToday().length,outreach:pending().length,
    waitlist:!data.filled[0] && matching(0).length ? 1 : 0,sales:byCategory('未分類').length})
});
