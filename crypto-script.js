document.addEventListener('DOMContentLoaded', function() {
  'use strict';
  var USEAPI = true, FXAPI = 'https://api.frankfurter.dev/v2', MAPI = 'https://data-api.binance.vision/api/v3/ticker/24hr';
  
  // Moved the data directly into the JS file
  var SNAPFX = {"INR":83.1,"EUR":0.92,"GBP":0.79,"AED":3.6725,"JPY":150.2,"CAD":1.36,"AUD":1.52,"SGD":1.34,"CNY":7.2};
  
  var C = [['BTC','Bitcoin','BTCUSDT','#f7931a','\u20bf']];
  var POP = ['INR','USD','EUR','GBP','AED','JPY','CAD','AUD','SGD','CNY'];
  var CUR = {}; 'INR USD EUR GBP AED JPY CAD AUD SGD CNY CHF NZD ZAR BRL MXN KRW TRY THB SEK NOK DKK PLN CZK HUF ILS MYR PHP IDR HKD SAR'.split(' ').forEach(function(c) { CUR[c] = c });
  var SY = ['BTCUSDT'], mode = 'G01', sel = 'BTC', mk = {}, fx = null, fxs = '', msrc = '', mt = '', ovr = {}, rows = [];
  var DUM = document.createElement('div');

  function g(i) { return document.getElementById(i) || DUM }
  function num(i) { return parseFloat(g(i).value) || 0 }
  function lng() { return window.CX ? window.CX.lang : undefined }
  function ok(r) { if (!r.ok) throw new Error('HTTP'); return r.json() }
  function fiat() { return g('cr-fiat').value }
  
  function nf(v, c, a, b) {
    var l = ['INR', 'PKR', 'BDT', 'NPR'].indexOf(c) > -1 ? 'en-IN' : lng(), o = { style: 'currency', currency: c };
    if (a !== undefined) { o.minimumFractionDigits = a; o.maximumFractionDigits = b }
    try { return new Intl.NumberFormat(l, o).format(v) } catch (e) { return v.toFixed(2) + ' ' + c }
  }
  
  function F(v) { return nf(v, fiat()) }
  function fp(v) { return v >= 1 ? nf(v, fiat()) : nf(v, fiat(), 2, 8) }
  function N(v, d) { return Number(v).toLocaleString(lng() || 'en', { maximumFractionDigits: d === undefined ? 8 : d }) }
  function pc(x) { return (x > 0 ? '+' : '') + x.toFixed(2) + '%' }
  function fnm(c) { try { return new Intl.DisplayNames([lng() || 'en'], { type: 'currency' }).of(c) } catch (e) { return CUR[c] || c } }
  function coin(s) { return C.filter(function(x) { return x[0] === s })[0] }
  function head(t, s) { g('cr-ht').textContent = t; g('cr-hs').textContent = s }
  function bad(m) { rows = []; head('Check your inputs', m); g('cr-out').innerHTML = '' }
  function pf(s) { if (ovr[s] > 0) { return ovr[s] } return (mk[s] && fx) ? mk[s].p * fx : 0 }
  function ac() { return 'BTC' }

  function calc() {
    var R = [], P = pf(ac()), cf = fiat();
    function add(c, l, v) { R.push([c, l, v]) }
    
    var v = num('cr-v1'), u = g('cr-u1').value;
    if (!(v > 0)) { bad('Enter an amount.'); return }
    
    var btc = v * { BTC: 1, sats: 1e-8, mBTC: 1e-3, bits: 1e-6 }[u];
    head(N(btc, 8) + ' BTC', P > 0 ? F(btc * P) : 'Add a BTC price');
    
    add('res-blue', 'Bitcoin (BTC)', N(btc, 8));
    add('', 'Satoshis', N(btc * 1e8, 3));
    add('', 'Millibitcoin (mBTC)', N(btc * 1e3, 5));
    add('', 'Microbitcoin (bits)', N(btc * 1e6, 2));
    
    if (P > 0) {
      add('res-green', 'Value in ' + cf, F(btc * P));
      add('', '1 BTC', fp(P));
      add('', '1 satoshi', fp(P / 1e8));
      add('res-yellow', '1 ' + cf + ' buys', N(1e8 / P, 2) + ' sats');
    }
    
    rows = R;
    g('cr-out').innerHTML = R.map(function(r) {
      return '<div class="result-item ' + (r[0] || '') + '"><span>' + r[1] + '</span><span>' + r[2] + '</span></div>';
    }).join('');
  }

  function renderMk() {
    var s = ac(), d = mk[s], h = '';
    if (d && fx) {
      var up = d.ch >= 0;
      h = '<div class="cr-mc"><small>' + s + ' price</small><b>' + fp(pf(s)) + '</b></div>' +
          '<div class="cr-mc"><small>24h change</small><b class="' + (up ? 'cr-up' : 'cr-dn') + '">' + (s === 'USDT' ? 'pegged' : pc(d.ch)) + '</b></div>' +
          '<div class="cr-mc"><small>24h high</small><b>' + fp(d.hi * fx) + '</b></div>' +
          '<div class="cr-mc"><small>24h low</small><b>' + fp(d.lo * fx) + '</b></div>';
    }
    g('cr-mk').innerHTML = h;
  }

  function syncPrice(force) {
    var s = ac(); g('cr-pl').textContent = s + ' price (' + fiat() + ')';
    var p = pf(s);
    if (p > 0 && (force || document.activeElement !== g('cr-price'))) {
      g('cr-price').value = p >= 1 ? p.toFixed(2) : p.toPrecision(4);
    }
  }

  function refreshAll() { calc(); renderMk(); syncPrice(false) }
  function setSrc() { g('cr-src').textContent = (msrc ? 'Prices: ' + msrc : 'Live prices unavailable') + (fxs ? ' | Rates: ' + fxs : '') }
  
  function loadMkt() {
    return fetch(MAPI + '?symbols=' + encodeURIComponent(JSON.stringify(SY))).then(ok).then(function(a) {
      a.forEach(function(t) { mk[t.symbol.replace('USDT', '')] = { p: +t.lastPrice, ch: +t.priceChangePercent, hi: +t.highPrice, lo: +t.lowPrice } });
      mk.USDT = { p: 1, ch: 0, hi: 1, lo: 1 }; msrc = 'Binance'; mt = new Date().toLocaleTimeString();
    }).catch(function() {});
  }

  function loadFx() {
    var f = fiat();
    if (f === 'USD') { fx = 1; fxs = 'USD'; return Promise.resolve() }
    return fetch(FXAPI + '/rate/usd/' + f.toLowerCase()).then(ok).then(function(d) {
      fx = d.rate; fxs = 'Frankfurter';
    }).catch(function() {
      if (SNAPFX[f]) { fx = SNAPFX[f]; fxs = 'Snapshot' } else { fx = null }
    });
  }

  function refresh() {
    if (!USEAPI) { refreshAll(); return }
    g('cr-ht').innerHTML = '<span class="fx-spinner"></span>'; g('cr-hs').textContent = 'Fetching...';
    Promise.all([loadMkt(), loadFx()]).then(function() { setSrc(); refreshAll() });
  }

  function parseCur(d) {
    var o = {};
    function put(c, n) { if (typeof c === 'string' && /^[A-Za-z]{3}$/.test(c)) { o[c.toUpperCase()] = n || c.toUpperCase() } }
    if (Array.isArray(d)) { d.forEach(function(x) { if (typeof x === 'string') { put(x, x) } else if (x) { if (!x.type || x.type === 'currency') { put(x.iso_code || x.code || x.currency || x.id, x.name) } } }) }
    else if (d && typeof d === 'object') { Object.keys(d).forEach(function(k) { var v = d[k]; put(k, typeof v === 'string' ? v : (v && v.name)) }) }
    return o;
  }

  function fillFiat() {
    var v = g('cr-fiat').value, all = Object.keys(CUR).sort();
    function opt(c) { return '<option value="' + c + '">' + c + ' - ' + fnm(c) + '</option>' }
    g('cr-fiat').innerHTML = '<optgroup label="Popular">' + POP.filter(function(c) { return CUR[c] }).map(opt).join('') + '</optgroup>' +
                             '<optgroup label="All currencies">' + all.filter(function(c) { return POP.indexOf(c) === -1 }).map(opt).join('') + '</optgroup>';
    if (v && CUR[v]) { g('cr-fiat').value = v }
  }

  function loadFiats() {
    return fetch(FXAPI + '/currencies').then(ok).then(parseCur).then(function(o) {
      if (Object.keys(o).length > 10) { CUR = o; fillFiat(); updFiat() }
    }).catch(function() {});
  }

  function updFiat() { var f = fiat(); g('cr-fc').textContent = f; g('cr-fn').textContent = fnm(f) }
  function flash(i, x) { var b = g(i), o = b.innerHTML; b.innerHTML = '\u2713 ' + x; b.classList.add('fx-ok'); setTimeout(function() { b.innerHTML = o; b.classList.remove('fx-ok') }, 1500) }
  function cp() { var t = rows.map(function(r) { return r[1] + ': ' + r[2] }).join('\n'); if (!t) { return } try { navigator.clipboard.writeText(t); flash('cr-cp', 'Copied') } catch (e) { window.prompt('Copy:', t) } }
  function sh() { var u = location.origin + location.pathname + '?coin=' + sel + '&fiat=' + fiat(); try { navigator.clipboard.writeText(u); flash('cr-sh', 'Link copied') } catch (e) { window.prompt('Copy:', u) } }
  function csv() { if (!rows.length) { return } var c = 'Item,Value\n' + rows.map(function(r) { return '"' + String(r[1]).replace(/"/g, '""') + '","' + String(r[2]).replace(/"/g, '""') + '"' }).join('\n'); var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + c], { type: 'text/csv;charset=utf-8;' })); a.download = 'satoshi.csv'; document.body.appendChild(a); a.click(); document.body.removeChild(a) }

  // INITIALIZATION
  fillFiat();
  var q = new URLSearchParams(location.search);
  g('cr-fiat').value = CUR[(q.get('fiat') || '').toUpperCase()] ? q.get('fiat').toUpperCase() : 'USD';
  updFiat();
  
  g('cr-fiat').onchange = function() { updFiat(); ovr = {}; refresh() };
  g('cr-go').onclick = function() { ovr = {}; refresh() };
  g('cr-price').oninput = function() { var v = parseFloat(g('cr-price').value); if (v > 0) { ovr[ac()] = v } else { delete ovr[ac()] } calc(); renderMk() };
  ['cr-v1', 'cr-u1'].forEach(function(i) { g(i).oninput = calc; g(i).onchange = calc });
  g('cr-cp').onclick = cp; g('cr-sh').onclick = sh; g('cr-csv').onclick = csv;
  
  refresh();
  if (USEAPI) loadFiats().then(function() { var p = (q.get('fiat') || '').toUpperCase(); if (CUR[p] && p !== fiat()) { g('cr-fiat').value = p; updFiat(); refresh() } })
  if (USEAPI) setInterval(function() { if (!document.hidden) { loadMkt().then(function() { setSrc(); refreshAll() }) } }, 60000);
});