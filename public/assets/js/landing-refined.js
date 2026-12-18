(()=>{'use strict';
  const labels={
    fr:{ctaSecureAccess:'Connexion sécurisée',ctaExploreSafe:'Découvrir les modules',ctaStart2:'Accéder à la plateforme'},
    ar:{ctaSecureAccess:'دخول آمن',ctaExploreSafe:'اكتشفوا الوحدات',ctaStart2:'الدخول إلى المنصة'}
  };
  const apply=()=>{
    const lang=document.documentElement.lang==='ar'?'ar':'fr';
    document.querySelectorAll('[data-i18n="ctaSecureAccess"],[data-i18n="ctaExploreSafe"],[data-i18n="ctaStart2"]').forEach(item=>{item.textContent=labels[lang][item.dataset.i18n];});
  };
  apply();
  document.querySelectorAll('[data-lang]').forEach(button=>button.addEventListener('click',()=>setTimeout(apply,0)));
})();
