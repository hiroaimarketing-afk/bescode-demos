const digits = value => Number(value.replace(/[^0-9]/g, ''));
const inventoryName = name => name === '林檎と紅茶のケーキ' ? '紅茶と林檎ケーキ' : name;
const scone = '蜂蜜オーツスコーン';
const cake = '林檎と紅茶のケーキ';
const reward = '小さな季節クッキー（1枚）';
const sales = samples.sales.slice(0, 5).map(([label, dine, takeout]) =>
  [label, digits(dine), digits(takeout)]);
const stockHistory = [
  '14:23 ｜ 店頭販売 −4個（会計 K079 ／ 販売可 5 → 1個）',
  '13:10 ｜ 取り置き確保 −2個（持ち帰り T08 ／ 販売可 7 → 5個）',
  '11:30 ｜ 追加仕込み ＋6個（焼き上がり補充 ／ 販売可 1 → 7個）',
  '09:30 ｜ 朝の仕込み ＋12個（開店準備）'
];
const pickupHistory = [
  '14:35 ｜ 同姓のT06様と同時間帯のため、箱に番号札を貼付する旨を共有',
  '12:15 ｜ 電話にて注文受付（15:30受取・お支払いは受取時予定）'
];
const seatsHistory = [
  '14:30 ｜ 5番卓（4席）へ 3名様をご案内',
  '14:20 ｜ 1番卓（1席）へ 1名様をご案内',
  '14:10 ｜ 4番卓（4席）へ 3名様をご案内'
];
const stampSeed = [
  ['2026/11/26', 'K041'], ['2026/11/19', 'K028'], ['2026/11/11', 'K015'], ['2026/11/04', 'K006'],
  ['2026/10/24', 'J092'], ['2026/10/15', 'J074'], ['2026/10/03', 'J051']
];
let state;
function reset() {
  state = {
    chart: 0, seat: '2番卓', stock: scone, stockFilter: 0, pickup: 'T07', pickupFilter: 0,
    prep: cake, member: 'C028', search: '', account: 'K082', checkout: null, closed: false, planSaved: false,
    tableLogs: [...seatsHistory], pickupLogs: { T07: [...pickupHistory] }, checks: {},
    stampLogs: { C028: stampSeed.map(([date, id], index) => `${date} ｜ 会計 ${id} ｜ ＋1個（${7 - index}個目）`) },
    accounts: new Set(stampSeed.map(([, id]) => id)),
    tables: samples.tables.map(([id, cap, status, people, note]) => ({ id, cap: digits(cap), status, people: digits(people), note })),
    queue: samples.queue.map(([id, name, size, time, note]) => ({ id, name, size: digits(size), time, note })),
    stockRows: samples.stock.map(([name, made, held, sold]) => ({
      name, made: digits(made), held: digits(held), sold: digits(sold), waste: 0, unit: made.replace(/^\d+/, ''),
      history: name === scone ? [...stockHistory] : []
    })),
    pickupRows: structuredClone(samples.pickup),
    plans: samples.prep.map(([name, previous, , final, soldOut, plan]) => {
      const [made, sold, waste] = final.split('／').map(digits);
      return { name, previous, made, sold, waste, soldOut, discarded: 0, plan: Number(plan.split(' → ')[0]) };
    }),
    members: samples.members.map(([id, name, count, , date]) => ({ id, name, count: Number(count.split('／')[0]), date }))
  };
}
const countStatus = (items, status) => items.filter(item => item.status === status).length;
const seated = () => state.tables.reduce((total, table) => total + table.people, 0);
const available = item => item.made - item.held - item.sold - item.waste;
const stockStatus = item => available(item) === 0 ? '売り切れ' : available(item) === 1 ? '残り1点' : '通常';
const low = () => state.stockRows.filter(item => available(item) === 1);
const pickupCount = status => state.pickupRows.filter(row => row[5] === status).length;
const waiting = () => pickupCount('準備中') + pickupCount('準備済み');
const yen = value => `${fmt(value)}円`;
const saleTotal = index => sales.reduce((total, row) => total + row[index], 0);
const dineTotal = saleTotal(1), takeoutTotal = saleTotal(2), totalSales = dineTotal + takeoutTotal;
function home() {
  const pct = Math.round(totalSales / 48000 * 100);
  const items = low();
  const checks = [];
  const second = state.tables[1];
  const lead = state.queue[0];
  const following = state.queue[1];
  if (second.status === '片付け中' && lead && following) checks.push(['席案内', '2番卓の片付け後にご案内',
    `${lead.id}は${lead.size}名、${following.id}は${following.size}名です`,
    link('空席・順番待ちへ', 'seating', () => { state.seat = '2番卓'; })]);
  if (items.length) checks.push(['残りわずか', `残り1点の商品が${items.length}品あります`, items.map(item => item.name).join('・'),
    link('商品の残りを見る', 'stock', () => { state.stockFilter = 1; state.stock = items[0].name; })]);
  if (state.pickupRows.find(row => row[0] === 'T07')[5] === '準備中') checks.push(['15:30受取', '15:30の持ち帰りを準備してください',
    'T07 栗羽 こよ様／季節の焼き菓子箱 2箱',
    link('注文を開く', 'pickup', () => { state.pickup = 'T07'; state.pickupFilter = 0; })]);
  const mode = state.chart;
  const series = [
    { name: '店内', values: sales.map(row => row[1]), color: '#52A0D6' },
    { name: '持ち帰り', values: sales.map(row => row[2]), color: '#F79A2B' }
  ].filter((_, index) => !mode || index + 1 === mode);
  const note = ['10時台〜14時台の合計：38,400円（店内 28,000円 ／ 持ち帰り 10,400円）',
    `店内合計：${yen(dineTotal)}`, `持ち帰り合計：${yen(takeoutTotal)}`][mode];
  const legend = `<div class="legend">${series.map(({ name, color }) => `<span><i style="background:${color}"></i>${name}</span>`).join('')}</div>`;
  return hero('本日の売上状況（15:00時点）', `本日の売上 ${yen(totalSales)}`,
    `1日の目標 48,000円に対して ${pct}％（受け取り前・未会計の取り置きは集計外）`, pct,
    link('持ち帰り注文を開く', 'pickup', () => { state.pickup = 'T07'; state.pickupFilter = 0; }, 'button'))
    + kpis([
      ['着席中', `${seated()}／18席`, ['使用中', '片付け中', '案内可'].map(status => `${status} ${countStatus(state.tables, status)}卓`).join('・')],
      ['受け渡し待ち', `${waiting()}件`, `準備中 ${pickupCount('準備中')}件・準備済み ${pickupCount('準備済み')}件`],
      ['残り1点の商品', `${items.length}品`, items.map(item => item.name).join('・')]
    ])
    + `<div class="dashboard">${card('時間帯別の売上（店内・持ち帰り）',
      tabs(['すべて', '店内のみ', '持ち帰りのみ'], mode, value => { state.chart = value; }) + text(note)
      + chart(sales.map(row => row[0]), series, { max: 12000, step: 3000, unit: '円' }) + legend)}
      ${tasks(checks)}</div>`
    + card('直近の会計', table(['時刻', '会計番号', '区分', '商品', '金額'], samples.recent, {
      route: 'stamps', select: time => {
        state.member = 'C028';
        state.search = '';
        state.checkout = samples.recent.find(row => row[0] === time);
        state.account = state.checkout[1] === 'K082' ? 'K082' : '';
      }
    }));
}
function seating() {
  const selected = state.tables.find(item => item.id === state.seat);
  const { id, cap, status } = selected;
  const fits = item => item.size <= cap && (!item.note.includes('4席') || cap >= 4);
  const candidates = state.queue.filter(fits);
  const tiles = `<div class="tiles">${state.tables.map(item =>
    `<button type="button" class="tile" aria-pressed="${item === selected}" data-action="${action(() => { state.seat = item.id; })}">
      <strong>${item.id}・${item.cap}席</strong>${badge(item.status)}<small>${item.people}名 ／ ${item.note}</small></button>`).join('')}</div>`;
  return split(card(`テーブル状況（全6卓・18席／着席中 ${seated()}人）`, tiles)
    + card(`順番待ち一覧（${state.queue.length}組）`, table(['待ち順', 'お名前', '人数', '受付時刻', '希望・メモ', `${id}（${cap}席）判定`],
      state.queue.map(item => [item.id, item.name, `${item.size}名`, item.time, item.note, fits(item) ? '案内可' : '定員超過（案内不可）']), { statuses: [5] })),
  card(`選択中の卓（${id}・${cap}席）`, text(`${id}（定員 ${cap}席）`) + `<div class="controls">${badge(status)}`
    + button('片付け完了にする', () => {
      selected.status = '案内可';
      selected.note = '空席';
      notify(`${id}の片付け完了を記録しました`);
    }, 'primary', status !== '片付け中') + '</div>')
  + card(`${id}へ案内できる候補（${candidates.length}組）`, candidates.length ? `
    <label class="field">ご案内する組<select id="party">${candidates.map(item => `<option value="${item.id}">${item.id}：${item.name}（${item.size}名）</option>`).join('')}</select></label>
    <label class="field">先の組を飛ばす理由<select id="skip-reason"><option value="">理由を選択</option>
      <option ${cap === 2 ? 'selected' : ''}>2席卓のため</option><option>先のお客さま不在のため</option><option>その他</option></select></label>
    <label class="field">その他の理由<input id="skip-note"></label>`
    + button(`${id}へご案内する`, () => {
      const index = state.queue.findIndex(item => item.id === read('party'));
      const party = state.queue[index];
      const pickedReason = read('skip-reason');
      const reason = pickedReason === 'その他' ? read('skip-note').trim() : pickedReason;
      if (index > 0 && !reason) { notify('先の組を飛ばす理由を入力してください', true); return false; }
      selected.status = '使用中';
      selected.people = party.size;
      selected.note = '15:00着席';
      const first = state.queue[0].id;
      state.queue.splice(index, 1);
      state.tableLogs.unshift(`15:00 ${id}（${cap}席）へ${party.id}・${party.name}（${party.size}名）をご案内${index ? `［${first}を飛ばした理由：${reason}］` : ''}`);
      notify(`${party.name}を${id}へご案内しました`);
    }, 'primary', status !== '案内可') : text('ご案内できる組はありません'))
  + card(`案内履歴（${state.tableLogs.length}件）`, log(state.tableLogs)));
}
function stock() {
  const list = state.stockRows;
  const item = list.find(row => row.name === state.stock);
  const filters = ['すべて', '残りわずか', '売り切れ', '通常'];
  const subset = index => list.filter(row => index === 0 || stockStatus(row) === (index === 1 ? '残り1点' : filters[index]));
  const stockRows = subset(state.stockFilter).map(row => [row.name, row.made, row.held, row.sold, available(row)]
    .map((value, index) => index ? `${value}${row.unit}` : value).concat(stockStatus(row)));
  function update(id, field, label) {
    const amount = quantity(id);
    if (amount === null) return false;
    if (state.closed) { notify('閉店確定データを表示中です', true); return false; }
    if (field === 'sold' && amount > available(item)) {
      notify('販売可能数以下の数量を入力してください', true);
      return false;
    }
    const before = available(item);
    item[field] += amount;
    item.history.unshift(`15:00 ｜ ${label}${field === 'sold' ? ' −' : ' ＋'}${amount}${item.unit}（販売可 ${before} → ${available(item)}${item.unit}）`);
    notify(`${label}を記録しました`);
  }
  const value = key => `${item[key]}${item.unit}`;
  return split(card('商品在庫表', tabs(filters.map((label, index) => `${label} (${subset(index).length})`), state.stockFilter,
    mode => {
      state.stockFilter = mode;
      const matches = subset(mode);
      if (matches.length && !matches.includes(item)) state.stock = matches[0].name;
    }) + table(['品名', '仕込み', '取り置き', '販売済み', '販売可', '状態'], stockRows,
      { selected: item.name, select: name => { state.stock = name; }, statuses: [5] })),
  card(escape(item.name), badge(stockStatus(item))
    + text(`仕込み ${value('made')} − 取り置き ${value('held')} − 販売済み ${value('sold')}${state.closed ? ` − 廃棄 ${value('waste')}` : ''} ＝ 販売可 ${available(item)}${item.unit}`), 'wheat')
  + card('数量を記録', `<div class="controls">${num('sale-count', 1)}${button('店頭販売を記録', () => update('sale-count', 'sold', '店頭販売'), 'primary', state.closed)}</div>
    <div class="controls">${num('prep-count', 6)}${button('追加仕込みを記録', () => update('prep-count', 'made', '追加仕込み'), '', state.closed)}</div>`)
  + card(`注文・追加仕込みの履歴（${item.history.length}件）`, log(item.history)));
}
function pickup() {
  const labels = ['すべて', '準備中', '準備済み', 'お渡し済み'];
  const rows = state.pickupRows;
  const order = rows.find(row => row[0] === state.pickup);
  const [id, time, name, content, , status] = order;
  const paired = id === 'T06' || id === 'T07';
  const filter = state.pickupFilter;
  const history = state.pickupLogs[id] ?? [];
  const checkLabels = id === 'T07' ? ['焼き菓子箱 2箱の詰め合わせ・リボン掛けを確認', '注文番号札 T07 の貼付・手提げ袋2枚を用意']
    : ['注文内訳と数量を確認', `注文番号札 ${id} の貼付を確認`];
  function changeStatus(next) {
    if (next === '準備済み' && ![0, 1].every(index => document.getElementById(`check-${index}`).checked)) {
      notify('準備チェック2項目を確認してください', true);
      return false;
    }
    if (next === '準備済み') state.checks[id] = true;
    if (next === 'お渡し済み' && !state.closed) {
      const allocation = {
        T04: [['季節のクッキー袋', 2]],
        T05: [['黒糖くるみマフィン', 2], ['塩キャラメルフィナンシェ', 2]],
        T06: [[scone, 2]],
        T07: [['季節の焼き菓子箱', 2]]
      }[id] ?? [];
      for (const [product, amount] of allocation) {
        const item = state.stockRows.find(row => row.name === product);
        const transferred = Math.min(item.held, amount);
        item.held -= transferred;
        item.sold += transferred;
        item.history.unshift(`15:00 ｜ 持ち帰り ${id} お渡し済み（取り置きから ${transferred}${item.unit}）`);
      }
    }
    order[5] = next;
    (state.pickupLogs[id] ??= []).unshift(`15:00 ｜ 番号 ${id} を「${next}」として記録`);
    notify(`${id}を「${next}」として記録しました`);
  }
  return split(card('持ち帰り注文一覧', tabs(labels.map((label, index) => `${label} (${index ? pickupCount(label) : rows.length})`), filter,
    value => {
      state.pickupFilter = value;
      if (value && status !== labels[value]) state.pickup = rows.find(row => row[5] === labels[value])?.[0] ?? id;
    }) + table(['番号', '受取時刻', 'お名前', '注文内容・点数', '受付経路', '状態'],
      rows.filter(row => !filter || row[5] === labels[filter]).map(row =>
        row[0] === 'T06' || row[0] === 'T07' ? [...row.slice(0, 2), `${row[2]} ⚠ 同姓注意`, ...row.slice(3)] : row),
      { selected: id, select: key => { state.pickup = key; }, statuses: [5] })),
  card(`${id} ${name}`, text(`${time}受取`) + badge(status)
    + (paired ? `<div class="notice">${id === 'T07'
      ? '同姓のご注文（T06 栗羽 さき様）あり。必ず番号 T07 で照合してください'
      : '同姓のご注文（T07 栗羽 こよ様）あり。必ず番号 T06 で照合してください'}</div>` : ''))
  + card('注文内訳', id === 'T07' ? log(['1箱目：季節の焼き菓子箱（5種入り・のし紙なし）',
    '2箱目：季節の焼き菓子箱（5種入り・手土産用リボン掛け）']) : text(content), 'wheat')
  + card('準備チェック（2項目）', checkLabels.map((label, index) =>
    `<label class="check"><input type="checkbox" id="check-${index}" ${state.checks[id] ? 'checked' : ''} ${status === '準備中' ? '' : 'disabled'}> ${label}</label>`).join('')
    + `<div class="controls">${button(`番号 ${id} を照合して「準備済み」にする`, () => changeStatus('準備済み'), 'primary', status !== '準備中')}
      ${button('「お渡し済み」を記録する', () => changeStatus('お渡し済み'), '', status !== '準備済み')}</div>`)
  + card(`確認履歴（${history.length}件）`, log(history)));
}
function prep() {
  const product = name => state.stockRows.find(item => item.name === inventoryName(name));
  const rows = state.plans.map(plan => {
    const item = product(plan.name);
    const unit = item.unit;
    return [plan.name, plan.previous, `${plan.openMade ?? item.made} ／ ${plan.openSold ?? item.sold}${unit}`,
      state.closed ? `${item.made} ／ ${item.sold} ／ ${item.waste}${unit}` : '閉店データ未取込',
      state.closed || plan.soldOut === '14:45' ? plan.soldOut : '閉店データ未取込',
      state.planSaved ? { html: badge(`${plan.plan}${unit}（保存済み）`) } : `${plan.plan}${unit}`];
  });
  const fields = (key, value) => state.plans.map((plan, index) =>
    `<label class="plan-field" for="${key}-${index}">${plan.name}<span>${num(`${key}-${index}`, value(plan), 0)} ${product(plan.name).unit}</span></label>`).join('');
  const selected = state.plans.find(plan => plan.name === state.prep);
  const previousWaste = digits(selected.previous.split('／').at(-1));
  const wasteDiff = product(selected.name).waste - previousWaste;
  function loadClose() {
    state.closed = true;
    for (const plan of state.plans) {
      const item = product(plan.name);
      plan.openMade = item.made;
      plan.openSold = item.sold;
      Object.assign(item, { made: plan.made, sold: plan.sold, held: 0, waste: plan.waste });
      plan.discarded = plan.waste;
    }
    notify('12月3日 閉店確定データを反映済み');
  }
  function saveWaste() {
    const amounts = state.plans.map((_, index) => quantity(`waste-${index}`));
    if (amounts.includes(null)) return false;
    if (state.plans.some((plan, i) => {
      const item = product(plan.name);
      return amounts[i] > item.made - item.sold - item.held;
    })) { notify('廃棄数は販売可能数を超えて登録できません', true); return false; }
    state.plans.forEach((plan, i) => {
      plan.discarded = amounts[i];
      product(plan.name).waste = amounts[i];
    });
    notify('本日の廃棄数を保存しました');
  }
  function savePlan() {
    const amounts = state.plans.map((_, index) => quantity(`plan-${index}`));
    if (amounts.includes(null)) return false;
    state.plans.forEach((plan, i) => { plan.plan = amounts[i]; });
    state.planSaved = true;
    notify('12月4日（金）の仕込み計画（全6品）を保存しました');
  }
  return split(card('焼き菓子6品の同曜日比較表（木曜日）',
    `<div class="controls">${badge(state.closed ? '12月3日 閉店確定データを反映済み' : '本日15:00の途中経過を表示中')}</div>`
    + table(['品名', '先週木曜（仕込／販売／廃棄）', '今日 15:00途中（仕込／販売）', '今週閉店確定（仕込／販売／廃棄）', '売り切れ時刻', '翌日計画'],
      rows, { selected: state.prep, select: name => { state.prep = name; } })
    + (state.closed ? text(`${selected.name} ｜ 先週比 廃棄${wasteDiff >= 0 ? '＋' : '−'}${Math.abs(wasteDiff)}${product(selected.name).unit}`) : '')),
  card('閉店時データの取り込み（見本）', text('close_20261203.csv（12月3日 閉店時の販売・在庫締め見本）')
    + button('閉店見本を読み込む', loadClose, 'primary', state.closed))
  + card('本日の廃棄数入力（6品）', fields('waste', plan => plan.discarded) + button('廃棄数を保存する', saveWaste))
  + card('翌日（12月4日・金）の仕込み計画（6品）', fields('plan', plan => plan.plan)
    + button('翌日計画を保存する', savePlan, 'primary')));
}
function memberTable() {
  const query = state.search.trim().toLowerCase().replace(/\s/g, '');
  const matches = state.members.filter(member => `${member.id}${member.name}`.toLowerCase().replace(/\s/g, '').includes(query));
  return table(['会員番号', '氏名', 'スタンプ数', '使える特典', '最終来店'],
    matches.map(member => [member.id, member.name, `${member.count}／8`,
      member.count === 8 ? reward : member.count === 7 ? 'あと1個で特典' : '—', member.date]),
    { selected: state.member, select: id => { state.member = id; } });
}
function stamps() {
  const member = state.members.find(item => item.id === state.member);
  const { id, name, count } = member;
  const history = state.stampLogs[id] ?? [];
  const add = () => {
    const account = read('account').trim().toUpperCase();
    state.account = account;
    if (state.accounts.has(account)) {
      notify(`会計番号 ${account} はすでにスタンプ付与済みのため、二重付与できません`, true);
      return false;
    }
    if (!samples.recent.some(row => row[1] === account)) {
      notify('直近の会計にある会計番号を入力してください', true);
      return false;
    }
    if (member.count === 8) { notify('満了したカードの特典利用を記録してください', true); return false; }
    state.accounts.add(account);
    member.count++;
    member.date = '2026/12/03';
    (state.stampLogs[id] ??= []).unshift(`2026/12/03 会計 ${account} ＋1個（${member.count}個目${member.count === 8 ? '・満了' : ''}）`);
    notify(member.count === 8 ? 'スタンプが8個に到達しました' : 'スタンプを1個付与しました');
  };
  const checkout = state.checkout ? card('会計明細', table(['時刻', '会計番号', '区分', '商品', '金額'], [state.checkout])) : '';
  return split(checkout + card('会員一覧', `<label class="field">会員番号・氏名で検索<input type="search" id="member-search" value="${escape(state.search)}"></label>
    <div id="member-results">${memberTable()}</div>`),
  card(`スタンプカード（${id} ${name}）`, `<strong>${count}／8個${count === 8 ? '（満了）' : ''}</strong>
    <div class="stamp-grid">${Array.from({ length: 8 }, (_, index) =>
      `<span class="${index < count ? 'stamped' : ''}" aria-label="${index + 1}個目 ${index < count ? '押印済み' : '未押印'}">${index < count ? '✓' : index + 1}</span>`).join('')}</div>`, 'wheat')
  + card('スタンプ付与・特典利用', `<label class="field">会計番号<input id="account" placeholder="会計番号を入力（例：K082）" value="${escape(state.account)}"></label>`
    + button('スタンプを1個付与する', add, 'primary') + `<div class="reward"><strong>${reward}</strong>`
    + text('8個満了で1枚プレゼント') + text(count === 8 ? '利用可' : `あと${8 - count}個で利用可`)
    + button('特典利用を記録する', () => {
      member.count = 0;
      (state.stampLogs[id] ??= []).unshift(`2026/12/03 ｜ ${reward}の特典利用`);
      notify(`${reward}を利用済みとして記録しました`);
    }, '', count !== 8) + '</div>')
  + card(`付与履歴（${history.length}件）`, log(history)));
}
function afterRender() {
  if (view !== 'stamps') return;
  const search = document.querySelector('#member-search');
  const results = document.querySelector('#member-results');
  const rowHandlerStart = handlers.length;
  search.addEventListener('input', () => {
    state.search = search.value;
    // Keep the detail controls and discard stale search callbacks.
    handlers.length = rowHandlerStart;
    results.innerHTML = memberTable();
  });
}
const app = {
  reset, afterRender, icons: ['▦', '▥', '▤', '▣', '▧', '☆'],
  views: {
    home: ['ダッシュボード', home],
    seating: ['空席・順番待ち', seating, () => state.queue.length ? `${state.queue.length}組` : ''],
    stock: ['商品の残り', stock, () => low().length],
    pickup: ['持ち帰り', pickup, waiting],
    prep: ['売れ残り・仕込み', prep],
    stamps: ['来店スタンプ', stamps]
  }
};
reset();
render();
