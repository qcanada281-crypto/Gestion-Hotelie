(()=>{'use strict';
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  const labels={
    fr:{brandSub:'Service Technique',loginStoryKicker:'MIA HOTELS · OPÉRATIONS',loginVisualTitle:'Votre maintenance hôtelière, <em>sous contrôle.</em>',loginVisualText:'Planifiez les interventions, coordonnez les équipes et suivez chaque équipement depuis un espace unique.',loginStatusReady:'Système opérationnel',loginStatusCopy:'Accès sécurisé à votre espace de travail',loginProof1:'Interventions',loginProof2:'Préventif',loginProof3:'Rapports',loginTitle:'Connexion',loginSubtitle:'Choisissez votre espace pour vous connecter.',spaceEmployeeTitle:'Espace Employé',spaceEmployeeDesc:'Équipe technique & terrain',spaceAdminTitle:'Espace Admin',spaceAdminDesc:'Direction & validation',emailLabel:'Adresse e-mail',passwordLabel:'Mot de passe',remember:'Se souvenir de moi',forgot:'Mot de passe oublié ?',submit:'Se connecter',backLanding:'← Retour à la plateforme',secureLabel:'Accès sécurisé',employeeDivider:'Nouveau chez MIA ?',employeeAccountTitle:'Créer un compte employé',employeeAccountText:'Envoyer une demande d’accès',accountChoiceLabel:'Choisir un compte administrateur',principal:'Admin principal',principalHelp:'Mot de passe requis',secondary:'Admin secondaire',secondaryHelp:'Mot de passe requis'},
    ar:{brandSub:'الخدمة التقنية',loginStoryKicker:'فنادق ميا · العمليات',loginVisualTitle:'صيانة فندقية <em>تحت السيطرة.</em>',loginVisualText:'خططوا التدخلات ونظموا الفرق وتابعوا كل معدة من مساحة موحدة.',loginStatusReady:'النظام جاهز',loginStatusCopy:'وصول آمن إلى مساحة العمل الخاصة بكم',loginProof1:'التدخلات',loginProof2:'الوقائي',loginProof3:'التقارير',loginTitle:'تسجيل الدخول',loginSubtitle:'اختاروا الفضاء المناسب لتسجيل الدخول.',spaceEmployeeTitle:'فضاء الموظف',spaceEmployeeDesc:'الفريق التقني والميدان',spaceAdminTitle:'فضاء الإدارة',spaceAdminDesc:'الإدارة والمصادقة',emailLabel:'البريد الإلكتروني',passwordLabel:'كلمة المرور',remember:'تذكرني',forgot:'نسيت كلمة المرور؟',submit:'تسجيل الدخول',backLanding:'العودة إلى المنصة →',secureLabel:'دخول آمن',employeeDivider:'جديد في MIA؟',employeeAccountTitle:'إنشاء حساب موظف',employeeAccountText:'أرسلوا طلب الولوج',accountChoiceLabel:'اختاروا حساب المدير',principal:'المدير الرئيسي',principalHelp:'كلمة المرور مطلوبة',secondary:'المدير الثانوي',secondaryHelp:'كلمة المرور مطلوبة'}
  };
  const copy={
    fr:{required:'Veuillez saisir votre e-mail et votre mot de passe.',invalid:'Identifiants invalides. Vérifiez vos informations.',network:'Impossible de contacter le serveur. Veuillez réessayer.',forgot:'Pour réinitialiser votre mot de passe, contactez l’administrateur MIA.'},
    ar:{required:'يرجى إدخال البريد الإلكتروني وكلمة المرور.',invalid:'بيانات الدخول غير صحيحة. تحققوا من المعلومات.',network:'تعذر الاتصال بالخادم. يرجى المحاولة مرة أخرى.',forgot:'لإعادة تعيين كلمة المرور، تواصلوا مع مسؤول MIA.'}
  };
  const form=document.querySelector('#loginForm');
  const error=document.querySelector('#loginError');
  const passwordField=document.querySelector('#loginPassword');
  const passwordToggle=document.querySelector('#passwordToggle');
  const language=()=>document.documentElement.lang==='ar'?'ar':'fr';
  const updatePasswordToggle=()=>{
    if(!passwordField||!passwordToggle)return;
    const visible=passwordField.type==='text';
    const label=language()==='ar'?(visible?'إخفاء كلمة المرور':'إظهار كلمة المرور'):(visible?'Masquer le mot de passe':'Afficher le mot de passe');
    passwordToggle.setAttribute('aria-label',label);
    passwordToggle.setAttribute('title',label);
    passwordToggle.setAttribute('aria-pressed',String(visible));
  };
  const applyLanguage=lang=>{
    document.documentElement.lang=lang;
    document.documentElement.dir=lang==='ar'?'rtl':'ltr';
    document.querySelectorAll('[data-lang]').forEach(button=>{const active=button.dataset.lang===lang;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
    document.querySelectorAll('[data-i18n]').forEach(item=>{const value=labels[lang][item.dataset.i18n];if(value)item.innerHTML=value;});
    updatePasswordToggle();
    localStorage.setItem('mia-public-lang',lang);
  };
  applyLanguage(localStorage.getItem('mia-public-lang')==='ar'?'ar':'fr');
  document.querySelectorAll('[data-lang]').forEach(button=>button.addEventListener('click',()=>applyLanguage(button.dataset.lang)));
  const spaceButtons=[...document.querySelectorAll('[data-space]')];
  const adminPanel=document.querySelector('#adminAccountPanel');
  const employeePanel=document.querySelector('#employeeRegisterPanel');
  const applySpace=space=>{
    const isAdmin=space==='admin';
    document.body.dataset.loginSpace=isAdmin?'admin':'employee';
    spaceButtons.forEach(btn=>{
      const active=btn.dataset.space===(isAdmin?'admin':'employee');
      btn.classList.toggle('active',active);
      btn.setAttribute('aria-selected',String(active));
    });
    if(adminPanel)adminPanel.hidden=!isAdmin;
    if(employeePanel)employeePanel.hidden=isAdmin;
    if(error)error.classList.remove('show');
  };
  if(spaceButtons.length){
    const initial=new URLSearchParams(location.search).get('space')==='admin'?'admin':'employee';
    applySpace(initial);
    spaceButtons.forEach(btn=>btn.addEventListener('click',()=>applySpace(btn.dataset.space)));
  }
  if(!form||!error)return;
  passwordToggle?.addEventListener('click',()=>{passwordField.type=passwordField.type==='password'?'text':'password';updatePasswordToggle();});
  form.addEventListener('input',()=>error.classList.remove('show'));
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    error.classList.remove('show');
    const submit=form.querySelector('[type="submit"]');
    const data=new FormData(form);
    const email=String(data.get('email')||'').trim();
    const password=String(data.get('password')||'');
    if(!email||!password){error.textContent=copy[language()].required;error.classList.add('show');return;}
    submit.disabled=true;
    try{
      const response=await fetch('../api/mia_auth.php?action=login',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify({email,password})});
      const result=await response.json();
      if(response.status>=500)throw new Error('Authentication service unavailable');
      if(response.ok&&result.success){
        try{localStorage.setItem('mia-session-revision',`${Date.now()}-${Math.random()}`);}catch(_){}
        location.assign(result.user?.role==='super_admin'?'home.html':'employee-profile.html');return;
      }
      error.textContent=result.message||copy[language()].invalid;
      error.classList.add('show');
    }catch(_){error.textContent=copy[language()].network;error.classList.add('show');}
    finally{submit.disabled=false;}
  });
  document.querySelector('#forgotPassword')?.addEventListener('click',()=>{error.textContent=copy[language()].forgot;error.classList.add('show');});
})();
