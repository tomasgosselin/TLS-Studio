'use strict';

// Only bind static template nodes once. Switching languages leaves controls, listeners
// and in-progress runs intact. Dynamic views use the same dictionaries when drawn.
const i18n=(()=>{
  let catalogs,code;
  const bindings=[];
  const storageKey='tls-studio-language';
  function text(key,values={}){
    if(!catalogs)return key;
    const message=catalogs[code].messages[key] || catalogs.fr.messages[key] || key;
    return message.replace(/\{(\w+)\}/g,(_,name)=>values[name]??'{'+name+'}');
  }
  function bind(node,property){
    const template=node[property];
    if(template.includes('{{'))bindings.push(()=>{
      node[property]=template.replace(/\{\{([\w.]+)\}\}/g,(_,key)=>text(key));
    });
  }
  function apply(next){
    code=Object.hasOwn(catalogs,next)?next:'fr';
    document.documentElement.lang=code;
    document.title=text('app.title');
    document.getElementById('language').value=code;
    bindings.forEach(render=>render());
  }
  // The controller and existing histories use the original French status strings.
  // Localize their display only, leaving protocol fields and external diagnostics intact.
  const fixed=new Map(),templates=[];
  function prepareStatus(){
    for(const [key,value] of Object.entries(catalogs.fr.messages)){
      if(!/^(log|error|mode)\./.test(key))continue;
      if(!value.includes('{')){fixed.set(value,key);continue;}
      const fields=[];
      const pattern=value.split(/\{(\w+)\}/).map((part,i)=>{
        if(i%2){fields.push(part);return '(.*?)';}
        return part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      }).join('');
      templates.push({key,fields,pattern:new RegExp('^'+pattern+'$','s')});
    }
  }
  function server(message){
    if(!catalogs||!message)return message;
    if(fixed.has(message))return text(fixed.get(message));
    if(/^[AB] · /.test(message)&&fixed.has(message.slice(4)))return message.slice(0,4)+text(fixed.get(message.slice(4)));
    for(const {key,fields,pattern} of templates){
      const match=pattern.exec(message);
      if(match)return text(key,Object.fromEntries(fields.map((field,i)=>[field,match[i+1]])));
    }
    return message;
  }
  function init(messages,redraw){
    catalogs=messages;
    prepareStatus();
    const select=document.getElementById('language');
    const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    while(walker.nextNode())bind(walker.currentNode,'nodeValue');
    for(const element of document.querySelectorAll('[title],[aria-label]')){
      for(const attr of ['title','aria-label']){
        const node=element.getAttributeNode(attr);
        if(node)bind(node,'value');
      }
    }
    for(const [id,language] of Object.entries(catalogs)){
      const opt=new Option(language.name,id);
      opt.lang=id;
      select.add(opt);
    }
    let stored;
    try{stored=localStorage.getItem(storageKey);}catch{}
    apply(stored);
    select.onchange=()=>{
      apply(select.value);
      try{localStorage.setItem(storageKey,code);}catch{}
      redraw();
    };
  }
  return {init,text,server,get locale(){return catalogs[code].locale;}};
})();
const t=i18n.text;
const h=(key,values)=>escapeHTML(t(key,values));
