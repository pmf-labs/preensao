/* =====================================================================
   PREENSÃO — press-and-hold navigation for grip strength
   Static HTML/CSS/JS. No build, no framework. Canvas 2D + WebAudio.
   Dados ilustrativos / fictícios — sem valor clínico.
   ===================================================================== */
(() => {
  "use strict";

  // ---------- config ----------
  const RISE = 1.15;          // s to reach full force while gripping
  const FALL = 0.55;          // s to drain when released
  const LATCH = 0.80;         // force needed to be "in the zone"
  const HOLD_IN_ZONE = 0.62;  // s held continuously in zone to complete a rep
  const REARM = 0.22;         // force must fall below this to arm next rep
  const MEANINGFUL = 0.14;    // start of a counted rep attempt
  const PEAK_KGF = 52;        // your full grip maps to this many kgf (illustrative)
  const MAXK = 60;            // trace vertical scale
  const WIN = 11;             // trace time window (s)

  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const params = new URLSearchParams(location.search);
  const NOSYNC = params.has("nosync");

  // ---------- content ----------
  const CH = [
    { k:"calibração", t:"Sua pegada é a interface",
      html:`<p>Aqui você não clica: você <strong>aperta</strong>. Pressione e <span class="hl">segure</span> — no toque, ou com <strong>Espaço/Enter</strong> — para agarrar cada bloco. A barra de força enche enquanto você segura.</p>
      <p><strong>Solte cedo demais e o bloco escapa.</strong> A duração e a constância do seu aperto são a própria medida — a mesma que um médico lê num dinamômetro.</p>`,
      intro:true },

    { k:"biomarcador", t:"Um sinal vital que cabe na mão",
      html:`<p>A <span class="hl">força de preensão</span> — o quanto sua mão consegue apertar — é um dos marcadores mais baratos e mais potentes de vitalidade. Um único aperto, medido em segundos, resume anos de músculo, nervo e vontade.</p>
      <p>Não é sobre a mão. A pegada é uma <strong>janela para a força do corpo inteiro</strong> e para a reserva que carrega você pela vida.</p>`,
      stat:[["segundos","para medir"],["1 aperto","resume o corpo"],["kgf","a unidade"]] },

    { k:"o que prediz", t:"A mão que conta o futuro",
      html:`<p>Coortes populacionais associam a força de preensão a desfechos que vão muito além do braço: <strong>mortalidade por todas as causas</strong>, eventos cardiovasculares, tempo de recuperação após cirurgia, quedas e <span class="hl">fragilidade</span>.</p>
      <p>Cada quilo a mais de aperto costuma andar junto de mais reserva funcional. Uma pegada fraca é um pedido de atenção — não um diagnóstico.</p>`,
      stat:[["↓ mortalidade","associação em coortes"],["↑ recuperação","pós-cirúrgica"],["sinal precoce","de fragilidade"]] },

    { k:"dinamometria", t:"O número, e como ele nasce",
      html:`<p>Mede-se com um <strong>dinamômetro de mão</strong>, em <span class="hl">kgf</span> (quilograma-força). O paciente aperta com toda a força por alguns segundos; registra-se o <strong>melhor de três</strong> em cada mão.</p>
      <p>O traçado que nasce é uma rampa — sobe rápido, sustenta, cai. É exatamente a curva que você desenha ali embaixo, cada vez que segura.</p>` },

    { k:"referência", t:"Sua faixa por idade e sexo",
      html:`<p>O mesmo número lê-se diferente conforme <strong>idade e sexo</strong>. Ajuste o paciente no painel e a <span class="hl">faixa típica</span> se move no traçado, ao vivo.</p>
      <div class="norm">
        <div class="nline">Faixa ilustrativa: <b id="normRange">—</b> · típico <b id="normTyp">—</b>.</div>
        <div class="nsmall">Abaixo de <b id="normThr">—</b> sugere investigar sarcopenia. Números fictícios, sem uso clínico.</div>
      </div>` },

    { k:"trajetória", t:"A curva da força ao longo da vida",
      html:`<p>A preensão costuma <strong>atingir o pico entre os 30 e os 40 anos</strong> e declinar depois — devagar, e mais rápido a partir dos 60. A curva abaixo é ilustrativa; a bolinha marca o paciente selecionado.</p>
      <figure class="traj"><canvas id="traj" aria-label="Curva ilustrativa de força de preensão típica por idade, para o sexo selecionado, com a idade do paciente marcada e o limiar de sarcopenia."></canvas><figcaption>curva ilustrativa · <b id="trajLbl">—</b></figcaption></figure>
      <p>A boa notícia: essa curva <span class="hl">responde ao treino</span>. Força não é destino — é hábito acumulado.</p>` },

    { k:"o que faz subir", t:"Como reescrever a curva",
      html:`<p><strong>Treino de força</strong> com sobrecarga progressiva, <strong>proteína</strong> suficiente e — a lição deste site — <span class="hl">constância</span>: repetição limpa, sem soltar cedo.</p>
      <p>Sua pegada conta uma história. A partir de hoje, você ajuda a escrevê-la.</p>` },
  ];
  const LAST = CH.length - 1;

  // ---------- state ----------
  const S = {
    force: 0, gripping: false, armed: true, zoneTime: 0,
    revealed: 0,            // highest revealed chapter index (0 = intro)
    holdDur: 0,
    reps: 0, tension: 0, longest: 0, cons: 100,
    attempts: 0, clean: 0, attemptOpen: false,
    age: 45, sex: "M",
    frozen: false,
    fatigue: 0,          // 0..1 muscular fatigue (grows under tension, recovers at rest)
    peakGrip: 0,         // highest force reached in the current grip
  };

  const ripples = [];
  const hist = [];

  // ---------- dom ----------
  const $ = (id) => document.getElementById(id);
  const gripBtn = $("grip"), chaptersEl = $("chapters"),
        kgfNum = $("kgfNum"), promptEl = $("prompt"), dotsEl = $("dots"),
        zoneFlag = $("zoneFlag"),
        lgReps = $("lgReps"), lgTension = $("lgTension"), lgHold = $("lgHold"), lgCons = $("lgCons"),
        ageInput = $("ageInput"), ageVal = $("ageVal"), refRead = $("refRead"),
        sexM = $("sexM"), sexF = $("sexF"),
        soundBtn = $("soundBtn"), readBtn = $("readBtn");

  const coreC = $("core"), coreX = coreC.getContext("2d");
  const traceC = $("trace"), traceX = traceC.getContext("2d");
  const markC = $("mark"), markX = markC.getContext("2d");

  let activePlate = null;   // currently-locked plate element
  let closingDone = false;

  // ---------- helpers ----------
  const clamp = (v,a,b)=>Math.max(a,Math.min(b,v));
  const lerp = (a,b,t)=>a+(b-a)*t;
  const fmt1 = (v)=>v.toFixed(1).replace(".",",");

  function forceColor(f, a=1){
    const c0=[91,122,153], c1=[230,180,90], c2=[255,241,207];
    let r,g,b;
    if(f<0.55){const t=f/0.55; r=lerp(c0[0],c1[0],t); g=lerp(c0[1],c1[1],t); b=lerp(c0[2],c1[2],t);}
    else{const t=(f-0.55)/0.45; r=lerp(c1[0],c2[0],t); g=lerp(c1[1],c2[1],t); b=lerp(c1[2],c2[2],t);}
    return `rgba(${r|0},${g|0},${b|0},${a})`;
  }

  // illustrative normative grip band by age & sex (fictional model)
  function refGrip(age, sex){
    const peak = sex==="M" ? 50 : 31, peakAge = 32;
    let typ;
    if(age<=peakAge) typ = peak*(0.80 + 0.20*(age-20)/(peakAge-20));
    else typ = peak - (age-peakAge)*(sex==="M"?0.42:0.28);
    typ = Math.max(typ, sex==="M"?20:13);
    const band = typ*0.14;
    return { low: typ-band, typ, high: typ+band, thr: sex==="M"?27:16 };
  }

  // ---------- audio ----------
  const A = { ctx:null, osc:null, gain:null, on:false };
  function audioInit(){
    if(A.ctx || !A.on) return;
    try{
      const Ctx = window.AudioContext || window.webkitAudioContext;
      A.ctx = new Ctx();
      A.gain = A.ctx.createGain(); A.gain.gain.value = 0; A.gain.connect(A.ctx.destination);
      A.osc = A.ctx.createOscillator(); A.osc.type="triangle"; A.osc.frequency.value=90;
      A.osc.connect(A.gain); A.osc.start();
    }catch(e){ A.on=false; }
  }
  function audioForce(f, gripping){
    if(!A.ctx) return;
    const now=A.ctx.currentTime;
    const g = gripping ? clamp(0.008 + f*0.05, 0, 0.06) : 0;
    A.gain.gain.setTargetAtTime(g, now, 0.05);
    A.osc.frequency.setTargetAtTime(90 + f*260, now, 0.06);
  }
  function blip(freqs, dur=0.12){
    if(!A.ctx || !A.on) return;
    const now=A.ctx.currentTime;
    freqs.forEach((fr,i)=>{
      const o=A.ctx.createOscillator(), g=A.ctx.createGain();
      o.type="sine"; o.frequency.value=fr;
      g.gain.value=0; g.connect(A.ctx.destination); o.connect(g);
      const t=now+i*0.06;
      g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(0.09,t+0.01);
      g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
      o.start(t); o.stop(t+dur+0.02);
    });
  }

  // ---------- build chapters ----------
  function plateHTML(c){
    let inner = `<p class="kicker">${c.k}</p><h3>${c.t}</h3><div class="body">${c.html}`;
    if(c.stat){
      inner += `<div class="stat">` + c.stat.map(s=>`<div class="st"><b>${s[0]}</b><span>${s[1]}</span></div>`).join("") + `</div>`;
    }
    inner += `</div>`;
    return inner;
  }
  function makeOpen(i, animate){
    const el=document.createElement("article");
    el.className="plate"+(CH[i].intro?" intro":"")+(animate?" reveal-in":"");
    el.innerHTML=plateHTML(CH[i]);
    return el;
  }
  function makeLocked(i){
    const el=document.createElement("article");
    el.className="plate locked";
    el.style.setProperty("--f","0");
    el.innerHTML =
      `<div class="lockrow"><span>bloco ${i}/${LAST}</span><span>· segure para agarrar</span><span class="pad">◗ trancado</span></div>`
      + plateHTML(CH[i]);
    return el;
  }

  function buildInitial(){
    chaptersEl.innerHTML="";
    chaptersEl.appendChild(makeOpen(0,false));   // intro always open
    if(LAST>=1){ activePlate = makeLocked(1); chaptersEl.appendChild(activePlate); }
    S.revealed = 0;
    renderDots();
  }

  function renderDots(){
    dotsEl.innerHTML="";
    for(let i=0;i<=LAST;i++){
      const d=document.createElement("span");
      d.className="dot"+(i<=S.revealed?" on":"")+(i===S.revealed?" cur":"");
      dotsEl.appendChild(d);
    }
  }

  // reveal the current active locked plate (a completed rep)
  function completeRep(){
    const idx=S.revealed+1;
    if(idx>LAST) return;
    // convert locked -> open
    if(activePlate){
      activePlate.classList.remove("locked");
      activePlate.classList.add("reveal-in");
      activePlate.style.removeProperty("--f");
      // strip the lockrow
      const lr=activePlate.querySelector(".lockrow"); if(lr) lr.remove();
      const body=activePlate.querySelector(".body"); if(body){ body.style.filter=""; body.style.clipPath=""; body.style.opacity=""; }
    }
    S.revealed = idx;
    S.reps++; S.clean++;
    if(S.attemptOpen){ S.attemptOpen=false; }
    ripples.push({r:0.35, a:1});
    blip([523,784]);
    if(navigator.vibrate && !reduced) navigator.vibrate(28);
    renderDots();

    // next
    if(S.revealed<LAST){
      activePlate = makeLocked(S.revealed+1);
      chaptersEl.appendChild(activePlate);
      setPrompt(`Agarrado. Segure o próximo bloco.`, "done", 1600);
    }else{
      activePlate = null;
      appendClosing();
      setPrompt(`Todos os blocos abertos — continue apertando para medir sua constância.`, "done", 4000);
    }
    if(!NOSYNC) scrollToActive();
    updateRef();
  }

  function appendClosing(){
    if(closingDone) return; closingDone=true;
    const el=document.createElement("article");
    el.className="plate intro reveal-in";
    el.innerHTML =
      `<p class="kicker">registro de preensão</p>
       <h3>Sua pegada contou uma história</h3>
       <div class="body">
         <p>Você abriu cada bloco com força — não com um clique. É essa a proposta: o gesto de usar <strong>é</strong> a demonstração do biomarcador.</p>
         <div class="stat">
           <div class="st"><b id="cReps">0</b><span>repetições limpas</span></div>
           <div class="st"><b id="cHold">0,0s</b><span>maior aperto</span></div>
           <div class="st"><b id="cCons">100%</b><span>constância</span></div>
         </div>
         <p style="margin-top:12px">Leve a mesma pergunta ao consultório: <span class="hl">o que a sua pegada anda dizendo?</span></p>
       </div>`;
    chaptersEl.appendChild(el);
  }

  function scrollToActive(){
    const col=document.getElementById("conteudo");
    if(!col) return;
    const target = activePlate || chaptersEl.lastElementChild;
    if(target && col.scrollHeight>col.clientHeight){
      col.scrollTo({top: target.offsetTop - 12, behavior: reduced?"auto":"smooth"});
    }
  }

  function slip(){
    if(!S.attemptOpen) return;
    S.attemptOpen=false; S.cons_dirty=true;
    if(activePlate){
      activePlate.classList.add("slip");
      setTimeout(()=>activePlate&&activePlate.classList.remove("slip"),520);
    }
    blip([196,147], 0.16);
    if(navigator.vibrate && !reduced) navigator.vibrate([18,40,18]);
    setPrompt("Escapou. A barra caiu — segure firme até o topo.", "slip", 1800);
  }

  // ---------- prompt ----------
  let promptTimer=null;
  function setPrompt(txt, cls, ms){
    promptEl.innerHTML = txt;
    promptEl.className = "prompt" + (cls?(" "+cls):"");
    if(promptTimer) clearTimeout(promptTimer);
    if(ms){ promptTimer=setTimeout(()=>{ promptEl.innerHTML="Pressione e <b>segure</b> para agarrar"; promptEl.className="prompt"; }, ms); }
  }

  // ---------- grip input ----------
  function startGrip(){
    if(S.gripping || S.readMode) return;
    S.gripping=true; S.holdDur=0; S.peakGrip=0;
    if(A.on){ audioInit(); if(A.ctx && A.ctx.state==="suspended") A.ctx.resume(); }
  }
  function endGrip(){
    if(!S.gripping) return;
    S.gripping=false;
    S.longest=Math.max(S.longest, S.holdDur);
    // slip if a rep attempt was open and not completed
    if(S.attemptOpen) slip();
  }

  gripBtn.addEventListener("pointerdown",(e)=>{ e.preventDefault(); try{gripBtn.setPointerCapture(e.pointerId);}catch(_){} startGrip(); });
  gripBtn.addEventListener("pointerup",(e)=>{ e.preventDefault(); endGrip(); });
  gripBtn.addEventListener("pointercancel",endGrip);
  gripBtn.addEventListener("lostpointercapture",endGrip);
  gripBtn.addEventListener("keydown",(e)=>{ if(e.key===" "||e.key==="Enter"){ e.preventDefault(); if(!e.repeat) startGrip(); } });
  gripBtn.addEventListener("keyup",(e)=>{ if(e.key===" "||e.key==="Enter"){ e.preventDefault(); endGrip(); } });
  gripBtn.addEventListener("blur",endGrip);
  window.addEventListener("blur",endGrip);
  // guard: context menu on long-press (mobile)
  gripBtn.addEventListener("contextmenu",(e)=>e.preventDefault());

  // ---------- consulta control ----------
  function updateRef(){
    const r = refGrip(S.age, S.sex);
    const rd = (n)=>Math.round(n);
    if(refRead) refRead.innerHTML =
      `${S.sex==="M"?"Homem":"Mulher"}, ${S.age} anos — faixa típica <b>${rd(r.low)}–${rd(r.high)} kgf</b>. Limiar <b>${r.thr} kgf</b>.`;
    const nr=$("normRange"), nt=$("normTyp"), nth=$("normThr");
    if(nr) nr.textContent=`${rd(r.low)}–${rd(r.high)} kgf`;
    if(nt) nt.textContent=`${rd(r.typ)} kgf`;
    if(nth) nth.textContent=`${r.thr} kgf`;
    // range fill
    const pct=((S.age-20)/(90-20))*100;
    ageInput.style.setProperty("--p", pct.toFixed(1)+"%");
    drawTraj();
  }

  // grip-vs-age trajectory sparkline (chapter 5) — a bedside clinical view
  function drawTraj(){
    const c=$("traj"); if(!c) return;
    const ctx=c.getContext("2d");
    const cssW=c.clientWidth||320, cssH=124;
    const d=Math.min(window.devicePixelRatio||1,2);
    c.width=cssW*d; c.height=cssH*d; ctx.setTransform(d,0,0,d,0,0);
    const w=cssW,h=cssH,L=30,Rp=10,T=10,B=18, A0=20,A1=90,MK=60;
    const x=a=>L+(a-A0)/(A1-A0)*(w-L-Rp);
    const y=k=>T+(1-k/MK)*(h-T-B);
    ctx.clearRect(0,0,w,h);
    // grid + y labels
    ctx.font="9px 'Space Mono',monospace"; ctx.textBaseline="middle";
    for(const k of [0,30,60]){ const yy=y(k);
      ctx.strokeStyle="rgba(255,255,255,.05)"; ctx.beginPath(); ctx.moveTo(L,yy); ctx.lineTo(w-Rp,yy); ctx.stroke();
      ctx.fillStyle="rgba(150,168,182,.55)"; ctx.textAlign="right"; ctx.fillText(k,L-5,yy);
    }
    // sarcopenia threshold
    const thr=S.sex==="M"?27:16;
    ctx.strokeStyle="rgba(232,120,110,.8)"; ctx.setLineDash([4,4]); ctx.lineWidth=1.2;
    ctx.beginPath(); ctx.moveTo(L,y(thr)); ctx.lineTo(w-Rp,y(thr)); ctx.stroke(); ctx.setLineDash([]);
    // typical curve (with band fill)
    ctx.beginPath();
    for(let a=A0;a<=A1;a++){ const k=refGrip(a,S.sex).typ; a===A0?ctx.moveTo(x(a),y(k)):ctx.lineTo(x(a),y(k)); }
    ctx.lineWidth=2; ctx.strokeStyle="#e6b45a"; ctx.lineJoin="round"; ctx.stroke();
    // current age marker
    const ax=x(S.age), ak=refGrip(S.age,S.sex).typ, ay=y(ak);
    ctx.strokeStyle="rgba(255,215,122,.4)"; ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(ax,T); ctx.lineTo(ax,h-B); ctx.stroke();
    ctx.fillStyle="#fff1cf"; ctx.beginPath(); ctx.arc(ax,ay,4,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle="#e6b45a"; ctx.lineWidth=2; ctx.beginPath(); ctx.arc(ax,ay,4,0,Math.PI*2); ctx.stroke();
    // x labels
    ctx.fillStyle="rgba(150,168,182,.55)"; ctx.textAlign="center";
    ctx.fillText("20",L,h-8); ctx.fillText("55",(L+w-Rp)/2,h-8); ctx.fillText("90 anos",w-Rp-6,h-8);
    const lbl=$("trajLbl");
    if(lbl) lbl.textContent=`${S.sex==="M"?"homem":"mulher"} · aos ${S.age}: ~${Math.round(ak)} kgf · limiar ${thr}`;
  }
  ageInput.addEventListener("input",()=>{ S.age=+ageInput.value; ageVal.textContent=S.age; updateRef(); });
  function setSex(sx){
    S.sex=sx;
    sexM.classList.toggle("is-on",sx==="M"); sexM.setAttribute("aria-pressed",sx==="M");
    sexF.classList.toggle("is-on",sx==="F"); sexF.setAttribute("aria-pressed",sx==="F");
    updateRef();
  }
  sexM.addEventListener("click",()=>setSex("M"));
  sexF.addEventListener("click",()=>setSex("F"));

  // ---------- toggles ----------
  soundBtn.addEventListener("click",()=>{
    A.on=!A.on; soundBtn.setAttribute("aria-pressed",A.on);
    soundBtn.innerHTML = "Som: <b>"+(A.on?"ligado":"desligado")+"</b>";
    if(A.on){ audioInit(); if(A.ctx&&A.ctx.state==="suspended") A.ctx.resume(); }
    else if(A.ctx){ A.gain.gain.value=0; }
  });
  readBtn.addEventListener("click",()=>{
    S.readMode=!S.readMode; readBtn.setAttribute("aria-pressed",S.readMode);
    if(S.readMode){ revealAll(); setPrompt("Modo leitura — todos os blocos abertos.", "done", 2600); }
  });
  function revealAll(){
    while(S.revealed<LAST) completeRep();
  }

  // ---------- canvas sizing ----------
  let coreW=0, coreH=0, traceW=0, traceH=0, dpr=1;
  function fit(){
    dpr = Math.min(window.devicePixelRatio||1, 2);
    const cw=coreC.clientWidth, ch=coreC.clientHeight;
    coreW=cw; coreH=ch; coreC.width=cw*dpr; coreC.height=ch*dpr; coreX.setTransform(dpr,0,0,dpr,0,0);
    const tw=traceC.clientWidth, th=traceC.clientHeight;
    traceW=tw; traceH=th; traceC.width=tw*dpr; traceC.height=th*dpr; traceX.setTransform(dpr,0,0,dpr,0,0);
    markC.width=46*dpr; markC.height=46*dpr; markX.setTransform(dpr,0,0,dpr,0,0);
    drawTraj();
  }
  window.addEventListener("resize",fit);

  // ---------- rendering: core ----------
  function drawCore(time){
    const w=coreW,h=coreH; if(!w) return;
    const cx=w/2, cy=h/2, R=Math.min(w,h)*0.46, f=S.force;
    coreX.clearRect(0,0,w,h);
    const breath = reduced?0:(Math.sin(time*1.7)*0.5+0.5);
    // physiological tremor amplitude (grows with fatigue while gripping) — VISUAL only
    const trem = reduced?0:(S.gripping? (0.004 + S.fatigue*0.02) : 0.002*f);
    const TW=0.78; // radius of progress track

    // idle invite pulse (only before first grip, at rest)
    if(!S.gripping && S.force<0.02 && S.reps===0 && !reduced){
      const ph=(time*0.7)%1;
      coreX.lineWidth=2; coreX.strokeStyle=`rgba(255,215,122,${(1-ph)*0.35})`;
      coreX.beginPath(); coreX.arc(cx,cy,R*(0.55+ph*0.4),0,Math.PI*2); coreX.stroke();
    }

    // outer track
    coreX.lineWidth=Math.max(2,R*0.012);
    coreX.strokeStyle="rgba(255,255,255,.09)";
    coreX.beginPath(); coreX.arc(cx,cy,R,0,Math.PI*2); coreX.stroke();

    // ---- target hold-zone arc (LATCH .. 1.0 of the sweep) ----
    const zStart=-Math.PI/2 + LATCH*Math.PI*2;
    const zEnd=-Math.PI/2 + Math.PI*2;
    coreX.lineWidth=Math.max(6,R*0.075); coreX.lineCap="butt";
    coreX.strokeStyle = f>=LATCH? "rgba(255,241,207,.28)" : "rgba(230,180,90,.16)";
    coreX.beginPath(); coreX.arc(cx,cy,R*TW, zStart, zEnd); coreX.stroke();

    // ---- finger arcs closing into a fist, with knuckles ----
    const nF=5;
    coreX.lineCap="round";
    for(let i=0;i<nF;i++){
      const a0=-Math.PI/2 + i*(Math.PI*2/nF) + f*0.16;
      const span=(Math.PI*2/nF)*0.60;
      const jit = Math.sin(time*20 + i*2.3)*trem;
      const rr=R*(0.93 - f*0.26) + jit*R;
      coreX.lineWidth=Math.max(3,R*0.048);
      coreX.strokeStyle=forceColor(f, 0.26 + f*0.6);
      coreX.beginPath(); coreX.arc(cx,cy,rr, a0, a0+span); coreX.stroke();
      // knuckle dot at the leading end
      const ka=a0+span;
      coreX.fillStyle=forceColor(Math.min(1,f+0.1), 0.5+f*0.5);
      coreX.beginPath(); coreX.arc(cx+Math.cos(ka)*rr, cy+Math.sin(ka)*rr, Math.max(2,R*0.02*(0.6+f)), 0, Math.PI*2); coreX.fill();
    }

    // fingerprint inner detail
    coreX.lineWidth=1;
    for(let k=0;k<4;k++){
      coreX.strokeStyle=forceColor(f, 0.05+0.05*(1-k/4));
      coreX.beginPath(); coreX.arc(cx,cy,R*(0.20+k*0.09), -0.6+f, 2.1+f); coreX.stroke();
    }

    // progress arc (the force meter)
    const pa=-Math.PI/2, pb=pa + f*Math.PI*2;
    coreX.lineWidth=Math.max(4,R*0.055); coreX.lineCap="round";
    coreX.strokeStyle=forceColor(f, 0.97);
    coreX.shadowColor=forceColor(f,0.9); coreX.shadowBlur=reduced?0:(8+f*26);
    coreX.beginPath(); coreX.arc(cx,cy,R*TW, pa, pb); coreX.stroke();
    coreX.shadowBlur=0;

    // inner core disc (heats up)
    const cr=R*(0.30 + f*0.16 + breath*0.015);
    const g=coreX.createRadialGradient(cx,cy,0,cx,cy,cr);
    g.addColorStop(0, forceColor(Math.min(1,f+0.15), 0.55+f*0.45));
    g.addColorStop(0.6, forceColor(f, 0.20+f*0.25));
    g.addColorStop(1, "rgba(0,0,0,0)");
    coreX.fillStyle=g; coreX.beginPath(); coreX.arc(cx,cy,cr,0,Math.PI*2); coreX.fill();

    // in-zone pulse ring
    if(f>=LATCH){
      const pulse=reduced?0.5:(Math.sin(time*10)*0.5+0.5);
      coreX.lineWidth=2+pulse*2;
      coreX.strokeStyle=`rgba(255,241,207,${0.35+pulse*0.4})`;
      coreX.beginPath(); coreX.arc(cx,cy,R*0.64,0,Math.PI*2); coreX.stroke();
    }

    // ripples
    for(let i=ripples.length-1;i>=0;i--){
      const rp=ripples[i]; rp.r+=0.010; rp.a*=0.955;
      coreX.lineWidth=2; coreX.strokeStyle=`rgba(255,215,122,${rp.a*0.6})`;
      coreX.beginPath(); coreX.arc(cx,cy,R*rp.r,0,Math.PI*2); coreX.stroke();
      if(rp.a<0.03||rp.r>1.4) ripples.splice(i,1);
    }
  }

  // ---------- rendering: mark ----------
  function drawMark(time){
    const s=46, cx=s/2, cy=s/2; markX.clearRect(0,0,s,s);
    const f=S.force;
    for(let k=0;k<5;k++){
      markX.lineWidth=1.6; markX.strokeStyle=forceColor(0.4+f*0.4, 0.35+0.12*(4-k));
      markX.beginPath(); markX.arc(cx,cy, 5+k*3.6, -0.5+f*0.4, 3.0+f*0.4); markX.stroke();
    }
    markX.fillStyle=forceColor(0.6+f*0.4,0.9);
    markX.beginPath(); markX.arc(cx,cy,2.6,0,Math.PI*2); markX.fill();
  }

  // ---------- rendering: trace ----------
  function drawTrace(nowS){
    const w=traceW,h=traceH; if(!w) return;
    traceX.clearRect(0,0,w,h);
    const L=34,Rp=10,T=8,B=18;
    const px0=L, px1=w-Rp, py0=T, py1=h-B;
    const yK=(k)=> py0 + (1-k/MAXK)*(py1-py0);
    const xT=(t)=> px1 - ((nowS - t)/WIN)*(px1-px0);

    // grid
    traceX.lineWidth=1; traceX.font="10px 'Space Mono',monospace"; traceX.textBaseline="middle";
    for(let k=0;k<=MAXK;k+=10){
      const y=yK(k);
      traceX.strokeStyle="rgba(255,255,255,.05)";
      traceX.beginPath(); traceX.moveTo(px0,y); traceX.lineTo(px1,y); traceX.stroke();
      traceX.fillStyle="rgba(150,168,182,.6)"; traceX.textAlign="right";
      traceX.fillText(String(k), px0-5, y);
    }
    for(let s=0;s<=WIN;s+=WIN/4){
      const x=px1 - (s/WIN)*(px1-px0);
      traceX.strokeStyle="rgba(255,255,255,.035)";
      traceX.beginPath(); traceX.moveTo(x,py0); traceX.lineTo(x,py1); traceX.stroke();
    }

    // reference band
    const r=refGrip(S.age,S.sex);
    const yHi=yK(r.high), yLo=yK(r.low), yTy=yK(r.typ);
    traceX.fillStyle="rgba(230,180,90,.15)";
    traceX.fillRect(px0, yHi, px1-px0, yLo-yHi);
    traceX.strokeStyle="rgba(230,180,90,.5)"; traceX.setLineDash([]);
    traceX.lineWidth=1;
    traceX.beginPath(); traceX.moveTo(px0,yTy); traceX.lineTo(px1,yTy); traceX.stroke();
    // band label (placed just above the band top so it never crosses the typ line)
    traceX.fillStyle="rgba(230,180,90,.9)"; traceX.textAlign="left"; traceX.font="10px 'Space Mono',monospace";
    traceX.fillText(`faixa típica · ${Math.round(r.typ)} kgf`, px0+6, Math.max(py0+8, yHi-6));

    // sarcopenia threshold dashed
    traceX.strokeStyle="rgba(232,120,110,.85)"; traceX.setLineDash([5,4]); traceX.lineWidth=1.4;
    const yThr=yK(r.thr);
    traceX.beginPath(); traceX.moveTo(px0,yThr); traceX.lineTo(px1,yThr); traceX.stroke();
    traceX.setLineDash([]);
    traceX.fillStyle="rgba(232,120,110,.9)"; traceX.textAlign="right";
    traceX.fillText("sarcopenia", px1-4, yThr-7<py0?py0+6:yThr-7);

    // history path
    const pts=hist.filter(p=>p.t>=nowS-WIN);
    if(pts.length>1){
      // fill under
      traceX.beginPath();
      traceX.moveTo(clamp(xT(pts[0].t),px0,px1), py1);
      for(const p of pts) traceX.lineTo(clamp(xT(p.t),px0,px1), yK(p.kgf));
      traceX.lineTo(clamp(xT(pts[pts.length-1].t),px0,px1), py1);
      traceX.closePath();
      const fg=traceX.createLinearGradient(0,py0,0,py1);
      fg.addColorStop(0,"rgba(255,215,122,.28)"); fg.addColorStop(1,"rgba(255,215,122,0)");
      traceX.fillStyle=fg; traceX.fill();
      // line
      traceX.beginPath();
      pts.forEach((p,i)=>{ const x=clamp(xT(p.t),px0,px1), y=yK(p.kgf); i?traceX.lineTo(x,y):traceX.moveTo(x,y); });
      traceX.lineWidth=2.2; traceX.strokeStyle="#ffd77a"; traceX.lineJoin="round";
      traceX.shadowColor="rgba(255,215,122,.7)"; traceX.shadowBlur=reduced?0:8;
      traceX.stroke(); traceX.shadowBlur=0;
      // head dot
      const last=pts[pts.length-1];
      traceX.fillStyle="#fff1cf";
      traceX.beginPath(); traceX.arc(clamp(xT(last.t),px0,px1), yK(last.kgf), 3.2, 0, Math.PI*2); traceX.fill();
    }
    // playhead line at "agora"
    traceX.strokeStyle="rgba(255,241,207,.25)"; traceX.lineWidth=1;
    traceX.beginPath(); traceX.moveTo(px1,py0); traceX.lineTo(px1,py1); traceX.stroke();

    // axis labels
    traceX.fillStyle="rgba(150,168,182,.55)"; traceX.font="9px 'Space Mono',monospace";
    traceX.textAlign="right"; traceX.fillText("agora", px1, py1+9);
    traceX.textAlign="left"; traceX.fillText("−11 s", px0, py1+9);
    traceX.save();
    traceX.translate(11, (py0+py1)/2); traceX.rotate(-Math.PI/2);
    traceX.textAlign="center"; traceX.fillStyle="rgba(150,168,182,.7)";
    traceX.fillText("kgf", 0, 0);
    traceX.restore();
  }

  // ---------- live comparison to the patient band ----------
  const liveRel = $("liveRel");
  function updateLiveRel(){
    if(!liveRel) return;
    const shown = Math.max(S.force, S.peakGrip*0.0); // live value
    const kgf = S.force*PEAK_KGF;
    if(S.force<0.05 && S.peakGrip<0.05){
      liveRel.className="live-rel";
      liveRel.innerHTML=`<span class="lr-dot"></span>segure o instrumento para comparar a pegada…`;
      return;
    }
    const r=refGrip(S.age,S.sex);
    const use = S.gripping? kgf : S.peakGrip*PEAK_KGF;
    const pct=Math.round(use/r.typ*100);
    const above = use>=r.typ;
    liveRel.className="live-rel "+(above?"above":"below");
    liveRel.innerHTML=`<span class="lr-dot"></span>sua pegada ${S.gripping?"agora":"neste rep"}: <b>${Math.round(use)} kgf</b> · ${pct}% da típica`;
  }

  // ---------- ledger dom ----------
  function updateLedger(){
    lgReps.textContent=S.reps;
    lgTension.textContent=fmt1(S.tension)+"s";
    lgHold.textContent=fmt1(Math.max(S.longest,S.holdDur))+"s";
    lgCons.textContent=Math.round(S.cons)+"%";
    const cR=$("cReps"), cH=$("cHold"), cC=$("cCons");
    if(cR) cR.textContent=S.clean;
    if(cH) cH.textContent=fmt1(S.longest)+"s";
    if(cC) cC.textContent=Math.round(S.cons)+"%";
  }

  // ---------- physics step (also used by the deterministic self-test) ----------
  function stepPhysics(dt, now){
    // fatigue: builds under tension, recovers at rest (mild — never blocks a rep)
    if(S.gripping && S.force>MEANINGFUL) S.fatigue=Math.min(1, S.fatigue + dt*0.055);
    else S.fatigue=Math.max(0, S.fatigue - dt*0.11);
    const ceiling = 1 - S.fatigue*0.08;   // >=0.92, always above LATCH
    // force integration
    if(S.gripping){
      S.force=Math.min(ceiling, S.force + dt/RISE);
      S.peakGrip=Math.max(S.peakGrip, S.force);
      S.holdDur+=dt; S.tension+=dt;
      // rep-attempt bookkeeping
      if(!S.attemptOpen && activePlate && S.force>=MEANINGFUL && S.armed){
        S.attemptOpen=true; S.attempts++;
      }
      // zone hold
      if(S.force>=LATCH && S.armed && activePlate){
        S.zoneTime+=dt;
        if(S.zoneTime>=HOLD_IN_ZONE){ S.armed=false; S.zoneTime=0; completeRep(); }
      }else if(S.force<LATCH){ S.zoneTime=0; }
    }else{
      S.force=Math.max(0, S.force - dt/FALL);
      S.zoneTime=0;
    }
    if(!S.armed && S.force<REARM) S.armed=true;
    // consistency
    S.cons = S.attempts? (100*S.clean/S.attempts) : 100;
    // record trace (add mild physiological tremor while gripping — visual realism)
    const tremK = (S.gripping && !reduced && S.force>0.05)
      ? (Math.sin(now*26)+Math.sin(now*41)*0.6)*(0.4+S.fatigue*1.8) : 0;
    hist.push({t:now, kgf: Math.max(0, S.force*PEAK_KGF + tremK)});
    while(hist.length && hist[0].t < now-WIN-0.5) hist.shift();
  }

  // ---------- main loop ----------
  let lastT=performance.now();
  function frame(nowMs){
    const now=nowMs/1000;
    let dt=(nowMs-lastT)/1000; lastT=nowMs;
    dt=Math.min(dt,0.05);

    if(!S.frozen) stepPhysics(dt, now);

    // reflect to css/dom
    document.documentElement.style.setProperty("--f", S.force.toFixed(3));
    if(activePlate) activePlate.style.setProperty("--f", S.force.toFixed(3));
    kgfNum.textContent = Math.round(S.force*PEAK_KGF);
    // zone flag
    if(S.gripping){
      if(S.force>=LATCH){ zoneFlag.textContent="segure!"; zoneFlag.className="zone-flag on hold"; }
      else{ zoneFlag.textContent="aperte mais"; zoneFlag.className="zone-flag on"; }
    }else zoneFlag.className="zone-flag";

    updateLiveRel();
    audioForce(S.force, S.gripping);
    updateLedger();
    drawCore(now);
    drawMark(now);
    drawTrace(now);

    requestAnimationFrame(frame);
  }

  // ---------- nosync preset (for headless screenshots) ----------
  function applyPreset(){
    S.age=62; ageInput.value=62; ageVal.textContent=62; setSex("M");
    // reveal all chapters (so the age-trajectory sparkline shows too)
    while(S.revealed<LAST) completeRep();
    updateRef(); // draw trajectory now that its canvas exists
    // ledger sample (one slip -> constância < 100)
    S.reps=6; S.clean=6; S.attempts=7; S.longest=3.4; S.tension=16.2; S.cons=86;
    // synthetic trace history
    const now=performance.now()/1000;
    const kgfAt=(tt)=>{ // tt in [-WIN,0]
      let v=2;
      const pulse=(c,wd,amp)=>{ const d=Math.abs(tt-c); return d<wd? amp*(1-d/wd):0; };
      v=Math.max(v,pulse(-9,1.2,42),pulse(-6.2,1.0,38));
      if(tt>-2.6){ v=Math.max(v, tt<-1.6? 46*((tt+2.6)/1.0):46); }
      return clamp(v,0,52);
    };
    for(let tt=-WIN; tt<=0; tt+=0.05) hist.push({t:now+tt, kgf:kgfAt(tt)});
    S.force=46/PEAK_KGF; S.peakGrip=46/PEAK_KGF; S.frozen=true;
    updateLiveRel();
    setPrompt("Traçado de exemplo — pré-renderizado para captura.","done",99999);
  }

  // ---------- boot ----------
  buildInitial();
  updateRef();
  fit();
  // fit again after fonts/layout settle
  setTimeout(fit,60);
  if(NOSYNC){ setTimeout(()=>{ applyPreset(); const col=$("conteudo"), tj=$("traj");
    if(col) col.scrollTop = tj ? Math.max(0, tj.closest(".plate").offsetTop - 16) : col.scrollHeight*0.4; }, 90); }
  // deterministic integration self-test: drives the REAL physics with fixed steps
  if(params.has("auto")){
    const DT=1/60; let vt=0; const results=[];
    const run=(secs)=>{ const n=Math.round(secs/DT); for(let i=0;i<n;i++){ vt+=DT; stepPhysics(DT, vt); } };
    // 1) clean rep: hold ~2.2s -> should reveal 1
    S.gripping=true; run(2.2); S.gripping=false; run(0.8);
    results.push(`rep1 revealed=${S.revealed}`);
    // 2) early release (slip): grip past MEANINGFUL then release before LATCH
    S.gripping=true; run(0.6); S.gripping=false; if(S.attemptOpen) slip(); run(0.8);
    results.push(`slip cons=${Math.round(S.cons)} slips=${S.attempts-S.clean}`);
    // 3) clean rep again -> reveal 2
    S.gripping=true; run(2.2); S.gripping=false; run(0.6);
    results.push(`rep2 revealed=${S.revealed} reps=${S.reps} clean=${S.clean} attempts=${S.attempts}`);
    const ok = S.revealed===2 && S.reps===2 && S.clean===2 && S.attempts===3;
    const el=document.createElement("div");
    el.style.cssText="position:fixed;left:8px;bottom:8px;z-index:99;background:#000;color:"+(ok?"#0f0":"#f55")+";font:12px monospace;padding:8px 11px;border:1px solid currentColor;max-width:60vw;white-space:pre-wrap";
    el.textContent=(ok?"PASS ":"FAIL ")+results.join("  |  ");
    document.body.appendChild(el);
  }
  requestAnimationFrame(frame);

})();
