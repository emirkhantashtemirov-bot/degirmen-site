# -*- coding: utf-8 -*-
# Сборка сайта Degirmen Navoi: 4 языка (/, /kk/, /en/, /zh/), меню вшито в HTML для поиска.
import json, html, os, sys, urllib.parse
sys.path.insert(0, os.path.dirname(__file__))
from strings import T, LANGS, HTML_LANG, OG_LOCALE, LANG_LABEL, CATS, REVIEWS

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
import os
LIVE = os.environ.get('LIVE') == '1'
# Старые адреса приложения (оплата, вход, ярлык на экране телефона, ?doc= и т.п.) с главной уходят в /app/ с теми же параметрами
TOAPP = '<script>(function(){try{if(!/(^|\\.)degirmen-navoi\\.kz$/.test(location.hostname))return;var q=location.search,h=location.hash,f=navigator.standalone===true;q.replace(/^\\?/,"").split("&").forEach(function(p){var k=p.split("=")[0];if(/^(pay|o|doc|buy|mode|lang|etag|src|t|from)$/.test(k))f=true});if(/=/.test(h))f=true;if(f)location.replace("/app/"+q+h)}catch(e){}})()</script>\n'
BASE = 'https://degirmen-navoi.kz/'
WA = '77005550027'
IG = 'https://www.instagram.com/degirmen_navoi/'
GIS = 'https://2gis.kz/almaty/firm/70000001068625438'
LAT, LON = 43.199162, 76.887227
GMAP = 'https://www.google.com/maps/search/?api=1&query=%s,%s' % (LAT, LON)
YMAP = 'https://yandex.kz/maps/?pt=%s,%s&z=17&l=map' % (LON, LAT)
WIDGET = 'https://widgets.2gis.com/widget?type=firmsonmap&options=' + urllib.parse.quote(json.dumps(
    {"pos": {"lat": LAT, "lon": LON, "zoom": 16}, "opt": {"city": "almaty"}, "org": "70000001068625438"}, separators=(',', ':')))

MENU = json.load(open(os.path.join(os.path.dirname(__file__), 'menu.json'), encoding='utf8'))
FONTFACE = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fontface.css'), encoding='utf8').read()
e = lambda s: html.escape(s, quote=True)

def money(p):
    s = '{:,}'.format(p).replace(',', ' ')
    return s + ' ₸'

def lang_path(l):
    return '' if l == 'ru' else l + '/'

MILL = '''<svg viewBox="0 0 64 64" class="spk" aria-hidden="true"><defs><mask id="gk" maskUnits="userSpaceOnUse"><rect width="64" height="64" fill="#fff"/><g class="sail"><path d="M34.1 15.9L39.1 20.9L52.8 7.7L47.3 2.2ZM39.1 25.1L34.1 30.1L47.3 43.8L52.8 38.3ZM29.9 30.1L24.9 25.1L11.2 38.3L16.7 43.8ZM24.9 20.9L29.9 15.9L16.7 2.2L11.2 7.7Z" stroke="#000" stroke-width="3.4" stroke-linejoin="round"/></g><circle cx="32" cy="23" r="6.6"/><path d="M29.2 61V55.8a2.8 2.8 0 0 1 5.6 0V61z"/></mask></defs><path fill="currentColor" mask="url(#gk)" d="M22.5 61C24.5 48 25.6 38 27 28.5Q32 21 37 28.5C38.4 38 39.5 48 41.5 61z"/><g class="sail"><path fill="currentColor" fill-rule="evenodd" stroke="currentColor" stroke-width="1" stroke-linejoin="round" d="M34.1 15.9L39.1 20.9L52.8 7.7L47.3 2.2ZM39.1 25.1L34.1 30.1L47.3 43.8L52.8 38.3ZM29.9 30.1L24.9 25.1L11.2 38.3L16.7 43.8ZM24.9 20.9L29.9 15.9L16.7 2.2L11.2 7.7ZM38.3 15.2L39.8 16.7L48.7 7.9L47.1 6.3ZM39.8 29.3L38.3 30.8L47.1 39.7L48.7 38.1ZM25.7 30.8L24.2 29.3L15.3 38.1L16.9 39.7ZM24.2 16.7L25.7 15.2L16.9 6.3L15.3 7.9Z"/></g><circle class="hub" cx="32" cy="23" r="4.1"/></svg>'''
WA_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm0 18.15c-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 4.54 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24Zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.5.11-.11.25-.29.37-.43.13-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.56-1.35-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.06-.1-.22-.16-.47-.28Z"/></svg>'
IG_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.2c3.2 0 3.6 0 4.8.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8C2.4 3.9 4 2.4 7.2 2.3 8.4 2.2 8.8 2.2 12 2.2Zm0 4.9a4.9 4.9 0 1 0 0 9.8 4.9 4.9 0 0 0 0-9.8Zm0 8.1a3.2 3.2 0 1 1 0-6.4 3.2 3.2 0 0 1 0 6.4Zm5.1-9.4a1.15 1.15 0 1 0 0 2.3 1.15 1.15 0 0 0 0-2.3Z"/></svg>'

