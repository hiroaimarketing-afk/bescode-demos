// Each demo ships its own copy of the offline interface components.
const main = document.querySelector('main');
const nav = document.querySelector('nav');
let view;
let handlers = [];
const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
const fmt = value => value.toLocaleString('ja-JP');
const badge = label => {
  const tone = /不要|希望なし|売り切れ|締切/.test(label) ? 'neutral'
    : /案内済み|連絡済み|確定|お渡し済み/.test(label) ? 'green'
    : /待|要|残り|片付け|準備中/.test(label) ? 'orange' : 'blue';
  return `<span class="badge ${tone}">${escape(label)}</span>`;
};
function action(handler) {
  return handlers.push(handler) - 1;
}
function button(label, handler, style = '', disabled = false) {
  return `<button type="button" class="${style}" data-action="${action(handler)}" ${disabled ? 'disabled' : ''}>${escape(label)}</button>`;
}
function link(label, route, select = () => {}, style = '') {
  return `<a class="${style}" href="#${route}" data-action="${action(select)}">${escape(label)}</a>`;
}
const card = (title, body, style = '') => `<section class="card ${style}">${title ? `<h2>${title}</h2>` : ''}${body}</section>`;
const split = (left, right) => `<div class="split"><div class="stack">${left}</div><div class="stack detail">${right}</div></div>`;
const text = value => `<p>${escape(value)}</p>`;
const log = entries => entries.length
  ? `<ul class="log">${entries.map(entry => `<li>${escape(entry)}</li>`).join('')}</ul>` : text('記録はありません');
const tabs = (labels, active, select) => `<div class="tabs">${labels.map((label, index) =>
  `<button type="button" aria-pressed="${index === active}" data-action="${action(() => select(index))}">${escape(label)}</button>`).join('')}</div>`;
