/* Beatronome v0.17.11 (from v0.17.10) — More navigation + settings layout regression.
 * In-browser DOM layout is tested separately by QA_V01711_BROWSER.py. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=__dirname,read=f=>fs.readFileSync(path.join(root,f),'utf8');
const html=read('index.html'),app=read('app.js'),css=read('beatronome.bundle.css'),fix=read('fix-v01710.css');
let pass=0;
function ok(expr,name){assert.ok(expr,name);pass++;console.log('PASS',name)}
ok(html.includes('이한범 <span class="community-name-en">hanjazzbass</span>'),'Featured Artist handle displayed');
ok(html.includes('네프베이스 <span class="community-name-en">Neuf Bass</span>'),'Bass Workshop Korean before English');
ok((html.match(/data-return-more/g)||[]).length===5,'Five subview close buttons');
ok((html.match(/data-return-metronome/g)||[]).length===1,'More itself has close button');
ok(html.includes('id="closeSettings" aria-label="앱 설정 닫기"'),'Settings close has accessible label');
ok(app.includes("$$('[data-return-more]').forEach(b=>b.onclick=()=>switchTab('more'))"),'All submenu closers route back to More');
ok(app.includes("$$('[data-return-metronome]').forEach(b=>b.onclick=()=>switchTab('metronome'))"),'Main More closer routes to Metronome');
ok(app.includes("back.dataset.returnTo='more'")&&app.includes("back.dataset.returnTo='practice'"),'Practice Tools back route respects origin');
ok(app.includes("practiceToolsClose.onclick=()=>switchTab($('backPracticePlayer')?.dataset.returnTo||'practice')"),'Practice Tools top close respects origin');
ok(fix.includes('grid-column:2!important;grid-row:1!important')&&fix.includes('grid-column:2 / 4!important;grid-row:2!important'),
 'Settings grid explicitly positions content and selects');
ok(css.includes(fix.trim()),'Settings CSS fix bundled in runtime stylesheet');
ok(html.includes('v0.17.11')&&app.includes("const APP_VERSION='0.17.11'"),'App version updated');
ok(!/AI STEM MIXER/.test(html),'Removed AI mixer not reintroduced');
console.log('QA_V01711_MENU_TESTS:',pass+'/'+pass,'PASS');
