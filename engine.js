const LANGS = ['en','es','fr','de','pt','ar','hi','zh','ja'];
const RTL   = ['ar'];

async function setLang(code){
  if(!LANGS.includes(code)) code = 'en';
  const dict = await (await fetch(`https://USERNAME.github.io/lang/${code}.json`)).json();
  document.querySelectorAll('[data-i18n]').forEach(el=>{
    el.textContent = dict[el.dataset.i18n] ?? el.textContent;
  });
  document.documentElement.lang = code;
  document.documentElement.dir  = RTL.includes(code) ? 'rtl' : 'ltr';
  try{ localStorage.setItem('lang', code); }catch(e){}
  window.CUR_LANG = code;
  // currency names + number formats
  const names = new Intl.DisplayNames([code], {type:'currency'});
  // e.g. names.of('USD')
}

// pick language: ?lang= → saved → browser → English
const q = new URLSearchParams(location.search).get('lang');
let saved=null; try{ saved=localStorage.getItem('lang'); }catch(e){}
setLang(q || saved || navigator.language.slice(0,2));