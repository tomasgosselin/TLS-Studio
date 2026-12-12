'use strict';
// Run before styles are loaded so the saved palette is used on the first paint.
(()=>{
  const root=document.documentElement,key='tls-studio-theme';
  root.dataset.theme='dark';
  try {if(localStorage.getItem(key)==='light')root.dataset.theme='light';}catch{}
  document.addEventListener('DOMContentLoaded',()=>{
    const buttons=document.querySelectorAll('[data-theme-choice]');
    function apply(value){
      root.dataset.theme=value;
      for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.themeChoice===value));
    }
    for(const button of buttons)button.onclick=()=>{
      apply(button.dataset.themeChoice);
      try {localStorage.setItem(key,root.dataset.theme);}catch{}
    };
    apply(root.dataset.theme);
  });
})();