CSS = r'''
:root{--night:#120d0a;--esp:#1a130f;--cream:#f3eadc;--paper:#fffaf2;--ink:#2a1d15;--mu:#6e5848;--line:rgba(42,29,21,.13);
--terra:#b8432c;--brass:#c9a46a;--c-dim:rgba(241,232,218,.72);--c:#f1e8da;--pad:clamp(20px,5vw,64px);--max:1180px}
*{box-sizing:border-box;margin:0;padding:0}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{background:var(--night);color:var(--c);font-family:'Golos','PingFang SC','Noto Sans SC','Microsoft YaHei',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;
  font-size:17px;line-height:1.55;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
img,video{display:block;max-width:100%}
:focus-visible{outline:2px solid var(--brass);outline-offset:3px;border-radius:3px}
.wrap{max-width:var(--max);margin:0 auto;padding:0 var(--pad)}
h2{font-weight:500;font-size:clamp(30px,4.2vw,52px);line-height:1.08;letter-spacing:-.015em}
.lead{font-size:clamp(17px,1.4vw,19px);line-height:1.6}

/* шапка */
.hd{position:fixed;top:0;left:0;right:0;z-index:40;transition:background .35s ease,color .35s ease,box-shadow .35s ease}
.hd .in{display:flex;align-items:center;justify-content:space-between;gap:20px;height:68px;padding:0 var(--pad);max-width:1400px;margin:0 auto;font-size:15px}
.hd .home{color:var(--c-dim)}
.hd nav{display:flex;align-items:center;gap:26px}
.hd nav a.l{opacity:.78}.hd nav a.l:hover{opacity:1}
.hd .snd{background:none;border:0;color:inherit;font:inherit;cursor:pointer;display:grid;place-items:center;width:34px;height:34px;margin:0 -8px;border-radius:50%;opacity:.78;transition:opacity .25s ease,background .25s ease}
.hd .snd:hover{opacity:1;background:rgba(127,110,95,.14)}
.hd .snd .x{display:none}.hd .snd[aria-pressed=false] .w{display:none}.hd .snd[aria-pressed=false] .x{display:inline}
.hd .lang{position:relative}
.hd .lang summary{list-style:none;cursor:pointer;opacity:.78}
.hd .lang summary::-webkit-details-marker{display:none}
.hd .lang[open] summary{opacity:1}
.hd .lang ul{position:absolute;right:0;top:34px;list-style:none;background:var(--paper);color:var(--ink);border-radius:12px;padding:6px;min-width:96px;box-shadow:0 12px 30px rgba(0,0,0,.25)}
.hd .lang[open] ul{animation:drop .28s cubic-bezier(.2,.7,.2,1)}
@keyframes drop{from{opacity:0;transform:translateY(-6px)}}
.hd .lang li a{display:block;padding:8px 12px;border-radius:8px}.hd .lang li a:hover{background:rgba(42,29,21,.06)}
.hd .lang li a[aria-current]{color:var(--terra)}
.order{border:1px solid currentColor;padding:9px 18px;border-radius:40px;white-space:nowrap;transition:background .3s ease,color .3s ease,transform .3s ease}
.hd .order:hover{background:var(--c);color:var(--night)}
.hd.light .order:hover{background:var(--ink);color:var(--paper)}
.hd.solid{background:rgba(18,13,10,.82);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
@media(max-width:700px){.hd.solid{background:rgba(18,13,10,.95);backdrop-filter:none;-webkit-backdrop-filter:none}}
.hd.light{background:var(--cream);color:var(--ink);box-shadow:0 1px 0 var(--line)}
.hd.light .home{color:var(--mu)}

/* первый экран */
.hero{position:relative;height:100svh;min-height:580px;overflow:hidden;isolation:isolate;color:var(--c)}
.hero video,.hero .poster{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 42%;z-index:-2}
.hero::before{content:"";position:absolute;inset:0;z-index:-1;background:rgba(0,0,0,.38);transition:background 1.2s ease}
.hero::after{content:"";position:absolute;inset:0;z-index:-1;background:
 radial-gradient(120% 80% at 50% 48%,rgba(18,13,10,0) 0%,rgba(18,13,10,.35) 60%,rgba(18,13,10,.85) 100%),
 linear-gradient(to bottom,rgba(18,13,10,.55) 0%,rgba(18,13,10,0) 22%,rgba(18,13,10,0) 70%,rgba(18,13,10,.6) 100%)}
.center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 24px 40px;pointer-events:none}
.sig{font-family:'Sig',cursive;font-weight:400;line-height:1;font-size:clamp(96px,17vw,250px);color:var(--c);text-shadow:0 2px 30px rgba(0,0,0,.35);
 padding:.12em .35em .28em;margin-bottom:-.18em;clip-path:inset(0 100% 0 0);animation:write 2.4s cubic-bezier(.55,.1,.35,1) .5s forwards}
@keyframes write{to{clip-path:inset(0 -5% 0 0)}}
.hero .line{max-width:30ch;font-size:clamp(17px,1.6vw,21px);line-height:1.45;color:var(--c-dim);text-shadow:0 1px 14px rgba(0,0,0,.6);opacity:0;animation:fade 1s ease 2.6s forwards}
.hero .more{pointer-events:auto;margin-top:26px;color:var(--brass);font-size:16px;border-bottom:1px solid rgba(201,164,106,.5);padding-bottom:2px;opacity:0;animation:fade 1s ease 3s forwards}
@keyframes fade{to{opacity:1}}
@media(max-width:700px){.hero::after{background:radial-gradient(85% 34% at 50% 52%,rgba(18,13,10,.62) 0%,rgba(18,13,10,.3) 60%,rgba(18,13,10,0) 100%),
 radial-gradient(120% 80% at 50% 48%,rgba(18,13,10,0) 0%,rgba(18,13,10,.35) 60%,rgba(18,13,10,.85) 100%),
 linear-gradient(to bottom,rgba(18,13,10,.55) 0%,rgba(18,13,10,0) 22%,rgba(18,13,10,0) 70%,rgba(18,13,10,.6) 100%)}.hero .line{color:var(--c)}}
.pour,.dip{height:clamp(44px,6vw,84px);pointer-events:none;overflow:hidden}
.pour{position:absolute;left:0;right:0;bottom:-1px;z-index:1}
.pour svg,.dip svg{position:absolute;left:0;bottom:0;width:200%;height:100%;display:block;will-change:transform}
.pour path{fill:var(--cream)}
.w1{opacity:.45;animation:drift 26s linear infinite reverse}
.w2{animation:drift 19s linear infinite}
.off .w1,.off .w2{animation-play-state:paused}
@keyframes drift{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}

/* светлая часть */
.milk{background:var(--cream);color:var(--ink)}
.sec{padding:clamp(72px,10vw,140px) 0}
.sec+.sec{padding-top:0}

.about .grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(32px,6vw,96px);align-items:center}
.about .film{border-radius:22px;overflow:hidden;aspect-ratio:4/5;background:#e7dac6}
.about .film video,.about .film img{width:100%;height:100%;object-fit:cover}
.about h2{margin-bottom:22px}
.about .lead{color:var(--mu);max-width:44ch}
.facts{margin-top:38px;border-top:1px solid var(--line)}
.facts div{display:grid;grid-template-columns:minmax(120px,190px) 1fr;gap:18px;padding:15px 0;border-bottom:1px solid var(--line)}
.facts dt{color:var(--mu)}
.facts dd{font-weight:500}

.menu .top{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap}
.menu .top p{color:var(--mu);max-width:46ch;margin-top:14px}
.btn{display:inline-flex;align-items:center;gap:10px;background:var(--ink);color:var(--paper);border-radius:40px;padding:14px 24px;font-weight:500;font-size:16px}
.btn{transition:background .3s ease,border-color .3s ease,color .3s ease,transform .3s cubic-bezier(.2,.7,.2,1)}
.btn:hover{background:#3a2a1f}
.btn:active,.pill:active,.order:active{transform:scale(.97)}
.btn.ghost{background:none;color:var(--ink);border:1px solid rgba(42,29,21,.35)}
.btn.ghost:hover{border-color:var(--ink)}
.tabs{position:sticky;top:68px;z-index:5;background:var(--cream);margin:40px 0 8px;border-bottom:1px solid var(--line)}
.tabs .in{position:relative;display:flex;gap:28px;overflow-x:auto;scrollbar-width:none;padding:0}
.tabs .in::-webkit-scrollbar{display:none}
.tabs a{padding:14px 0;white-space:nowrap;color:var(--mu);transition:color .3s ease}
.tabs a:hover,.tabs a.on{color:var(--ink)}
.tabs .bar{position:absolute;left:0;bottom:0;height:2px;width:1px;background:var(--terra);transform-origin:0 0;transition:transform .5s cubic-bezier(.65,0,.25,1)}
.cat{padding-top:44px;scroll-margin-top:130px}
section[id]{scroll-margin-top:84px}
.cat h3{font-weight:500;font-size:22px;margin-bottom:10px}
.items{display:grid;grid-template-columns:1fr 1fr;column-gap:clamp(24px,4vw,56px)}
.it{display:grid;grid-template-columns:76px 1fr auto;gap:16px;align-items:center;padding:16px 0;border-bottom:1px solid var(--line);cursor:pointer}
.it .ph{width:76px;height:76px;border-radius:14px;overflow:hidden;background:#e7dac6}
.it img{width:100%;height:100%;object-fit:cover;transition:transform .7s cubic-bezier(.2,.7,.2,1)}
.it:hover img{transform:scale(1.08)}
.it .nm,.it .pr{transition:color .3s ease}
.it .nm{display:block;font-weight:500;font-size:17px;line-height:1.3}
.it .ds{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;color:var(--mu);font-size:14.5px;line-height:1.45;margin-top:4px}
.it .pr{font-weight:500;white-space:nowrap;font-variant-numeric:tabular-nums;align-self:start;padding-top:2px}
.it:hover .nm,.it:hover .pr{color:var(--terra)}

.bw .grid{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:clamp(32px,6vw,96px);align-items:center}
.bw .film{border-radius:22px;overflow:hidden;aspect-ratio:1;background:#e7dac6}
.bw .film video,.bw .film img{width:100%;height:100%;object-fit:cover}
.bw .lead{color:var(--mu);margin:20px 0 0;max-width:46ch}
.bw .facts{margin-top:30px}
.bw .acts{display:flex;gap:12px;flex-wrap:wrap;margin-top:30px}

.rev .head{display:flex;justify-content:space-between;align-items:flex-end;gap:24px;flex-wrap:wrap;margin-bottom:40px}
.score{display:flex;align-items:baseline;gap:14px}
.score b{font-weight:500;font-size:clamp(56px,7vw,88px);line-height:1;letter-spacing:-.03em}
.score span{color:var(--mu);line-height:1.35}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.card{background:var(--paper);border-radius:20px;padding:26px 26px 22px;display:flex;flex-direction:column;justify-content:space-between;gap:22px;box-shadow:0 1px 0 rgba(42,29,21,.05);transition:box-shadow .5s ease,translate .5s cubic-bezier(.2,.7,.2,1)}
.card:hover{translate:0 -4px;box-shadow:0 18px 40px -18px rgba(42,29,21,.25)}
.card q{quotes:"«" "»";font-size:17px;line-height:1.5}
.card .who{color:var(--mu);font-size:14px}
.rev .foot{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-top:28px;color:var(--mu);font-size:14.5px}
.rev .foot a{color:var(--ink);border-bottom:1px solid rgba(42,29,21,.3)}

/* тёмная часть */
.dip{background:var(--cream);position:relative;margin-top:-1px}
.dip path{fill:var(--esp)}
.dip .w1 path{fill:#8b6446}
.night{background:var(--esp);color:var(--c)}
.night .lead{color:var(--c-dim)}
.jobs .grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(32px,6vw,96px)}
.jobs .lead{margin-top:18px;max-width:40ch}
.roles{border-top:1px solid rgba(241,232,218,.14)}
.role{display:grid;grid-template-columns:1fr auto;gap:18px;align-items:center;padding:22px 0;border-bottom:1px solid rgba(241,232,218,.14)}
.role b{display:block;font-weight:500;font-size:22px}
.role span{color:var(--c-dim);font-size:15px}
.pill{display:inline-flex;align-items:center;gap:8px;border:1px solid rgba(241,232,218,.4);border-radius:40px;padding:10px 18px;white-space:nowrap;font-size:15px}
.pill{transition:border-color .3s ease,background .3s ease,transform .3s cubic-bezier(.2,.7,.2,1)}
.pill:hover{border-color:var(--c);background:rgba(241,232,218,.06)}
.pill svg{width:18px;height:18px;fill:currentColor}
.contacts .grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:clamp(32px,6vw,96px);align-items:start}
.contacts dl{margin-top:30px;border-top:1px solid rgba(241,232,218,.14)}
.contacts dl div{display:grid;grid-template-columns:120px 1fr;gap:16px;padding:15px 0;border-bottom:1px solid rgba(241,232,218,.14)}
.contacts dt{color:var(--c-dim)}
.contacts dd a{border-bottom:1px solid rgba(241,232,218,.3)}
.routes{display:flex;gap:10px;flex-wrap:wrap;margin-top:26px}
.map{position:relative;border-radius:22px;overflow:hidden;aspect-ratio:4/3;background:#231a14;border:1px solid rgba(241,232,218,.1)}
.map iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
.map .ph{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;text-align:center;padding:24px;
 background:radial-gradient(70% 60% at 50% 45%,rgba(201,164,106,.12),rgba(201,164,106,0) 70%),
 repeating-linear-gradient(0deg,rgba(241,232,218,.045) 0 1px,transparent 1px 44px),repeating-linear-gradient(90deg,rgba(241,232,218,.045) 0 1px,transparent 1px 44px)}
.map .pin{width:44px;height:44px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--terra);box-shadow:0 8px 24px rgba(0,0,0,.4)}
.map .ph b{font-weight:500;font-size:18px}
.map .ph small{color:var(--c-dim);font-size:13px}
.map button{font:inherit;cursor:pointer;color:var(--c);background:none}

footer{background:var(--esp);color:var(--c-dim);padding:20px 0 40px;font-size:14.5px}
footer .sig2{font-family:'Sig',cursive;color:var(--brass);font-size:clamp(84px,12vw,170px);line-height:1;padding:.1em .15em .2em;opacity:.9}
footer .row{display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;border-top:1px solid rgba(241,232,218,.14);padding-top:22px}
footer .row div{display:flex;gap:22px;flex-wrap:wrap}
footer a:hover{color:var(--c)}
.draft{background:var(--esp);color:rgba(241,232,218,.4);text-align:center;font-size:13px;padding:0 20px 28px}

.fab{position:fixed;right:20px;bottom:20px;z-index:45;width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:#1f5c3d;color:#fff;
 box-shadow:0 10px 28px rgba(0,0,0,.28);transform:translateY(90px);transition:transform .45s cubic-bezier(.2,.8,.2,1)}
.fab.show{transform:none}
.fab svg{width:28px;height:28px;fill:#fff}

/* переход в приложение: «молоко в кофе» */
body.leaving .hero video{transition:transform 1.2s cubic-bezier(.65,0,.25,1);transform:scale(1.07)}
body.leaving .hero::before{background:rgba(0,0,0,.72)}
#go{position:fixed;inset:0;z-index:60;visibility:hidden;color:#2a1d15;overflow:hidden;transition:visibility 0s 1.2s}
#go.on{visibility:visible;transition:none}
#go .mk{position:absolute;left:0;right:0;bottom:0;top:-70px;transform:translateY(105%);transition:transform 1.2s cubic-bezier(.65,0,.25,1)}
#go.on .mk{transform:translateY(0)}
#go .wave{position:absolute;top:0;left:0;width:200%;height:70px}
#go.on .wave{animation:wave 2.6s linear infinite}
#go .wave path{fill:#f8efe2}
#go .body{position:absolute;top:68px;left:0;right:0;bottom:0;background:linear-gradient(#f8efe2,rgba(248,239,226,0) 160px),radial-gradient(120% 70% at 50% 28%,#f8efe2 0,#ecdcc4 62%,#e2cdb0 100%)}
@keyframes wave{to{transform:translateX(-50%)}}
#go .shot{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 70%;opacity:0;transform:scale(1.06);transition:opacity 1.1s ease,transform 6s cubic-bezier(.2,.6,.3,1)}
#go.on .shot{opacity:1;transform:scale(1);transition-delay:.95s,.95s}
#go .fd{position:absolute;inset:0;background:linear-gradient(to bottom,rgba(246,236,222,.97) 0,rgba(246,236,222,.93) 30%,rgba(246,236,222,.5) 45%,rgba(246,236,222,0) 60%),linear-gradient(to top,rgba(42,29,21,.18),rgba(42,29,21,0) 22%)}
#go .spb{position:absolute;left:0;right:0;top:13vh;display:flex;flex-direction:column;align-items:center;gap:14px}
#go .spk{width:86px;height:86px;color:#2a1d15;opacity:0;filter:drop-shadow(0 10px 18px rgba(92,60,30,.18))}
#go .spk .sail{transform-box:view-box;transform-origin:32px 23px}
#go .spk .hub{fill:#b8432c}
#go.on .spk{animation:pop .9s cubic-bezier(.2,.8,.2,1) .75s both}
#go.on .spk .sail{animation:sail 2.4s cubic-bezier(.3,.6,.25,1) .75s both,spin 9s linear 3.15s infinite}
@keyframes pop{from{opacity:0;transform:translateY(14px) scale(.9)}to{opacity:1;transform:none}}
@keyframes sail{from{transform:rotate(-200deg)}to{transform:rotate(0)}}
@keyframes spin{to{transform:rotate(360deg)}}
#go .spw{display:flex;gap:.42em;font-weight:500;font-size:25px;line-height:1}
#go .spw i{font-style:normal;display:inline-block;opacity:0;transform:translateY(10px)}
#go.on .spw i{animation:rise .7s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(1.05s + var(--i)*55ms)}
#go .spt{font-size:12px;font-weight:500;letter-spacing:.28em;color:#7a5a3f;opacity:0}
#go.on .spt{animation:rise .8s ease 1.6s both}
@keyframes rise{to{opacity:1;transform:none}}
#go .hand{position:absolute;left:50%;bottom:40px;transform:translate(-50%,12px);width:min(340px,calc(100% - 40px));background:rgba(255,250,242,.92);backdrop-filter:blur(8px);
 border-radius:18px;padding:18px 20px;text-align:center;box-shadow:0 10px 30px rgba(42,29,21,.18);opacity:0;pointer-events:none;transition:opacity .5s ease,transform .5s ease}
#go.ready .hand{opacity:1;transform:translate(-50%,0);pointer-events:auto}
#go .hand p{font-size:15px;line-height:1.45;color:#5c4636}
#go .hand button{margin-top:12px;font:inherit;font-size:15px;color:#2a1d15;background:none;border:1px solid rgba(42,29,21,.35);border-radius:40px;padding:9px 18px;cursor:pointer}
#go:not(.on) .spb,#go:not(.on) .shot{opacity:0;transition:opacity .3s ease}

@media (max-width:900px){
 .about .grid,.bw .grid,.jobs .grid,.contacts .grid{grid-template-columns:1fr}
 .about .film{aspect-ratio:4/5;max-height:72svh}
 .bw .film{order:-1}
 .items{grid-template-columns:1fr}
 .cards{grid-template-columns:1fr 1fr}
}
@media (max-width:700px){
 body{font-size:16px}
 .hd .in{height:60px}
 .hd nav{gap:16px;margin-left:auto}
 .hide-m{display:none}
 .tabs{top:60px}
 .sig{font-size:clamp(60px,21vw,112px);padding:.12em .22em .3em;margin-bottom:-.05em}
 .hero::before{background:rgba(0,0,0,.5)}
 .hero .line{font-size:17px;max-width:24ch}
 .cards{grid-template-columns:1fr}
 .it{grid-template-columns:64px 1fr auto;gap:14px}
 .it .ph{width:64px;height:64px;border-radius:12px}
 .js .items .rv{opacity:1;translate:none;transition:none}
 .facts div{grid-template-columns:120px 1fr}
 .role{grid-template-columns:1fr}
 .role .pill{justify-self:start}
 .contacts dl div{grid-template-columns:100px 1fr}
 .map{aspect-ratio:1}
 .fab{right:16px;bottom:16px}
}
/* движение: появления при прокрутке, параллакс, подписи */
@view-transition{navigation:auto}
::view-transition-old(root),::view-transition-new(root){animation-duration:.45s}
.hd{animation:hdIn .9s cubic-bezier(.2,.7,.2,1) .2s both}
@keyframes hdIn{from{opacity:0;transform:translateY(-10px)}}
.hero video{opacity:0;transition:opacity 1.2s ease}
.hero video.live{opacity:1}
.hero video,.hero .poster{translate:0 calc(var(--p,0) * 22vh);scale:calc(1 + var(--p,0) * .06)}
.center{translate:0 calc(var(--p,0) * -9vh);opacity:calc(1 - var(--p,0) * 1.7)}
.js .rv{opacity:0;translate:0 26px;transition:opacity .9s cubic-bezier(.2,.7,.2,1),translate 1.1s cubic-bezier(.2,.7,.2,1);transition-delay:var(--d,0ms)}
.js .rv.in{opacity:1;translate:0 0}
.js .film.rv{opacity:1;translate:none;clip-path:inset(9% 7% 9% 7% round 22px);transition:clip-path 1.5s cubic-bezier(.65,0,.25,1)}
.js .film.rv video,.js .film.rv img{scale:1.16;transition:scale 1.8s cubic-bezier(.2,.7,.2,1)}
.js .film.rv.in{clip-path:inset(0 0 0 0 round 22px)}
.js .film.rv.in video,.js .film.rv.in img{scale:1}
.sig2 span{display:inline-block;padding:0 .15em}
.js .sig2.rv{opacity:.9;translate:none}
.js .sig2.rv span{clip-path:inset(0 100% 0 0);transition:clip-path 2.4s cubic-bezier(.55,.1,.35,1) .2s}
.js .sig2.rv.in span{clip-path:inset(0 0 0 0)}
.js .facts.rv div,.js .roles.rv .role,.js .contacts dl.rv div{opacity:0;translate:0 14px;transition:opacity .8s ease,translate .9s cubic-bezier(.2,.7,.2,1);transition-delay:calc(var(--k,0) * 70ms + 150ms)}
.js .facts.rv.in div,.js .roles.rv.in .role,.js .contacts dl.rv.in div{opacity:1;translate:0 0}
.js .facts.rv,.js .roles.rv,.js .contacts dl.rv{opacity:1;translate:none}
.js .map.rv .pin{translate:0 -34px;opacity:0;transition:translate .9s cubic-bezier(.3,1.5,.5,1) .5s,opacity .3s ease .5s}
.js .map.rv.in .pin{translate:0 0;opacity:1}

@media (prefers-reduced-motion:reduce){
 .w1,.w2{animation:none}
 .hd{animation:none}
 .hero video{transition:none}
 .hero video,.hero .poster,.center{translate:none;scale:none;opacity:1}
 .js .rv,.js .rv div,.js .rv .role,.js .film.rv video,.js .film.rv img,.js .sig2.rv span,.js .map.rv .pin{opacity:1!important;translate:none!important;scale:none!important;clip-path:none!important;transition:none!important}
 .js .film.rv{clip-path:inset(0 round 22px)!important}
 .it img,.card{transition:none}
 ::view-transition-old(root),::view-transition-new(root){animation:none}
 html{scroll-behavior:auto}
 .sig{animation:none;clip-path:none}
 .hero .line,.hero .more{animation:none;opacity:1}
 .hero video,.center{transition:opacity .3s ease}
 body.leaving .hero video{transform:none}
 #go .mk{transform:none;opacity:0;transition:opacity .4s ease}
 #go.on .mk{opacity:1}
 #go .wave,#go.on .wave{animation:none}
 #go.on .spk,#go.on .spk .sail,#go.on .spw i,#go.on .spt{animation:none;opacity:1;transform:none}
 #go.on .shot{transition:opacity .4s ease;transition-delay:0s}
}
'''

