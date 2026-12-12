'use strict';
const fs=require('node:fs');
const path=require('node:path');
const directory=path.join(__dirname,'locales');
const placeholders=s=>[...new Set(Array.from(s.matchAll(/\{(\w+)\}/g),m=>m[1]))].sort().join(',');

function issues(base,translation){
  const messages=translation.messages??{},errors=[];
  if(typeof messages!=='object'||Array.isArray(messages))return ['messages'];
  if(typeof translation.name!=='string'||!translation.name.trim())errors.push('name');
  try{if(!translation.locale||!Intl.NumberFormat.supportedLocalesOf([translation.locale]).length)errors.push('locale');}
  catch{errors.push('locale');}
  for(const [key,value] of Object.entries(base.messages)){
    if(typeof messages[key]!=='string'||!messages[key].trim())errors.push('missing '+key);
    else if(/</.test(messages[key]))errors.push('markup '+key);
    else if(/[{}]/.test(messages[key].replace(/\{\w+\}/g,''))||placeholders(messages[key])!==placeholders(value))errors.push('placeholders '+key);
  }
  for(const key of Object.keys(messages))if(!Object.hasOwn(base.messages,key))errors.push('extra '+key);
  return errors;
}

function loadLanguages(dir=directory,strict=false){
  const read=file=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
  const fr=read('fr.json'),catalogs={fr};
  if(!fr.messages||!Object.keys(fr.messages).length)throw Error('Missing French reference messages');
  for(const file of fs.readdirSync(dir).sort()){
    if(!file.endsWith('.json'))continue;
    const code=file.slice(0,-5);
    try{
      if(!/^[a-z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(code)||!Intl.getCanonicalLocales(code).length)throw Error('invalid language code');
      const pack=read(file),problems=issues(fr,pack);
      if(problems.length&&(strict||code==='fr'))throw Error(problems.join('\n'));
      if(problems.some(problem=>!problem.includes(' ')))throw Error('invalid language metadata');
      // Allow partial translations while a contributor works on a new pack.
      const {name,locale,messages={}}=pack;
      for(const problem of problems)delete messages[problem.split(' ')[1]];
      catalogs[code]={name,locale,messages};
    }catch(error){
      if(strict||code==='fr')throw Error(file+' · '+error.message);
      console.warn('Skipping language file '+file+' · '+error.message);
    }
  }
  return catalogs;
}

if(require.main===module){
  const packs=loadLanguages(directory,true);
  for(const [code,pack] of Object.entries(packs))console.log(code+' · '+Object.keys(pack.messages).length+' messages');
}
module.exports={loadLanguages,issues};
