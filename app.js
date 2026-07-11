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
      html:`<p>A preensão costuma <strong>atingir o pico entre os 30 e os 40 anos</strong> e declinar depois — devagar, e mais rápido a partir dos 60. Puxe o controle de idade e veja a faixa descer no traçado.</p>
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
    S.gripping=true; S.holdDur=0;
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
  }
  window.addEventListener("resize",fit);

  // ---------- rendering: core ----------
  function drawCore(time){
    const w=coreW,h=coreH; if(!w) return;
    const cx=w/2, cy=h/2, R=Math.min(w,h)*0.46, f=S.force;
    coreX.clearRect(0,0,w,h);
    const breath = reduced?0:(Math.sin(time*1.7)*0.5+0.5);

    // outer track
    coreX.lineWidth=Math.max(2,R*0.012);
    coreX.strokeStyle="rgba(255,255,255,.09)";
    coreX.beginPath(); coreX.arc(cx,cy,R,0,Math.PI*2); coreX.stroke();

    // finger arcs closing inward with force
    const nF=5;
    for(let i=0;i<nF;i++){
      const a0=-Math.PI/2 + i*(Math.PI*2/nF) + f*0.12;
      const span=(Math.PI*2/nF)*0.62;
      const tremor = reduced?0:(Math.sin(time*22 + i*3.1)*0.006*f);
      const rr=R*(0.92 - f*0.22) + tremor*R;
      coreX.lineWidth=Math.max(3,R*0.05);
      coreX.lineCap="round";
      coreX.strokeStyle=forceColor(f, 0.28 + f*0.55);
      coreX.beginPath(); coreX.arc(cx,cy,rr, a0, a0+span); coreX.stroke();
    }

    // fingerprint inner detail
    coreX.lineWidth=1;
    for(let k=0;k<4;k++){
      coreX.strokeStyle=forceColor(f, 0.05+0.05*(1-k/4));
      coreX.beginPath(); coreX.arc(cx,cy,R*(0.20+k*0.09), -0.6+f, 2.1+f); coreX.stroke();
    }

    // progress arc
    const pa=-Math.PI/2, pb=pa + f*Math.PI*2;
    coreX.lineWidth=Math.max(4,R*0.055); coreX.lineCap="round";
    coreX.strokeStyle=forceColor(f, 0.95);
    coreX.shadowColor=forceColor(f,0.9); coreX.shadowBlur=reduced?0:(8+f*26);
    coreX.beginPath(); coreX.arc(cx,cy,R*0.78, pa, pb); coreX.stroke();
    coreX.shadowBlur=0;

    // latch zone marker (target ring)
    const za=-Math.PI/2 + LATCH*Math.PI*2;
    coreX.save();
    coreX.translate(cx,cy); coreX.rotate(za);
    coreX.fillStyle = f>=LATCH? "rgba(255,241,207,.95)" : "rgba(255,255,255,.32)";
    coreX.beginPath(); coreX.arc(R*0.78,0,Math.max(2.5,R*0.02),0,Math.PI*2); coreX.fill();
    coreX.restore();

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
    const yHi=yK(r.high), yLo=yK(r.low);
    traceX.fillStyle="rgba(230,180,90,.15)";
    traceX.fillRect(px0, yHi, px1-px0, yLo-yHi);
    traceX.strokeStyle="rgba(230,180,90,.5)"; traceX.setLineDash([]);
    traceX.lineWidth=1;
    traceX.beginPath(); traceX.moveTo(px0,yK(r.typ)); traceX.lineTo(px1,yK(r.typ)); traceX.stroke();
    // band label
    traceX.fillStyle="rgba(230,180,90,.85)"; traceX.textAlign="left"; traceX.font="10px 'Space Mono',monospace";
    traceX.fillText("faixa típica", px0+6, yHi-1<py0+8?py0+8:yHi+ (yLo-yHi)/2);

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
    // "agora" tick
    traceX.fillStyle="rgba(150,168,182,.55)"; traceX.textAlign="right"; traceX.font="9px 'Space Mono',monospace";
    traceX.fillText("agora", px1, py1+9);
    traceX.textAlign="left"; traceX.fillText("-11s", px0, py1+9);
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

  // ---------- main loop ----------
  let lastT=performance.now();
  function frame(nowMs){
    const now=nowMs/1000;
    let dt=(nowMs-lastT)/1000; lastT=nowMs;
    dt=Math.min(dt,0.05);

    if(!S.frozen){
      // force integration
      if(S.gripping){
        S.force=Math.min(1, S.force + dt/RISE);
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
      // record trace
      hist.push({t:now, kgf: S.force*PEAK_KGF});
      while(hist.length && hist[0].t < now-WIN-0.5) hist.shift();
    }

    // reflect to css/dom
    document.documentElement.style.setProperty("--f", S.force.toFixed(3));
    if(activePlate) activePlate.style.setProperty("--f", S.force.toFixed(3));
    kgfNum.textContent = Math.round(S.force*PEAK_KGF);
    // zone flag
    if(S.gripping){
      if(S.force>=LATCH){ zoneFlag.textContent="segure!"; zoneFlag.className="zone-flag on hold"; }
      else{ zoneFlag.textContent="aperte mais"; zoneFlag.className="zone-flag on"; }
    }else zoneFlag.className="zone-flag";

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
    // reveal first 3 chapters
    for(let i=0;i<3;i++) if(S.revealed<LAST) completeRep();
    // ledger sample
    S.reps=3; S.clean=3; S.attempts=3; S.longest=3.1; S.tension=8.4; S.cons=100;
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
    S.force=46/PEAK_KGF; S.frozen=true;
    setPrompt("Traçado de exemplo — pré-renderizado para captura.","done",99999);
  }

  // ---------- boot ----------
  buildInitial();
  updateRef();
  fit();
  // fit again after fonts/layout settle
  setTimeout(fit,60);
  if(NOSYNC){ setTimeout(()=>{ applyPreset(); const col=$("conteudo"); if(col) col.scrollTop=col.scrollHeight*0.35; }, 90); }
  requestAnimationFrame(frame);

})();