SND_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path class="w" d="M15.5 9.2a4 4 0 0 1 0 5.6M18.2 6.7a7.6 7.6 0 0 1 0 10.6"/><path class="x" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>'

SND_JS = r'''
/* звуки нажатий: только шорох и щелчок из шума, без нот и мелодий; включаются после первого касания */
(function(){
var d=document,K='dg-snd',on=true,ac=null,nb=null;try{on=localStorage.getItem(K)!=='0'}catch(e){}
var bt=d.querySelector('.hd .snd');function paint(){if(bt)bt.setAttribute('aria-pressed',on?'true':'false')}paint();
function ctx(){if(!ac){var A=window.AudioContext||window.webkitAudioContext;if(!A)return null;try{ac=new A()}catch(e){return null}
 var n=ac.sampleRate,b=ac.createBuffer(1,n,n),c=b.getChannelData(0);for(var i=0;i<n;i++)c[i]=Math.random()*2-1;nb=b}
 if(ac.state=='suspended')ac.resume();return ac}
function play(dur,f1,f2,q,vol,peak,type){var a=ctx();if(!a)return;var t=a.currentTime+.005,s=a.createBufferSource(),f=a.createBiquadFilter(),g=a.createGain();
 s.buffer=nb;f.type=type||'bandpass';f.Q.value=q;f.frequency.setValueAtTime(f1,t);if(f2)f.frequency.exponentialRampToValueAtTime(f2,t+dur);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+dur*peak);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
 s.connect(f);f.connect(g);g.connect(a.destination);s.start(t,Math.random()*.6);s.stop(t+dur+.03)}
var S={tap:function(){play(.04,3400,1900,1.1,.11,.08)},tab:function(){play(.06,1500,950,1.4,.1,.1)},
 swoosh:function(){play(1.15,260,1700,.8,.07,.45,'lowpass')}};
if(bt)bt.addEventListener('click',function(ev){ev.stopPropagation();on=!on;try{localStorage.setItem(K,on?'1':'0')}catch(e){}paint();if(on)S.tap()});
d.addEventListener('click',function(ev){if(!on)return;var el=ev.target.closest&&ev.target.closest('a,button,summary');if(!el||el==bt)return;
 if(el.hasAttribute('data-app'))S.swoosh();else if(el.closest('.tabs'))S.tab();else S.tap()},true);
})();
'''

