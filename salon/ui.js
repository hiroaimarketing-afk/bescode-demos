const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const icons = [
  'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 15h3',
  'M5 3h14v18H5zM8 8h8m-8 4h8m-8 4h5',
  'M4 5h16v12H9l-5 4zM8 9h8m-8 4h6',
  'M12 3a9 9 0 1 0 .01 0zM12 7v5l3 2',
  'M4 20h16M6 16v-4m6 4V7m6 9V4'
];
const icon = index => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[index]}"/></svg>`;
let actions = [];
let render;
let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 3600);
}
function action(callback) { return actions.push(callback) - 1; }
function button(label, callback, kind = '', disabled = false) {
  return `<button type="button" class="btn ${kind}" data-click="${action(callback)}" ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
}
function segments(options, current, callback, label = '表示切替') {
  return `<div class="segments" role="group" aria-label="${esc(label)}">${options.map(([value, text]) =>
    `<button type="button" data-click="${action(() => callback(value))}" aria-pressed="${value === current}">${esc(text)}</button>`).join('')}</div>`;
}
function checkbox(label, checked, change) {
  return `<label class="check"><input type="checkbox" ${checked ? 'checked' : ''} data-change="${action(element => change(element.checked))}">${esc(label)}</label>`;
}
function search(label, value, change) {
  return `<input type="search" id="search" aria-label="${esc(label)}" placeholder="${esc(label)}" value="${esc(value)}" data-input="${action(element => change(element.value))}">`;
}
function select(label, options, value, change) {
  return `<select aria-label="${esc(label)}" data-change="${action(element => change(element.value))}">${optionList(options, value)}</select>`;
}
function optionList(options, value) {
  return options.map(option => `<option ${option === value ? 'selected' : ''}>${esc(option)}</option>`).join('');
}
function form(content, submit) {
  return `<form data-submit="${action(element => submit(new FormData(element), element))}">${content}</form>`;
}
const submitButton = label => `<button type="submit" class="btn primary">${esc(label)}</button>`;
const chip = (label, tone = '') => `<span class="chip ${tone}">${esc(label)}</span>`;
function table(columns, rows) {
  return `<div class="table-wrap"><table><thead><tr>${columns.map(column => `<th scope="col">${esc(column)}</th>`).join('')}</tr></thead><tbody>${
    rows.length ? rows.map(({cells, onClick, href, selected, match}) => {
      const id = onClick ? action(onClick) : null;
      const first = id !== null ? `<button class="row-link" type="button" data-click="${id}">${cells[0]}</button>` :
        href ? `<a class="row-link" href="${esc(href)}">${cells[0]}</a>` : cells[0];
      return `<tr ${selected ? 'class="selected"' : match ? 'class="match"' : ''} ${id !== null ? `data-click="${id}"` : ''} ${href ? `data-link="${esc(href)}"` : ''}><td>${first}</td>${cells.slice(1).map(value => `<td>${value}</td>`).join('')}</tr>`;
    }).join('') : `<tr><td colspan="${columns.length}" class="empty">該当するデータはありません</td></tr>`
  }</tbody></table></div>`;
}
const plainRows = rows => rows.map(row => ({cells:row.map(esc)}));
const panel = (title, content, extra = '') =>
  `<section class="panel"><div class="panel-head"><h2>${esc(title)}</h2>${extra}</div>${content}</section>`;
const block = (title, content) => `<section class="block"><h3>${esc(title)}</h3>${content}</section>`;
const split = (left, right) => `<div class="split"><div>${left}</div><aside class="detail" aria-label="選択中の詳細">${right}</aside></div>`;
const toolbar = content => `<div class="toolbar">${content}</div>`;
const log = entries => entries.length ? `<ul class="log">${entries.map(([date,text]) => `<li><small>${esc(date)}</small>${esc(text)}</li>`).join('')}</ul>` :
  '<p class="empty">履歴はありません</p>';
function metrics(items) {
  return `<div class="metrics">${items.map(([label,value,note,index]) =>
    `<article class="metric"><div class="metric-label"><span class="tile">${icon(index)}</span>${esc(label)}</div><strong>${esc(value)}</strong><small>${esc(note)}</small></article>`).join('')}</div>`;
}
function hero(label, title, value, unit, note, progress, href, cta) {
  return `<section class="hero"><div><p class="hero-label">${label}</p><h1>${title} <strong>${value}<span>${unit}</span></strong></h1><p>${note}</p>
  <div class="track" role="progressbar" aria-label="${title}の目安に対する進捗" aria-valuenow="${progress}"><i style="width:${Math.min(100,progress)}%"></i></div></div>
  <a class="btn primary" href="${href}">${cta} →</a></section>`;
}
function tasks(items) {
  return panel('いま確認すること', items.map(([status,title,note,href,cta,done]) =>
    `<article class="task">${chip(done ? '対応済み' : status,done ? 'good' : 'warm')}<strong>${esc(title)}</strong><small>${esc(note)}</small><a class="btn link" href="${esc(href)}">${esc(cta)}</a></article>`
  ).join(''), chip(`${items.filter(item => !item[5]).length}件`));
}
function start({views, badges, reset}) {
  function route() {
    const [hash, query] = location.hash.slice(1).split('?');
    return [Object.hasOwn(views, hash) ? hash : 'home', new URLSearchParams(query)];
  }
  render = () => {
    actions = [];
    const [id, params] = route();
    const counts = badges();
    $('#crumb').textContent = views[id][0];
    $('#nav').innerHTML = Object.entries(views).map(([key,[label]],index) =>
      `<a href="#${key}" ${key === id ? 'aria-current="page"' : ''}>${icon(index)}${label}${counts[key] ?
        `<span class="nav-count ${key === 'schedule' ? '' : 'warm'}">${counts[key]}</span>` : ''}</a>`).join('');
    $('#main').innerHTML = (id === 'home' ? '' : `<h1>${views[id][0]}</h1>`) + views[id][1](params);
  };
  const main = $('#main');
  main.addEventListener('click', event => {
    const target = event.target.closest('[data-click],[data-link]');
    if (!target || event.target.closest('a')) return;
    if (target.dataset.link) location.hash = target.dataset.link;
    else actions[target.dataset.click](target);
  });
  main.addEventListener('change', event => {
    const id = event.target.dataset.change;
    if (id !== undefined) actions[id](event.target);
  });
  main.addEventListener('input', event => {
    const id = event.target.dataset.input;
    if (id === undefined || event.isComposing) return;
    actions[id](event.target);
    $('#search')?.focus({preventScroll:true});
  });
  main.addEventListener('submit', event => {
    event.preventDefault();
    actions[event.target.dataset.submit](event.target);
  });
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
  $('#reset').addEventListener('click', () => {
    reset();
    location.hash = 'home';
    render();
    toast('デモデータを初期状態に戻しました');
  });
  render();
}
