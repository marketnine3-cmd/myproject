(function () {
  'use strict';

  var API = 'https://api.frankfurter.dev/v2';
  var FALL = 'USD EUR GBP INR JPY CNY AUD CAD CHF AED SAR SGD HKD NZD ZAR BRL MXN KRW TRY THB SEK NOK DKK PLN CZK HUF ILS MYR PHP IDR'.split(' ');
  var POP = ['USD','EUR','GBP','INR','JPY','CAD','AUD','CHF','CNY','AED'];
  var PRESETS = [
    ['USD','EUR'], ['EUR','GBP'], ['USD','JPY'], ['GBP','USD'], ['AUD','USD'], ['USD','CAD'],
    ['USD','CHF'], ['EUR','JPY'], ['GBP','EUR'], ['CAD','USD'], ['CHF','USD'], ['EUR','USD']
  ];

  function $(id) { return document.getElementById(id); }
  var el = {
    amount: $('cvx-amount'), from: $('cvx-from'), to: $('cvx-to'), swap: $('cvx-swap'),
    title: $('cvx-title'), sub: $('cvx-sub'), rate: $('cvx-rate'), inv: $('cvx-inv'), date: $('cvx-date'),
    copy: $('cvx-copy'), share: $('cvx-share'), csv: $('cvx-csv'), clear: $('cvx-clear'), fav: $('cvx-fav'),
    presets: $('cvx-presets'), favs: $('cvx-favs'), updated: $('cvx-updated')
  };

  var currencies = {};
  var current = null;

  function nm(c) {
    var n = '';
    try { n = new Intl.DisplayNames(['en'], { type: 'currency' }).of(c); } catch (e) {}
    if (!n || n === c) { n = currencies[c] || c; }
    return n;
  }
  function formatMoney(v, code) {
    var locale = ['INR','PKR','BDT','NPR'].indexOf(code) !== -1 ? 'en-IN' : undefined;
    try { return new Intl.NumberFormat(locale, { style: 'currency', currency: code, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v); }
    catch (e) { return v.toFixed(2) + ' ' + code; }
  }
  function formatRate(v, code) {
    var d = (code === 'JPY' || code === 'KRW') ? 4 : 6;
    return v.toFixed(d).replace(/0+$/, '').replace(/\.$/, '');
  }
  function shareUrl(amount, from, to) {
    var q = new URLSearchParams({ from: from, to: to, amount: amount });
    return window.location.origin + window.location.pathname + '?' + q.toString();
  }

  /* favorites */
  function getFavs() { try { return JSON.parse(localStorage.getItem('fx_favorites') || '[]'); } catch (e) { return []; } }
  function saveFav(from, to) {
    var f = getFavs();
    if (!f.some(function (x) { return x[0] === from && x[1] === to; })) {
      f.unshift([from, to]);
      try { localStorage.setItem('fx_favorites', JSON.stringify(f.slice(0, 10))); } catch (e) {}
    }
    renderFavs();
  }
  function pick(pair) { el.from.value = pair[0]; el.to.value = pair[1]; convert(); }
  function chip(pair, cls, prefix) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'cvx-chip' + (cls ? ' ' + cls : '');
    b.textContent = (prefix || '') + pair[0] + ' \u2192 ' + pair[1];
    b.addEventListener('click', function () { pick(pair); });
    return b;
  }
  function renderFavs() {
    el.favs.innerHTML = '';
    getFavs().forEach(function (p) { el.favs.appendChild(chip(p, 'fav', '\u2B50 ')); });
    el.favs.style.display = el.favs.children.length ? '' : 'none';
  }
  function renderPresets() {
    el.presets.innerHTML = '';
    PRESETS.forEach(function (p) { el.presets.appendChild(chip(p, '', '')); });
  }

  /* currency list: Popular + All, "CODE - Name" */
  function fillSelects() {
    var all = Object.keys(currencies).sort();
    function opt(c) { return '<option value="' + c + '">' + c + ' - ' + nm(c) + '</option>'; }
    var html = '<optgroup label="Popular">' + POP.filter(function (c) { return currencies[c]; }).map(opt).join('') +
               '</optgroup><optgroup label="All">' + all.filter(function (c) { return POP.indexOf(c) === -1; }).map(opt).join('') + '</optgroup>';
    el.from.innerHTML = html;
    el.to.innerHTML = html;
  }
  function parseCur(d) {
    var o = {};
    function put(c, n) { if (typeof c === 'string' && /^[A-Za-z]{3}$/.test(c)) { o[c.toUpperCase()] = n || c.toUpperCase(); } }
    if (Array.isArray(d)) {
      d.forEach(function (x) {
        if (typeof x === 'string') { put(x, x); }
        else if (x) { if (!x.type || x.type === 'currency') { put(x.iso_code || x.code || x.currency || x.id, x.name); } }
      });
    } else if (d && typeof d === 'object') {
      Object.keys(d).forEach(function (k) { var v = d[k]; put(k, typeof v === 'string' ? v : (v && v.name)); });
    }
    return o;
  }
  function loadCurrencies() {
    return fetch(API + '/currencies')
      .then(function (r) { if (!r.ok) { throw new Error('HTTP ' + r.status); } return r.json(); })
      .then(parseCur)
      .catch(function () { return {}; })
      .then(function (o) {
        if (Object.keys(o).length < 10) { o = {}; FALL.forEach(function (c) { o[c] = c; }); }
        return o;
      });
  }

  /* rate + conversion */
  function loadRate(from, to) {
    if (from === to) return Promise.resolve({ rate: 1, date: new Date().toISOString().slice(0, 10) });
    return fetch(API + '/rates?base=' + from + '&quotes=' + to)
      .then(function (r) { return r.json(); })
      .then(function (rows) {
        if (!Array.isArray(rows) || !rows.length) throw new Error('Rate unavailable');
        var row = rows.find(function (x) { return x.quote === to; });
        if (!row || row.rate == null) throw new Error('Rate unavailable');
        return { rate: row.rate, date: row.date };
      });
  }
  function convert() {
    var amount = parseFloat(el.amount.value) || 0;
    var from = el.from.value, to = el.to.value;
    if (amount < 0) { amount = 0; el.amount.value = '0.00'; }

    el.title.innerHTML = '<span class="cvx-spin"></span>';
    el.sub.textContent = 'Fetching latest rates...';
    el.rate.textContent = 'Fetching...';

    loadRate(from, to).then(function (res) {
      var converted = amount * res.rate, inverse = 1 / res.rate, now = new Date();
      var t = String(now.getUTCHours()).padStart(2, '0') + ':' + String(now.getUTCMinutes()).padStart(2, '0');
      el.title.textContent = formatMoney(converted, to);
      el.sub.textContent = formatMoney(amount, from) + ' \u00B7 Mid-market rate at ' + t + ' UTC';
      el.rate.textContent = '1 ' + from + ' = ' + formatRate(res.rate, to) + ' ' + to;
      el.inv.textContent = '1 ' + to + ' = ' + formatRate(inverse, from) + ' ' + from;
      el.date.textContent = res.date;
      el.updated.textContent = 'Rates as of ' + res.date;
      current = { amount: amount, from: from, to: to, rate: res.rate, converted: converted, date: res.date };
    }).catch(function () {
      el.title.textContent = 'Error';
      el.sub.textContent = 'Could not fetch rate';
      el.rate.textContent = 'Error';
    });
  }

  /* buttons */
  function flash(btn, text) {
    var o = btn.innerHTML;
    btn.innerHTML = '\u2713 ' + text;
    btn.classList.add('ok');
    setTimeout(function () { btn.innerHTML = o; btn.classList.remove('ok'); }, 1800);
  }
  el.copy.addEventListener('click', function () {
    if (!current) return;
    var text = formatMoney(current.converted, current.to) + ' (' + formatMoney(current.amount, current.from) +
               ' at 1 ' + current.from + ' = ' + formatRate(current.rate, current.to) + ' ' + current.to + ', ' + current.date + ')';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { flash(el.copy, 'Copied'); }).catch(function () { window.prompt('Copy:', text); });
    } else { window.prompt('Copy:', text); }
  });
  el.share.addEventListener('click', function () {
    if (!current) return;
    var url = shareUrl(current.amount, current.from, current.to);
    if (navigator.share) {
      navigator.share({ title: current.from + ' to ' + current.to + ' Converter', text: formatMoney(current.amount, current.from) + ' = ' + formatMoney(current.converted, current.to), url: url }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function () { flash(el.share, 'Link copied'); });
    } else { window.prompt('Copy this link:', url); }
  });
  el.csv.addEventListener('click', function () {
    if (!current) return;
    var rows = [['From','To','Amount','Rate','Converted','Date'],
                [current.from, current.to, current.amount.toFixed(2), current.rate, current.converted.toFixed(2), current.date]];
    var csv = rows.map(function (r) {
      return r.map(function (v) { var s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',');
    }).join('\n');
    var url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
    var a = document.createElement('a');
    a.href = url; a.download = 'conversion-' + current.from + '-' + current.to + '-' + current.date + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(url);
  });
  el.clear.addEventListener('click', function () { el.amount.value = ''; convert(); el.amount.focus(); });
  el.fav.addEventListener('click', function () {
    if (!current) return;
    saveFav(current.from, current.to);
    var o = el.fav.innerHTML;
    el.fav.innerHTML = '\u2713 Saved';
    setTimeout(function () { el.fav.innerHTML = o; }, 1500);
  });
  el.swap.addEventListener('click', function () {
    var t = el.from.value; el.from.value = el.to.value; el.to.value = t; convert();
  });
  el.from.addEventListener('change', convert);
  el.to.addEventListener('change', convert);
  var timer = null;
  el.amount.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(convert, 400); });

  /* start */
  loadCurrencies().then(function (data) {
    currencies = data;
    fillSelects();
    renderPresets();
    renderFavs();
    var q = new URLSearchParams(window.location.search);
    var from = (q.get('from') || '').toUpperCase(), to = (q.get('to') || '').toUpperCase(), amt = parseFloat(q.get('amount'));
    if (!currencies[from]) from = 'USD';
    if (!currencies[to]) to = 'EUR';
    if (from === to && Object.keys(currencies).length > 1) to = 'GBP';
    el.from.value = from; el.to.value = to;
    if (!isNaN(amt) && amt > 0) el.amount.value = amt.toFixed(2);
    convert();
  });
})();