JS = r'''
(function(){
var d=document,hd=d.querySelector('.hd'),hero=d.querySelector('.hero'),fab=d.querySelector('.fab');
var real=/(^|\.)degirmen-navoi\.kz$/.test(location.hostname);
/* шапка: прозрачная на видео, тёмная или светлая по разделу под ней */
var zones=[].slice.call(d.querySelectorAll('[data-hd]'));
function tone(){var y=hd.offsetHeight/2,t='top';
 if(scrollY>40){t='dark';for(var i=0;i<zones.length;i++){var r=zones[i].getBoundingClientRect();if(r.top<=y&&r.bottom>y){t=zones[i].getAttribute('data-hd');break}}}
 hd.classList.toggle('solid',t=='dark');hd.classList.toggle('light',t=='light');
 fab.classList.toggle('show',scrollY>innerHeight*.6)}
var tt=0;addEventListener('scroll',function(){if(!tt)tt=requestAnimationFrame(function(){tt=0;tone()})},{passive:true});addEventListener('resize',tone);tone();
/* вкладки меню */
var tabs=[].slice.call(d.querySelectorAll('.tabs a')),cats=tabs.map(function(a){return d.getElementById(a.getAttribute('href').slice(1))});
var bar=d.querySelector('.tabs .bar'),cur=-1;
function tab(){var on=0;for(var i=0;i<cats.length;i++){if(cats[i].getBoundingClientRect().top<180)on=i}
 tabs.forEach(function(a,i){a.classList.toggle('on',i==on)});var a=tabs[on];if(!a)return;
 if(bar)bar.style.transform='translateX('+a.offsetLeft+'px) scaleX('+a.offsetWidth+')';
 if(on!=cur&&a.parentNode.scrollTo)a.parentNode.scrollTo({left:a.offsetLeft-20,behavior:(cur<0||innerWidth<=700)?'auto':'smooth'});cur=on}
addEventListener('resize',function(){cur=-2;tab()});
var tq;addEventListener('scroll',function(){clearTimeout(tq);tq=setTimeout(tab,60)},{passive:true});tab();
var still=matchMedia('(prefers-reduced-motion: reduce)').matches;
/* видео первого экрана проявляется, когда пошло */
var hv=hero.querySelector('video');if(hv){var lv=function(){hv.classList.add('live')};if(hv.readyState>2&&!hv.paused)lv();else hv.addEventListener('playing',lv,{once:true})}
/* первый экран уходит мягко: видео медленнее, надпись растворяется */
if(!still){var tk=0;addEventListener('scroll',function(){if(tk)return;tk=requestAnimationFrame(function(){tk=0;
 var p=Math.min(Math.max(scrollY/innerHeight,0),1);if(p<1||hero.style.getPropertyValue('--p')!='1')hero.style.setProperty('--p',p.toFixed(4))})},{passive:true})}
/* разделы появляются при прокрутке */
function mark(sel,step,cap){[].forEach.call(d.querySelectorAll(sel),function(el,i){el.classList.add('rv');if(step)el.style.setProperty('--d',Math.min(i*step,cap||400)+'ms')})}
mark('.sec h2');mark('.sec .lead');mark('.menu .top p');mark('.menu .top .btn');mark('.film');mark('.facts');mark('.bw .acts');
mark('.score');mark('.rev .foot');mark('.roles');mark('.contacts dl');mark('.routes');mark('.map');mark('footer .sig2');mark('.cat h3');
[].forEach.call(d.querySelectorAll('.items'),function(g){[].forEach.call(g.children,function(el,i){el.classList.add('rv');el.style.setProperty('--d',Math.min((i%2)*70+Math.floor(i/2)*45,360)+'ms')})});
mark('.card',80,320);
[].forEach.call(d.querySelectorAll('.facts div,.roles .role,.contacts dl div'),function(el){el.style.setProperty('--k',[].indexOf.call(el.parentNode.children,el))});
var sc=d.querySelector('.score b');
function count(){if(!sc||still)return;var n=parseFloat(sc.getAttribute('data-n')),sep=sc.textContent.indexOf(',')>0?',':'.',t0=0;
 function f(t){if(!t0)t0=t;var k=Math.min((t-t0)/1400,1),v=n*(1-Math.pow(1-k,3));sc.textContent=v.toFixed(1).replace('.',sep);if(k<1)requestAnimationFrame(f)}requestAnimationFrame(f)}
var rvs=[].slice.call(d.querySelectorAll('.rv'));
if(still||!('IntersectionObserver' in window)){rvs.forEach(function(el){el.classList.add('in')})}
else{var io=new IntersectionObserver(function(es){es.forEach(function(en){if(!en.isIntersecting)return;en.target.classList.add('in');io.unobserve(en.target);
 if(en.target.classList.contains('score'))count()})},{rootMargin:'0px 0px -9% 0px',threshold:.01});rvs.forEach(function(el){io.observe(el)})}
/* карта 2ГИС: грузим только по нажатию */
var mb=d.querySelector('.map button');if(mb)mb.addEventListener('click',function(){var m=mb.closest('.map');
 if(!real&&!/githack|github/.test(location.hostname)){window.open(m.getAttribute('data-link'),'_blank','noopener');return}
 var f=d.createElement('iframe');f.src=m.getAttribute('data-src');f.title=mb.getAttribute('data-title');f.loading='lazy';m.appendChild(f);mb.parentNode.remove()});
/* переход в приложение: молоко заливает тёмный сайт, дальше заставка приложения */
var go=d.getElementById('go'),tm;
function open(e){var a=e.currentTarget;if(e.metaKey||e.ctrlKey||e.shiftKey||e.button)return;e.preventDefault();if(go.classList.contains('on'))return;
 d.body.classList.add('leaving');go.classList.add('on');go.setAttribute('aria-hidden','false');
 if(real){tm=setTimeout(function(){var h=a.getAttribute('href');location.href=h+(h.indexOf('?')<0?'?':'&')+'from=site'},1900);return}
 tm=setTimeout(function(){go.classList.add('ready');d.getElementById('back').focus()},2700)}
[].forEach.call(d.querySelectorAll('[data-app]'),function(a){a.addEventListener('click',open)});
d.getElementById('back').addEventListener('click',function(){clearTimeout(tm);go.classList.remove('ready','on');go.setAttribute('aria-hidden','true');d.body.classList.remove('leaving')});
addEventListener('pageshow',function(ev){if(ev.persisted){go.classList.remove('ready','on');d.body.classList.remove('leaving')}});
/* видео и бегущие волны работают только на экране: телефон не греется и не тормозит */
var vids=[].slice.call(d.querySelectorAll('video')),wv=[].slice.call(d.querySelectorAll('.pour,.dip'));
function run(v){if(v._in===false||d.hidden)return;var p=v.play();if(p&&p.catch)p.catch(function(){})}
if('IntersectionObserver' in window){var vo=new IntersectionObserver(function(es){es.forEach(function(en){var el=en.target;el._in=en.isIntersecting;
 if(el.tagName=='VIDEO'){if(el._in)run(el);else el.pause()}else el.classList.toggle('off',!el._in)})},{rootMargin:'100px 0px'});
 vids.concat(wv).forEach(function(el){vo.observe(el)})}
d.addEventListener('visibilitychange',function(){vids.forEach(function(v){if(d.hidden)v.pause();else run(v)})});
})();
'''