const num = (id, value, min = 1) => `<input id="${id}" aria-label="数量" type="number" min="${min}" step="1" value="${value}" required>`;
const read = id => document.getElementById(id).value;
function quantity(id) {
  const input = document.getElementById(id);
  return input.reportValidity() && Number.isSafeInteger(input.valueAsNumber) ? input.valueAsNumber : null;
}
function table(headers, rows, options = {}) {
  const { selected, select, route, statuses = [] } = options;
  return `<div class="table-wrap"><table><thead><tr>${headers.map(label => `<th scope="col">${escape(label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => {
      const key = row[0];
      const handler = select ? action(() => select(key)) : null;
      return `<tr class="${key === selected ? 'selected' : ''}" ${handler !== null ? `data-action="${handler}"` : ''}>
        ${row.map((cell, index) => {
          const value = typeof cell === 'object' ? cell.html : statuses.includes(index) ? badge(cell) : escape(cell);
          const control = index === 0 && select
            ? route ? `<a href="#${route}" data-action="${handler}">${value}</a>`
              : `<button type="button" class="table-key" data-action="${handler}" aria-pressed="${key === selected}">${value}</button>`
            : value;
          return `<td>${control}</td>`;
        }).join('')}</tr>`;
    }).join('') || `<tr><td colspan="${headers.length}">該当するデータはありません</td></tr>`}</tbody></table></div>`;
}
const kpis = items => `<div class="kpis">${items.map(([label, value, note]) =>
  card('', `<h2>${escape(label)}</h2><strong>${escape(value)}</strong>${note ? `<small>${escape(note)}</small>` : ''}`, 'kpi')).join('')}</div>`;
function hero(label, value, note, percent, cta) {
  return `<section class="hero"><div><p>${escape(label)}</p><h1>${escape(value)}</h1><p>${escape(note)}</p>
    <div class="progress"><progress max="100" value="${percent}" aria-label="進捗"></progress><b>${percent}%</b></div></div>
    ${cta}</section>`;
}
function tasks(items) {
  return card(`いま確認すること <span class="count">${items.length}件</span>`,
    items.map(([status, title, note, cta]) => `<div class="task">${badge(status)}<h3>${escape(title)}</h3>${text(note)}${cta}</div>`).join('')
      || text('確認事項はありません'));
}
function chart(labels, series, { max, step, unit, select, selected } = {}) {
  const x0 = 63, bottom = 177, height = 138, width = 475;
  const group = width / labels.length;
  let drawing = '';
  for (let tick = 0; tick <= max; tick += step) {
    const y = bottom - (tick / max) * height;
    drawing += `<line x1="${x0}" x2="${x0 + width}" y1="${y}" y2="${y}" stroke="#dce3ec"/><text x="${x0 - 9}" y="${y + 4}" text-anchor="end">${fmt(tick)}</text>`;
  }
  drawing += `<text x="${x0 - 9}" y="25" text-anchor="end">${unit}</text>`;
  labels.forEach((label, index) => {
    const x = x0 + group * (index + .5);
    let total = 0;
    let bars = '';
    const amounts = [];
    series.forEach(({ values, color, name }) => {
      const value = values[index];
      if (value === null) return;
      const size = value / max * height;
      total += value;
      amounts.push(`${name} ${fmt(value)}${unit}`);
      if (size) bars += `<rect x="${x - 21}" y="${bottom - total / max * height}" width="42" height="${size}" fill="${color}"/>`;
    });
    const summary = amounts.length ? amounts.join('・') : '集計なし';
    const interactive = select ? ` tabindex="0" role="button" aria-pressed="${label === selected}" data-action="${action(() => select(label))}"` : '';
    drawing += `<g${interactive} aria-label="${escape(label + ' ' + summary)}"><title>${escape(label + ' ' + summary)}</title>
      ${select ? `<rect x="${x - group / 2 + 3}" y="26" width="${group - 6}" height="178" rx="6" fill="${label === selected ? '#eaf4fb' : 'transparent'}"/>` : ''}
      ${bars}<text x="${x}" y="${bottom - total / max * height - 8}" text-anchor="middle">${amounts.length ? fmt(total) : '集計なし'}</text>
      <text x="${x}" y="198" text-anchor="middle">${escape(label)}</text></g>`;
  });
  return `<svg class="chart" viewBox="0 0 550 208" ${select ? '' : 'role="img"'} aria-label="${escape(labels.map((label, i) => `${label} ${series.map(s => s.values[i] === null ? '集計なし' : fmt(s.values[i]) + unit).join('／')}`).join('、'))}">${drawing}</svg>`;
}
let toastTimer;
function notify(message, warning = false) {
  const toast = document.querySelector('#toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = warning ? 'visible warning' : 'visible';
  toastTimer = setTimeout(() => { toast.className = ''; }, 4200);
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    notify('コピーしました');
  } catch {
    const input = document.createElement('textarea');
    input.value = value;
    document.body.append(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    notify(copied ? 'コピーしました' : 'コピーできませんでした', !copied);
  }
}
function render() {
  const hash = location.hash.slice(1);
  view = Object.hasOwn(app.views, hash) ? hash : 'home';
  handlers = [];
  document.querySelector('#crumb').textContent = app.views[view][0];
  nav.innerHTML = Object.entries(app.views).map(([key, [label, , count]], index) => {
    const number = count?.();
    return `<a href="#${key}" ${key === view ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${app.icons[index]}</span><span>${label}</span>${number ? `<span class="nav-count">${number}</span>` : ''}</a>`;
  }).join('');
  main.innerHTML = app.views[view][1]();
  main.dataset.view = view;
  app.afterRender?.();
}
document.addEventListener('click', event => {
  if (event.target.closest('#reset')) {
    app.reset();
    if (location.hash !== '#home') location.hash = 'home';
    render();
    notify('デモデータを初期状態に戻しました');
    return;
  }
  const target = event.target.closest('[data-action]');
  if (!target || event.target.closest('input, select, textarea')) return;
  const anchor = target.closest('a');
  if (anchor && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
  const destination = (anchor || target.querySelector('a'))?.hash;
  const result = handlers[Number(target.dataset.action)]?.();
  if (destination && destination !== location.hash) {
    event.preventDefault();
    location.hash = destination;
  } else {
    event.preventDefault();
    if (result !== false) render();
  }
});
document.addEventListener('keydown', event => {
  const target = event.target.closest('svg [role="button"]');
  if (target && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    handlers[Number(target.dataset.action)]?.();
    render();
  }
});
window.addEventListener('hashchange', () => {
  render();
  window.scrollTo(0, 0);
});
