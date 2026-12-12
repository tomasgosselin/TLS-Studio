'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const vm=require('node:vm');
const test=require('node:test');
const {loadLanguages,issues}=require('../locales');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');

test('language files cover static labels, accessible names and dynamic UI messages',()=>{
  const packs=loadLanguages(undefined,true);
  assert.ok(packs.fr&&packs.en);
  const keys=new Set(Object.keys(packs.fr.messages));
  for(const [,key] of read('index.html').matchAll(/\{\{([\w.]+)\}\}/g))assert.ok(keys.has(key),key);
  for(const source of ['editor','learn','report','tutorial','ui','i18n']){
    const script=read(source+'.js');
    new vm.Script(script);
    for(const [,key] of script.matchAll(/(?:^|[^\w])(?:h|t|text)\('([\w.]+)'[,)]/g)){
      assert.ok(keys.has(key),source+' · '+key);
    }
  }
  for(const pack of Object.values(packs))assert.deepEqual(issues(packs.fr,pack),[]);
});

test('translation validation accepts reordered variables and catches malformed or unsafe messages',()=>{
  const base={name:'English',locale:'en',messages:{example:'{a} of {b}'}};
  const check=messages=>issues(base,{...base,messages});
  assert.deepEqual(check({example:'{b} / {a}'}),[]);
  assert.deepEqual(check({example:'{a}'}),['placeholders example']);
  assert.deepEqual(check({example:'{{a}} {b}'}),['placeholders example']);
  assert.deepEqual(check({example:'<b>{a}</b> {b}'}),['markup example']);
  assert.deepEqual(check({extra:'?'}),['missing example','extra extra']);
});

test('drop-in languages are discovered and incomplete messages fall back without changing data',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-languages-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(path.join(dir,'fr.json'),read('locales/fr.json'));
  fs.writeFileSync(path.join(dir,'es.json'),JSON.stringify({
    name:'Español',locale:'es-ES',messages:{'nav.lab':'Taller','report.clients':'Clientes'}
  }));
  assert.throws(()=>loadLanguages(dir,true),/es.json.*missing/);
  const languages=loadLanguages(dir);
  assert.equal(languages.es.messages['nav.lab'],'Taller');
  assert.equal(languages.es.messages['report.clients'],undefined);
  const {choose,translate,doc}=makePage(languages);
  choose('es');
  assert.equal(doc.documentElement.lang,'es');
  assert.equal(translate('nav.lab'),'Taller');
  assert.equal(translate('report.clients',{count:7}),'7 clients');
});

// Minimal DOM for the dictionary adapter. Browser tests exercise the real views.
function makePage(languages,storage=new Map()){
  const node={nodeValue:'{{nav.lab}}'},attr={value:'{{app.language}}'};
  const select={options:[],add(item){this.options.push(item);}};
  const doc={documentElement:{},getElementById:()=>select,
    querySelectorAll:()=>[{getAttributeNode:key=>key==='title'?attr:null}],
    createTreeWalker:()=>({nextNode(){if(this.currentNode)return false;this.currentNode=node;return true;}})};
  const context={document:doc,NodeFilter:{SHOW_TEXT:4},Option:class{constructor(label,id){this.label=label;this.value=id;}},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}};
  const adapter=vm.runInNewContext(read('i18n.js')+'\ni18n',context);
  let changes=0;
  adapter.init(languages,()=>changes++);
  return {doc,select,node,attr,translate:adapter.text,server:adapter.server,locale:()=>adapter.locale,changes:()=>changes,
    choose(id){select.value=id;select.onchange();}};
}

test('switching languages keeps the tour, local target and report in the chosen language',()=>{
  const packs=loadLanguages(undefined,true);
  const storage=new Map(),view=makePage(packs,storage);
  for(const [code,locale] of Object.entries({fr:'fr-BE',de:'de-DE',en:'en-US',nl:'nl-BE'})){
    const pack=packs[code];
    assert.ok(pack,code);
    assert.ok(view.select.options.some(o=>o.value===code&&o.label===pack.name));
    view.choose(code);
    assert.equal(view.doc.documentElement.lang,code);
    assert.equal(view.locale(),locale);
    assert.equal(view.attr.value,pack.messages['app.language']);
    for(const key of ['tour.identity.title','target.native','history.load','report.conclusions']){
      assert.equal(view.translate(key),pack.messages[key]);
    }
    assert.equal(view.server('A · Reconnexion'),'A · '+pack.messages['mode.storm']);
    assert.equal(makePage(packs,storage).select.value,code);
  }
});

test('live language changes update labels and logs, persist, and never translate external diagnostics',()=>{
  const storage=new Map(),packs=loadLanguages();
  const view=makePage(packs,storage);
  assert.equal(view.node.nodeValue,'Atelier');
  view.choose('en');
  assert.equal(view.node.nodeValue,'Lab');
  assert.equal(view.attr.value,'Language');
  assert.equal(view.doc.title,'TLS Studio · Network lab');
  assert.equal(view.changes(),1);
  assert.equal(view.server('A · Reconnexion'),'A · Reconnect');
  assert.equal(view.server('Démarrage de l’API et de SQLite'),'Starting API and SQLite');
  assert.equal(view.server('Vérification de Docker sur test'),'Checking Docker on test');
  assert.equal(view.server('clients doit être un entier de 1 à 100'),'clients must be a whole number between 1 and 100');
  assert.equal(view.server('ECONNREFUSED'),'ECONNREFUSED');
  assert.equal(makePage(packs,storage).select.value,'en');
  view.choose('fr');
  assert.equal(view.node.nodeValue,'Atelier');
  view.choose('unknown');
  assert.equal(view.doc.documentElement.lang,'fr');
});