def wave_path(y=44, a=22, period=720, width=2880, h=80):
    d = 'M0 %d' % y
    x = 0; up = True
    while x < width:
        q = period / 4
        cy = y - a if up else y + a
        d += ' C%d %d %d %d %d %d' % (x + q * .55, cy, x + period / 2 - q * .55, cy, x + period / 2, y)
        x += period / 2; up = not up
    return d + ' V%d H0Z' % h

def wave_svg(cls):
    return ('<div class="%s" aria-hidden="true"><svg class="w1" viewBox="0 0 2880 80" preserveAspectRatio="none"><path d="%s"/></svg>'
            '<svg class="w2" viewBox="0 0 2880 80" preserveAspectRatio="none"><path d="%s"/></svg></div>' % (cls, wave_path(40, 14, 1440), wave_path(46, 22, 720)))

def jsonld(l, t):
    url = BASE + lang_path(l)
    sections = []
    for c in CATS:
        items = [m for m in MENU if m['c'] == c]
        sections.append({"@type": "MenuSection", "name": t['cats'][c], "hasMenuItem": [
            {"@type": "MenuItem", "name": m['n'][l], "description": m['d'][l],
             "offers": {"@type": "Offer", "price": str(m['p']), "priceCurrency": "KZT"}} for m in items]})
    biz = {
        "@context": "https://schema.org",
        "@type": ["Restaurant", "CafeOrCoffeeShop"],
        "@id": BASE + "#place",
        "name": "Degirmen Navoi",
        "alternateName": ALT_NAMES,
        "url": url,
        "inLanguage": HTML_LANG[l],
        "description": t['desc'],
        "image": [BASE + "media/v/site_grill.jpg"],
        "logo": BASE + "media/logo-mill.svg",
        "telephone": "+77005550027",
        "servesCuisine": t['cuisine'],
        "priceRange": "400-4790 KZT",
        "currenciesAccepted": "KZT",
        "paymentAccepted": "Kaspi, Halyk",
        "address": {"@type": "PostalAddress", "streetAddress": "ул. Навои, 310А", "addressLocality": "Алматы", "addressCountry": "KZ"},
        "geo": {"@type": "GeoCoordinates", "latitude": LAT, "longitude": LON},
        "hasMap": GIS,
        "openingHoursSpecification": [{"@type": "OpeningHoursSpecification",
            "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"], "opens": "08:00", "closes": "22:00"}],
        "amenityFeature": [
            {"@type": "LocationFeatureSpecification", "name": "Wi-Fi", "value": True},
            {"@type": "LocationFeatureSpecification", "name": "Power outlets", "value": True},
            {"@type": "LocationFeatureSpecification", "name": "Halal", "value": True}],
        "acceptsReservations": False,
        "employee": {"@type": "Person", "name": t['c_exec_v'], "jobTitle": t['c_exec']},
        "sameAs": [IG, GIS],
        "potentialAction": {"@type": "OrderAction", "target": BASE + "app/"},
        "hasMenu": {"@type": "Menu", "name": t['menu_h'], "url": url + "#menu", "hasMenuSection": sections},
        "parentOrganization": {"@type": "Organization", "name": "ТОО «Halal Trade Company»", "taxID": "211040003991"},
    }
    jobs = [{
        "@context": "https://schema.org", "@type": "JobPosting",
        "title": r, "description": "<p>%s. WhatsApp: +7 700 555 00 27</p>" % e(ds),
        "datePosted": "2026-12-02",
        "hiringOrganization": {"@type": "Organization", "name": "Degirmen Navoi", "sameAs": BASE},
        "jobLocation": {"@type": "Place", "address": {"@type": "PostalAddress", "streetAddress": "ул. Навои, 310А", "addressLocality": "Алматы", "addressCountry": "KZ"}},
    } for r, ds in t['jobs']]
    site = {"@context": "https://schema.org", "@type": "WebSite", "@id": BASE + "#site",
            "name": "Дегирмен Навои", "alternateName": ALT_NAMES, "url": BASE, "inLanguage": HTML_LANG[l]}
    return [biz, site] + jobs

