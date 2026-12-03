const minute = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
const clock = minutes => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const waitSeed = [6, 9, 11, 14, 8, 22, 31, 6, 10, 5, 7, 5];
const reminderSeed = [
  '12/03 13:45 ｜ 予約時刻を変更：10:00 → 11:00（前回案内済み時刻と差異があるため「再連絡が必要」へ自動切替）',
  '12/03 11:10 ｜ 前日確認を電話で案内済み（案内時刻：10:00）'
];
const nextSeed = [
  '2026/11/26 ｜ 診察後会計：12月第3週の再診予定。予定が確定する12月10日に電話連絡を希望',
  '2026/11/12 ｜ 電話連絡：前回予約の日時確認を実施（午前10時台の通話が繋がりやすい）'
];
let state;
function reset() {
  state = {
    data: structuredClone(samples), queue: ['A013', 'A014'], calls: {}, called: 'A012',
    receipt: 'A013', receiptTab: 0, chart: 0, hour: '10時台', day: 0, candidate: '11:20',
    next: 'P024', nextFilter: 1, nextLogs: { P024: [...nextSeed] },
    reminder: 'R118', reminderFilter: 0, reminderLogs: { R118: [...reminderSeed] }, imported: false
  };
  waitSeed.forEach((delay, index) => {
    const id = `A${String(index + 1).padStart(3, '0')}`;
    const receipt = state.data.receipts.find(row => row[0] === id);
    state.calls[id] = clock(minute(receipt[3]) + delay);
  });
}
const pending = () => state.data.next.filter(row => row[5] === '確認待ち').length;
const needsContact = row => /要連絡|再連絡/.test(row[4]);
const contacts = () => state.data.reminders.filter(needsContact).length;
const getReminder = id => state.data.reminders.find(row => row[0] === id);
const hourOf = time => `${Number(time.slice(0, 2))}時台`;
function waitStats() {
  return samples.summary.map(([hour]) => {
    const receipts = state.data.receipts.filter(row => hourOf(row[3]) === hour);
    const details = receipts.filter(row => state.calls[row[0]]).map(([id, , , time]) => {
      const called = state.calls[id];
      return [id, `${time} → ${called}`, minute(called) - minute(time)];
    }).reverse();
    const delays = details.map(row => row[2]).sort((a, b) => a - b);
    const middle = Math.floor(delays.length / 2);
    const median = !delays.length ? null : delays.length % 2 ? delays[middle] : (delays[middle - 1] + delays[middle]) / 2;
    return { hour, details, median, delays, missing: receipts.length - details.length };
  });
}
function waitChart(stats, mode, select) {
  const count = mode === 1;
  const values = stats.map(item => count ? item.details.length : item.median);
  const step = count ? 1 : 5;
  const max = Math.max(count ? 4 : 25, Math.ceil(Math.max(...values) / step) * step);
  return chart(stats.map(item => item.hour), [{ values, color: '#52A0D6', name: count ? '対象件数' : '中央値' }],
    { max, step, unit: count ? '件' : '分', select, selected: state.hour });
}
const calledTotal = stats => stats.reduce((total, item) => total + item.details.length, 0);
function openReceipt(id = 'A013') {
  state.receipt = id;
  state.receiptTab = 0;
}
function home() {
  const count = state.data.receipts.length;
  const percent = count * 5;
  const queue = state.queue;
  const target = state.data.next.find(row => row[0] === 'P024');
  const reminder = getReminder('R118');
  const stats = waitStats();
  const checks = [];
  if (queue.length) checks.push([`待ち${queue.length}人`, `呼び出し待ちが${queue.length}人います`,
    `受付番号 ${queue.join('・')}（案内順を確認してください）`, link('今日の受付へ', 'reception', () => openReceipt(queue[0]))]);
  if (target[5] === '確認待ち') checks.push(['要確認', '次回予約の担当を確認', '患者番号 P024は12月10日に電話連絡をご希望です',
    link('確認待ちを開く', 'next-booking', () => { state.next = 'P024'; state.nextFilter = 1; })]);
  if (needsContact(reminder)) checks.push(['再連絡', '変更後の時刻で再連絡が必要です', `予約番号 R118は12月4日 ${reminder[1]}へ変更されました`,
    link('前日連絡へ', 'reminders', () => { state.reminder = 'R118'; state.reminderFilter = 0; })]);
  return hero('本日の予約受付状況', `今日の受付 ${count}人`,
    `本日の予約 20枠に対して 受付済み ${count}枠（${percent}％）／予約なしの当日受付はこの進捗に含みません`,
    percent, link('今日の受付を開く', 'reception', () => openReceipt(queue[0]), 'button'))
    + kpis([
      ['いまお待ちの方', `${queue.length}人`, queue.length ? `受付番号 ${queue.join('・')}` : ''],
      ['次回予約の確認待ち', `${pending()}件`, '連絡希望日順に対応'],
      ['明日の要連絡', `${contacts()}件`, '12月4日の予約分（再連絡含む）']
    ])
    + `<div class="dashboard">${card('受付時間帯別の待ち時間（中央値）',
      tabs(['中央値（分）', '対象件数（件）'], state.chart, value => { state.chart = value; })
      + text(`受付から最初の呼び出しまでの時間（対象：初回呼び出し済み ${calledTotal(stats)}件）`) + waitChart(stats, state.chart))}
      ${tasks(checks)}</div>`
    + card('直近の受付', table(['受付番号', '予約時刻', '受付時刻', '状態'],
      state.data.receipts.slice(0, 4).map(([id, , booking, arrival, status]) => [id, booking, arrival, status]),
      { statuses: [3], route: 'reception', select: openReceipt }));
}
function changeReceipt(row, status) {
  const id = row[0];
  state.queue = state.queue.filter(item => item !== id);
  row[4] = status;
  if (status === '待ち') state.queue.push(id);
  else {
    state.calls[id] ??= '14:10';
    if (status === '呼び出し済み') state.called = id;
  }
  if (state.called === id && status !== '呼び出し済み') {
    state.called = state.data.receipts.find(item => item[4] === '呼び出し済み')?.[0] ?? '—';
  }
  notify(`${id}を${status}として記録しました`);
}
function reception() {
  const { receipts, unregistered } = state.data;
  const selected = receipts.find(row => row[0] === state.receipt) || receipts[1];
  const [id, , , arrival, status] = selected;
  const queue = state.queue;
  const active = state.receiptTab;
  const counts = ['待ち', '呼び出し済み', '案内済み'].map(label =>
    [label, `${receipts.filter(row => row[4] === label).length}人`]);
  const rows = receipts.map(row => [...row.slice(0, 5), row[4] === '待ち' ? `${queue.indexOf(row[0]) + 1}番`
    : row[4] === '案内済み' ? '完了' : '診察中']);
  const unregisteredRows = unregistered.map(row => [...row.slice(0, 4), { html: button('受付済みにする', () => {
    const [reservation, kind, time] = row;
    const receipt = reservation.replace('R', 'A');
    receipts.unshift([receipt, kind.slice(0, 2), time, '14:10', '待ち']);
    queue.push(receipt);
    state.data.unregistered = unregistered.filter(item => item !== row);
    openReceipt(receipt);
    notify(`${receipt}の受付を登録しました`);
  }) }]);
  return split(kpis(counts) + card('', tabs([`今日の受付（${receipts.length}件）`, `未受付の予約（${unregistered.length}件）`],
    active, value => { state.receiptTab = value; })
    + (active ? table(['予約番号', '予約区分', '予約時刻', '担当・備考', '操作'], unregisteredRows)
      : table(['受付番号', '予約区分', '予約時刻', '受付時刻', '状態', '案内順'], rows,
        { selected: id, select: openReceipt, statuses: [4] }))),
  card(`現在の案内順（待ち ${queue.length}人）`, log(queue.map((key, index) => {
    const [, , booking, time] = receipts.find(row => row[0] === key);
    return `${index + 1}番：${key}（${booking}予約・${time}受付）`;
  })) + button('1番と2番を入れ替える', () => { [queue[0], queue[1]] = [queue[1], queue[0]]; }, '', queue.length < 2))
  + card(`選択中（${id}）の状態を記録`, `<div class="controls">${badge(status)}
    ${status === '待ち' ? text(`待ち時間 ${minute('14:10') - minute(arrival)}分経過`) : ''}</div><div class="controls">
    ${button(`${id}を呼び出す`, () => changeReceipt(selected, '呼び出し済み'), 'primary', status !== '待ち')}
    ${button('案内済みにする', () => changeReceipt(selected, '案内済み'), '', status === '案内済み')}
    ${button('待ちに戻す', () => changeReceipt(selected, '待ち'), '', status === '待ち')}</div>`)
  + card('院内表示プレビュー', text('ただいまのお呼び出し番号') + `<strong>${state.called}</strong>`
    + text(`現在お待ちの方：${queue.length}人${queue.length ? `（次のご案内：${queue[0]}）` : ''}`), 'monitor'));
}
function schedule() {
  const today = [...samples.receipts].reverse().map(([id, type, time]) => [time, id.replace('A', 'R'), type])
    .concat(samples.unregistered.map(([id, type, time]) => [time, id, type.slice(0, 2)]),
      [['11:10', '締切済み枠', '院内調整'], ['15:00', '締切済み枠', '処置予備']]);
  const booking = getReminder('R105');
  const tomorrow = state.data.reminders.map(([id, time]) => [time, id, id === 'R116' ? '初診' : '再診']);
  const slots = state.day ? tomorrow : today;
  const timeline = Array.from({ length: state.day ? 7 : 8 }, (_, index) => index + 9).map(hour => {
    const hourSlots = slots.filter(([time]) => Number(time.slice(0, 2)) === hour);
    const cells = [];
    for (let minuteOfHour = 0; minuteOfHour < (hour === 16 ? 40 : 60); minuteOfHour += 10) {
      const time = clock(hour * 60 + minuteOfHour);
      const matches = hourSlots.filter(([start]) => Math.floor(minute(start) / 10) === (hour * 60 + minuteOfHour) / 10);
      const long = matches.some(([, , kind]) => kind === '初診');
      if (!matches.length && hourSlots.some(([start, , kind]) => kind === '初診' && minute(time) - minute(start) >= 10 && minute(time) - minute(start) < 20)) continue;
      cells.push(`<div class="slot ${long ? 'long' : ''} ${matches.some(([, id]) => id === '締切済み枠') ? 'closed' : ''} ${matches.length ? '' : 'empty'}">
        ${matches.length ? matches.map(([start, id, kind]) => `<b>${start} ${id}</b>${kind}${kind === '初診' ? '（20分）' : kind === '再診' ? '（10分）' : ''}`).join('') : time}</div>`);
    }
    return `<div class="schedule-grid">${cells.join('')}</div>`;
  }).join('');
  const exportLine = `R105 ｜ 12/04 10:20 → ${booking[1]} ｜ 再診（10分） ｜ 外部ツール反映待ち`;
  return split(card('予約時刻表', tabs(['12月3日（木）本日（20件＋締切2枠）', '12月4日（金）R105変更確認'], state.day,
    value => { state.day = value; }) + text('初診 20分（幅2倍）・再診 10分・締切済み') + timeline),
  card('12月4日 予約変更カード（R105）', text(`R105 ｜ 再診（10分） ｜ 現在時刻：12月4日 ${booking[1]}`)
    + text('12月4日 11:00–11:20 初診枠（20分）｜予約済み（変更不可）')
    + `<label class="field">変更候補<select id="candidate">
      <option value="11:20" ${state.candidate === '11:20' ? 'selected' : ''}>11:20–11:30 再診枠（10分）｜変更可</option>
      <option value="11:40" ${state.candidate === '11:40' ? 'selected' : ''}>11:40–11:50 再診枠（10分）｜変更可</option>
    </select></label>` + button('選んだ枠へ変更を確定する', () => {
      state.candidate = read('candidate');
      booking[1] = state.candidate;
      state.day = 1;
      notify(`R105の予約を${booking[1]}へ変更しました`);
    }, 'primary'))
  + card('外部予約ファイルの取り込み（見本）', text('ext_booking_20261204.csv（新規1件：R121 12/4 14:20 再診）')
    + button('見本を取り込む', () => {
      state.imported = true;
      state.data.reminders.push(['R121', '14:20', '希望なし', '—', '連絡希望なし']);
      state.day = 1;
      notify('1件を取り込みました');
    }, '', state.imported))
  + card('外部予約ツール用の変更一覧（1行）', state.day && booking[1] !== '10:20'
    ? text(exportLine) + button('内容をコピー', () => { copy(exportLine); return false; })
    : text('予約変更を確定すると変更一覧に表示されます')));
}
function nextBooking() {
  const rows = state.data.next;
  const count = pending();
  const labels = ['すべて', '確認待ち', '確定'];
  const filter = state.nextFilter;
  const filtered = rows.filter(row => !filter || row[5] === labels[filter]).sort((a, b) => a[2].localeCompare(b[2]));
  const row = rows.find(item => item[0] === state.next);
  const [id, period, date, method, owner, status] = row;
  return split(card('次回予約の確認', tabs([rows.length, count, rows.length - count].map((n, i) => `${labels[i]} (${n})`), filter,
    value => {
      state.nextFilter = value;
      if (value && row[5] !== labels[value]) state.next = rows.find(item => item[5] === labels[value])?.[0] ?? id;
    }) + table(['患者番号', '案内時期', '連絡希望日', '連絡手段', '担当', '状態'], filtered,
      { selected: id, select: key => { state.next = key; }, statuses: [5] })),
  card(`選択中の引き継ぎ（${id}）`, text(`患者番号 ${id} ｜ ${id === 'P024' ? '12月第3週の再診案内' : period}`)
    + text(id === 'P024' ? '12月10日に電話（午前中）' : `${date}に${method}`) + text(owner) + badge(status))
  + card(`連絡履歴（${state.nextLogs[id]?.length ?? 0}件）`, log(state.nextLogs[id] ?? []))
  + (status === '確認待ち' ? card('次回予約を確定する', `<label class="field">確定予約日時<input id="next-date" value="2026/12/17（木）10:30" required></label>
      <label class="field">担当確認<input id="next-owner" value="${escape(owner)}" required></label>${text('予約区分：再診（10分）')}
      <label class="field">メモ<textarea id="next-note" rows="2">ご本人と電話確認のうえ確定</textarea></label>`
    + button('次回予約を確定する', () => {
      const date = read('next-date').trim();
      const owner = read('next-owner').trim();
      if (!date || !owner) { notify('確定予約日時と担当を入力してください', true); return false; }
      row[4] = owner;
      row[5] = '確定';
      (state.nextLogs[id] ??= []).unshift(`2026/12/03 ｜ ${date} 再診（10分） ｜ ${read('next-note')}`);
      notify(`${id}の次回予約を確定しました`);
    }, 'primary')) : ''));
}
function reminders() {
  const rows = state.data.reminders;
  const filter = state.reminderFilter;
  const labels = ['すべて', '要連絡', '連絡済み', '連絡希望なし'];
  const row = getReminder(state.reminder);
  const [id, time, preference, , status] = row;
  const notice = `こもれ丘ふた葉クリニック・青葉台院です。明日12月4日（金）のご予約時刻${id === 'R118' ? `が【${time}】に変更となっております。変更後のお時間でお間違いのないようご来院ください。` : `は【${time}】です。`}ご不明点はお電話にてお知らせください。`;
  const subset = mode => rows.filter(item => !mode || (mode === 1 ? needsContact(item) : item[4] === labels[mode]));
  const history = state.reminderLogs[id] ?? [];
  return split(card(`2026年12月4日（金）の予約（${rows.length}件）`, tabs(labels.map((label, i) => `${label} (${subset(i).length})`), filter,
    value => {
      state.reminderFilter = value;
      const candidates = subset(value);
      if (candidates.length && !candidates.includes(row)) state.reminder = candidates[0][0];
    }) + table(['予約番号', '最新時刻', '連絡希望', '前回案内時刻', '対応状態'], subset(filter),
      { selected: id, select: key => { state.reminder = key; }, statuses: [4] })),
  card(`選択予約（${id}）の変更履歴（${history.length}件）`, log(history))
  + card('前日連絡の案内文', `<textarea id="notice" aria-label="前日連絡の案内文" rows="5">${escape(notice)}</textarea>`
    + button('案内文をコピー', () => { copy(read('notice')); return false; }))
  + card('連絡結果を記録', `<div class="controls">${badge(status)}
    ${button('連絡済みとして記録', () => {
      row[3] = time;
      row[4] = '連絡済み';
      (state.reminderLogs[id] ??= []).unshift(`12/03 14:10 ｜ 前日確認を${preference}で案内済み（案内時刻：${time}）`);
      notify('連絡済みとして記録しました');
    }, 'primary', preference === '希望なし' || status === '連絡済み')}
    ${id === 'R118' ? button('［デモ］11:30へ再変更する', () => {
      row[1] = '11:30';
      row[4] = '再連絡が必要';
      state.reminderLogs[id].unshift(`12/03 14:10 ｜ 予約時刻を変更：${time} → 11:30`);
      notify('変更後の時刻で再連絡が必要です');
    }, '', time === '11:30' || status !== '連絡済み') : ''}</div>`));
}
function waitTimes() {
  const stats = waitStats();
  const selected = stats.find(item => item.hour === state.hour);
  const comparison = stats.find(item => item.hour === '11時台');
  const select = label => { state.hour = label; };
  const display = item => item.median === null ? '集計なし' : `${item.median}分`;
  const detail = (item, label) => card(`${item.hour}の${label}（${item.details.length}件・中央値 ${display(item)}）`,
    log(item.details.map(([id, times, delay]) => `${id} ｜ ${times} ｜ ${delay}分`)));
  const rows = stats.map(item => [item.hour, `${item.details.length}件`, display(item),
    item.delays.length > 1 ? `${item.delays[0]}〜${item.delays.at(-1)}分` : item.median === null ? '—' : display(item),
    item.missing ? `${item.missing}件（集計待ち）` : '0件']);
  const uncalled = state.data.receipts.filter(row => !state.calls[row[0]]);
  return split(card('時間帯別の待ち時間 中央値', text(`母数：初回呼び出し済み${calledTotal(stats)}件`) + waitChart(stats, 0, select))
    + card('受付時間帯別の集計表', table(['時間帯', '対象件数', '中央値（分）', '最短〜最長', '未呼び出し'], rows,
      { select, selected: state.hour })),
  detail(selected, '明細') + detail(comparison, '比較明細')
    + card(`未呼び出し（集計対象外）：${uncalled.length}件`,
      log(uncalled.map(([id, , , arrival, status]) => `${id}（${arrival}受付・${status}）`))
      + text('初回呼び出しが完了した時点で14時台の集計に反映されます')));
}
const app = {
  reset, icons: ['▦', '▤', '▥', '✓', '✉', '▥'],
  views: {
    home: ['ダッシュボード', home],
    reception: ['今日の受付', reception, () => state.queue.length],
    schedule: ['初診・再診の予約', schedule, () => 20],
    'next-booking': ['次回予約の確認', nextBooking, pending],
    reminders: ['前日の予約連絡', reminders, contacts],
    'wait-times': ['待ち時間の集計', waitTimes]
  }
};
reset();
render();
