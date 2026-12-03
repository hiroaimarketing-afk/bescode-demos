"use strict";
// 深夜の打刻を同じ営業日の経過分で扱う（翌 00:40 = 1480）。
const Lune = (() => {
  const now = 24 * 60 + 40;
  const opening = 30000;
  const pettyCash = 1800;
  const staff = [
    { id: "mio", name: "みお", color: "rose", start: 18 * 60, end: null, breakStart: 21 * 60, breakMinutes: 45, rate: 1400 },
    { id: "sora", name: "そら", color: "blue", start: 19 * 60, end: null, breakStart: 21 * 60 + 30, breakMinutes: 30, rate: 1350 },
    { id: "yui", name: "ゆい", color: "mint", start: 18 * 60 + 30, end: 23 * 60 + 30, breakStart: 0, breakMinutes: 0, rate: 1350 },
    { id: "rin", name: "りん", color: "lilac", start: 21 * 60, end: null, breakStart: 0, breakMinutes: 0, rate: 1500 }
  ];
  const stock = [
    { id: "film", name: "チェキフィルム", unit: "枚", qty: 8, threshold: 10, lot: 20, vendor: "月影フォト", pending: 0, received: 0 },
    { id: "soda", name: "月色ソーダ", unit: "本", qty: 5, threshold: 6, lot: 12, vendor: "星見飲料", pending: 0, received: 0 },
    { id: "bottle", name: "星空スパークリング", unit: "本", qty: 9, threshold: 3, lot: 6, vendor: "星見飲料", pending: 0, received: 0 }
  ];
  const menu = {
    photo: { name: "お絵描きチェキ", price: 1200, back: 300, stock: "film" },
    drink: { name: "キャストドリンク", price: 1000, back: 200, stock: "soda" },
    bottle: { name: "星空ボトル", price: 8000, back: 1600, stock: "bottle" },
    set: { name: "ご入店セット", price: 2500, back: 0 }
  };
  const entries = [
    [1085,"set",4,"","cash"],[1100,"photo",3,"mio","card"],[1130,"set",3,"","card"],
    [1145,"drink",4,"sora","cash"],[1170,"bottle",1,"mio","card"],[1190,"photo",3,"yui","cash"],
    [1205,"set",5,"","card"],[1222,"photo",4,"sora","cash"],[1240,"drink",5,"yui","card"],
    [1265,"set",4,"","cash"],[1288,"bottle",2,"rin","card"],[1300,"photo",5,"mio","cash"],
    [1328,"drink",6,"rin","cash"],[1350,"set",3,"","card"],[1370,"photo",4,"yui","card"],
    [1390,"set",3,"","cash"],[1420,"drink",4,"sora","card"],[1430,"bottle",1,"mio","cash"],
    [1448,"photo",2,"rin","card"],[1465,"drink",2,"mio","cash"]
  ];
  const sales = entries.map(([time, item, qty, cast, pay], i) => ({ id: 101 + i, time, item, qty, cast, pay }));
  const amount = sale => menu[sale.item].price * sale.qty;
  const total = list => list.reduce((sum, sale) => sum + amount(sale), 0);
  const cash = () => total(sales.filter(sale => sale.pay === "cash"));
  const expected = () => opening + cash() - pettyCash;
  const castSales = id => sales.filter(sale => sale.cast === id);
  function pay(person) {
    const end = person.end ?? now;
    const minutes = end - person.start - person.breakMinutes;
    const nightBreak = Math.max(0, person.breakStart + person.breakMinutes - Math.max(1320, person.breakStart));
    const night = Math.max(0, end - Math.max(1320, person.start)) - nightBreak;
    const base = Math.round(minutes * person.rate / 60);
    const extra = Math.round(night * person.rate * 0.25 / 60);
    const back = castSales(person.id).reduce((sum, s) => sum + menu[s.item].back * s.qty, 0);
    return { minutes, night, base, extra, back, gross: base + extra + back };
  }
  const state = { close: null, lateCast: { id: "nene", name: "ねね", color: "peach", rate: 1400 } };
  function addSale(item, qty, cast, method) {
    const product = menu[item];
    const supply = stock.find(s => s.id === product?.stock);
    if (state.close) throw Error("締め済みです。会計画面で締めを解除してください。");
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 99 || !["cash","card"].includes(method)) throw Error("商品、数量、決済方法を確認してください。");
    if (product.back && !staff.some(s => s.id === cast && s.end === null)) throw Error("出勤中の担当キャストを選んでください。");
    if (supply && qty > supply.qty) throw Error("在庫が不足しています。数量を減らすか入荷を登録してください。");
    sales.push({ id: sales.at(-1).id + 1, time: now, item, qty, cast: product.back ? cast : "", pay: method });
    if (supply) supply.qty -= qty;
  }
  const yen = n => "¥" + n.toLocaleString("ja-JP");
  const clock = n => [Math.floor(n / 60) % 24, n % 60].map(v => String(v).padStart(2,"0")).join(":");
  const stamp = n => (n >= 1440 ? "翌 " : "") + clock(n);
  const duration = n => Math.floor(n / 60) + "時間" + (n % 60 ? n % 60 + "分" : "");
  return { staff, stock, menu, sales, state, opening, pettyCash, now, amount, total, cash, expected, castSales, pay, addSale, yen, clock, stamp, duration };
})();