ALT_NAMES = ["Дегирмен Навои", "Дегирмен", "Degirmen", "Değirmen Navoi", "Дегирмен на Навои", "Дегирмен Алматы"]

def page(l):
    t = T[l]
    P = '' if l == 'ru' else '../'
    here = BASE + lang_path(l)
    app = '/app/'
    wa = 'https://wa.me/' + WA
    out = []
    w = out.append
    w('<!doctype html>\n<html lang="%s">\n<head>\n<meta charset="utf-8">\n<script>document.documentElement.className="js"</script>\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n' % HTML_LANG[l])
    if LIVE and l == 'ru': w(TOAPP)
    w('<title>%s</title>\n<meta name="description" content="%s">\n' % (e(t['title']), e(t['desc'])))
    w('<meta name="theme-color" content="#120d0a">\n<link rel="canonical" href="%s">\n' % here)
    for x in LANGS:
        w('<link rel="alternate" hreflang="%s" href="%s">\n' % (HTML_LANG[x] if x != 'zh' else 'zh-Hans', BASE + lang_path(x)))
    w('<link rel="alternate" hreflang="x-default" href="%s">\n' % BASE)
    w('<meta property="og:type" content="website">\n<meta property="og:site_name" content="Degirmen Navoi">\n')
    w('<meta property="og:title" content="%s">\n<meta property="og:description" content="%s">\n' % (e(t['title']), e(t['desc'])))
    w('<meta property="og:url" content="%s">\n<meta property="og:image" content="%smedia/v/site_grill.jpg">\n<meta property="og:locale" content="%s">\n' % (here, BASE, OG_LOCALE[l]))
    w('<meta name="geo.region" content="KZ-75">\n<meta name="geo.placename" content="Almaty">\n<meta name="geo.position" content="%s;%s">\n<meta name="ICBM" content="%s, %s">\n' % (LAT, LON, LAT, LON))
    w('<link rel="icon" href="%sfavicon.ico" sizes="48x48">\n' % P)
    w('<link rel="icon" href="%smedia/icon/favicon-96.png" type="image/png" sizes="96x96">\n' % P)
    w('<link rel="icon" href="%smedia/icon/icon-192-v2.png" type="image/png" sizes="192x192">\n' % P)
    w('<link rel="apple-touch-icon" href="%smedia/icon/apple-touch-icon-v2.png">\n' % P)
    w('<link rel="preload" href="%ss/f/sig.ttf" as="font" type="font/ttf" crossorigin>\n' % P)
    for j in jsonld(l, t):
        w('<script type="application/ld+json">%s</script>\n' % json.dumps(j, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/'))
    w('<style>\n' + FONTFACE.replace('%P%', P) + CSS + '</style>\n</head>\n<body>\n')

    # шапка
    langs = ''.join('<li><a href="%s" hreflang="%s"%s>%s</a></li>' % ((P + lang_path(x)) or './', HTML_LANG[x], ' aria-current="page"' if x == l else '', LANG_LABEL[x]) for x in LANGS)
    w('<header class="hd"><div class="in"><a class="home hide-m" href="#contacts">%s</a>' % e(t['addr_short']))
    w('<nav aria-label="%s"><a class="l" href="#menu">%s</a><a class="l hide-m" href="#about">%s</a><a class="l hide-m" href="#reviews">%s</a>' % (e(t['nav_menu']), e(t['nav_menu']), e(t['nav_about']), e(t['nav_rev'])))
    w('<button class="snd" type="button" aria-pressed="true" aria-label="%s" title="%s">%s</button>' % (e(t['snd']), e(t['snd']), SND_SVG))
    w('<details class="lang"><summary>%s</summary><ul>%s</ul></details>' % (LANG_LABEL[l], langs))
    w('<a class="order" href="%s" data-app>%s</a></nav></div></header>\n' % (app, e(t['order'])))

    # первый экран
    w('<section class="hero" data-hd="dark">\n<img class="poster" src="%smedia/v/site_grill.webp" alt="" fetchpriority="high">\n' % P)
    w('<video autoplay muted loop playsinline preload="auto" poster="%smedia/v/site_grill.webp" aria-hidden="true"><source src="%smedia/v/site_grill.mp4" type="video/mp4"></video>\n' % (P, P))
    w('<div class="center"><h1 class="sig"><span class="sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">%s</span><span aria-hidden="true">Degirmen</span></h1>' % e(t['title']))
    w('<p class="line">%s</p><a class="more" href="#menu">%s</a></div>\n' % (e(t['hero_line']), e(t['hero_more'])))
    w(wave_svg('pour') + '\n</section>\n')

    w('<main class="milk" data-hd="light">\n')
    # о нас
    facts = ''.join('<div><dt>%s</dt><dd>%s</dd></div>' % (e(a), e(b)) for a, b in t['facts'])
    w('<section class="sec about" id="about"><div class="wrap grid">')
    w('<div class="film"><video autoplay muted loop playsinline preload="none" poster="%smedia/v/site_pour.webp" aria-hidden="true"><source src="%smedia/v/site_pour.mp4" type="video/mp4"></video></div>' % (P, P))
    w('<div><h2>%s</h2><p class="lead">%s</p><dl class="facts">%s</dl></div></div></section>\n' % (e(t['about_h']), e(t['about_p']), facts))

    # меню
    w('<section class="sec menu" id="menu"><div class="wrap">')
    w('<div class="top"><div><h2>%s</h2><p>%s</p></div><a class="btn" href="%s" data-app>%s</a></div>' % (e(t['menu_h']), e(t['menu_sub']), app, e(t['menu_cta'])))
    w('<nav class="tabs" aria-label="%s"><div class="in">%s<span class="bar" aria-hidden="true"></span></div></nav>' % (e(t['menu_h']), ''.join('<a href="#c-%s">%s</a>' % (c, e(t['cats'][c])) for c in CATS)))
    for c in CATS:
        w('<div class="cat" id="c-%s"><h3>%s</h3><div class="items">' % (c, e(t['cats'][c])))
        for m in [m for m in MENU if m['c'] == c]:
            pr = (t['from'] if m['k'] > 1 else t['one']).format(p=money(m['p']))
            w('<a class="it" href="%s" data-app><span class="ph"><img src="%smedia/p/%s.s.webp" alt="%s" loading="lazy" decoding="async" width="76" height="76"></span>'
              '<span><span class="nm">%s</span><span class="ds">%s</span></span><span class="pr">%s</span></a>'
              % (app, P, m['i'], e(m['n'][l]), e(m['n'][l]), e(m['d'][l]), e(pr)))
        w('</div></div>')
    w('</div></section>\n')

    # Brewsell
    bwf = ''.join('<div><dt>%s</dt><dd>%s</dd></div>' % (e(a), e(b)) for a, b in t['bw_facts'])
    w('<section class="sec bw" id="brewsell"><div class="wrap grid"><div><h2>%s</h2><p class="lead">%s</p><dl class="facts">%s</dl>' % (e(t['bw_h']), e(t['bw_p']), bwf))
    w('<div class="acts"><a class="btn" href="/app/?buy=bw" data-app>%s</a><a class="btn ghost" href="/brewsell/">%s</a></div></div>' % (e(t['bw_buy']), e(t['bw_more'])))
    w('<div class="film"><video autoplay muted loop playsinline preload="none" poster="%smedia/v/site_bw.webp" aria-hidden="true"><source src="%smedia/v/site_bw.mp4" type="video/mp4"></video></div></div></section>\n' % (P, P))

    # отзывы
    cards = ''.join('<figure class="card"><blockquote><q>%s</q></blockquote><figcaption class="who">%s, %s</figcaption></figure>' % (e(q), e(n), e(dt)) for n, dt, q in REVIEWS)
    w('<section class="sec rev" id="reviews"><div class="wrap"><div class="head"><h2>%s</h2><div class="score"><b data-n="4.8">%s</b><span>%s<br>%s</span></div></div>' % (e(t['rev_h']), '4.8' if l in ('en', 'zh') else '4,8', e(t['rev_score']), e(t['rev_count'])))
    w('<div class="cards">%s</div><div class="foot"><span>%s</span><a href="%s/tab/reviews" target="_blank" rel="noopener">%s</a></div></div></section>\n' % (cards, e(t['rev_note']), GIS, e(t['rev_all'])))
    w('</main>\n')

    # волна вниз в тёмное
    w(wave_svg('dip') + '\n')
    w('<div class="night" data-hd="dark">\n')
    # вакансии
    roles = ''
    for r, ds in t['jobs']:
        link = 'https://wa.me/%s?text=%s' % (WA, urllib.parse.quote(t['jobs_msg'].format(r=r)))
        roles += '<div class="role"><div><b>%s</b><span>%s</span></div><a class="pill" href="%s" target="_blank" rel="noopener">%s%s</a></div>' % (e(r), e(ds), e(link), WA_SVG, e(t['jobs_btn']))
    w('<section class="sec jobs" id="jobs"><div class="wrap grid"><div><h2>%s</h2><p class="lead">%s</p></div><div class="roles">%s</div></div></section>\n' % (e(t['jobs_h']), e(t['jobs_p']), roles))
    # контакты
    w('<section class="sec contacts" id="contacts"><div class="wrap grid"><div><h2>%s</h2><dl>' % e(t['c_h']))
    w('<div><dt>%s</dt><dd>%s</dd></div>' % (e(t['c_addr']), e(t['addr_full'])))
    w('<div><dt>%s</dt><dd>%s</dd></div>' % (e(t['c_hours']), e(t['c_hours_v'])))
    w('<div><dt>%s</dt><dd><a href="%s" target="_blank" rel="noopener">+7 700 555 00 27</a></dd></div>' % (e(t['c_wa']), wa))
    w('<div><dt>%s</dt><dd><a href="%s" target="_blank" rel="noopener">@degirmen_navoi</a></dd></div>' % (e(t['c_ig']), IG))
    w('<div><dt>%s</dt><dd>%s</dd></div></dl>' % (e(t['c_exec']), e(t['c_exec_v'])))
    w('<div class="routes"><a class="pill" href="%s" target="_blank" rel="noopener">%s</a><a class="pill" href="%s" target="_blank" rel="noopener">%s</a><a class="pill" href="%s" target="_blank" rel="noopener">%s</a></div></div>'
      % (GIS, e(t['maps'][0]), GMAP, e(t['maps'][1]), YMAP, e(t['maps'][2])))
    w('<div class="map" data-src="%s" data-link="%s"><div class="ph"><span class="pin"></span><b>%s</b><button type="button" class="pill" data-title="%s">%s</button><small>%s</small></div></div></div></section>\n'
      % (e(WIDGET), GIS, e(t['addr_full']), e(t['c_h']), e(t['map_show']), e(t['map_note'])))
    w('</div>\n')

    # подвал
    flangs = ''.join('<a href="%s" hreflang="%s">%s</a>' % ((P + lang_path(x)) or './', HTML_LANG[x], LANG_LABEL[x]) for x in LANGS)
    w('<footer><div class="wrap"><div class="sig2" aria-hidden="true"><span>Degirmen</span></div><div class="row"><div><span>© 2026 %s</span><a href="/privacy.html">%s</a><a href="%s" data-app>%s</a></div><div>%s<a href="%s" target="_blank" rel="noopener">Instagram</a></div></div></div></footer>\n'
      % (e(t['f_rights']), e(t['f_privacy']), app, e(t['f_app']), flangs, IG))
    if not LIVE: w('<p class="draft">%s</p>\n' % e(t['draft']))
    w('<a class="fab" href="%s" target="_blank" rel="noopener" aria-label="%s">%s</a>\n' % (wa, e(t['wa_label']), WA_SVG))

    # переход в приложение
    letters = ''.join('<i style="--i:%d">%s</i>' % (i, ch) for i, ch in enumerate('DEGIRMEN'))
    w('<div id="go" aria-hidden="true"><div class="mk"><svg class="wave" viewBox="0 0 1200 70" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 C100 10 200 10 300 40 S500 70 600 40 S800 10 900 40 S1100 70 1200 40 V70 H0Z"/></svg>')
    w('<div class="body"><img class="shot" src="%smedia/v/splash.webp" alt=""><div class="fd"></div><div class="spb">%s<div class="spw">%s</div><div class="spt">NAVOI 310A</div></div></div></div>' % (P, MILL, letters))
    w('<div class="hand"><p>%s</p><button type="button" id="back">%s</button></div></div>\n' % (e(t['go_note']), e(t['go_back'])))
    w('<script>%s</script>\n</body>\n</html>\n' % (JS + SND_JS))
    return ''.join(out)

for l in LANGS:
    d = os.path.join(OUT, lang_path(l))
    os.makedirs(d, exist_ok=True)
    s = page(l)
    assert '—' not in s, 'long dash in ' + l
    open(os.path.join(d, 'index.html'), 'w', encoding='utf8').write(s)
    print(l, len(s))
