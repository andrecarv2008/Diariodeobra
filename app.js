const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const brl=n=>(Number(n)||0).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const br=s=>String(s||"").split("-").reverse().join("/");
const today=iso(new Date());
const CLIMAS=["Sol","Nublado","Chuva","Impraticável"];
const WX={"Sol":'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>',"Nublado":'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 18h10a4 4 0 000-8 6 6 0 00-11.500 1.500A3.300 3.300 0 007 18z"/></svg>',"Chuva":'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14h10a4 4 0 000-8 6 6 0 00-11.500 1.500A3.300 3.300 0 007 14zM8 17l-1 3M13 17l-1 3M18 17l-1 3"/></svg>',"Impraticável":'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>'};
const FUNCOES=["Engenheiro","Mestre de obras","Pedreiro","Servente","Carpinteiro","Armador","Eletricista","Encanador","Pintor"];
const CATS=["Material","Equipamento","Serviço de terceiros","Transporte","Alimentação","Mão de obra avulsa","Taxas e licenças","Outros"];
const SIT=["Em andamento","Concluída","Paralisada"];
const TIPOS=["Geral","Atraso de material","Clima","Equipamento","Acidente / segurança","Visita / fiscalização"];
const opts=(arr,sel)=>arr.map(a=>{const [v,t]=Array.isArray(a)?a:[a,a];return `<option value="${esc(v)}"${v===sel?" selected":""}>${esc(t)}</option>`}).join("");
function parseMoney(s){s=String(s).replace(/[^\d,.-]/g,"");if(s.includes(","))s=s.replace(/\./g,"").replace(",",".");else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,"");const n=Number(s);return s&&isFinite(n)&&n>=0?Math.round(n*100)/100:NaN}
let toastT;function toast(m){const t=$("toast");t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,3500)}
function banner(m){$("banner").textContent=m;$("banner").hidden=false}
const ls={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};

/* ---------- armazenamento ---------- */
const data={obras:[],equipe:[],gastos:[],rdos:[],config:[],receitas:[]};
/* ---------- hora extra e feriados ---------- */
const cfg=()=>({pct:50,div:220,hd:8,feriados:[],imp:0,enc:0,catTipo:{},...(data.config.find(c=>c.id==="geral")||{})});
const dec=n=>(Number(n)||0).toLocaleString("pt-BR",{maximumFractionDigits:2});
function easter(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return new Date(y,Math.floor(n/31)-1,n%31+1,12)}
const NAC={"01-01":"Confraternização Universal","04-21":"Tiradentes","05-01":"Dia do Trabalho","09-07":"Independência","10-12":"Nossa Senhora Aparecida","11-02":"Finados","11-15":"Proclamação da República","11-20":"Consciência Negra","12-25":"Natal"};
function holiday(d){const c=cfg().feriados.find(f=>f.d===d);if(c)return c.nome||"Feriado";if(NAC[d.slice(5)])return NAC[d.slice(5)];const s=easter(+d.slice(0,4));s.setDate(s.getDate()-2);return iso(s)===d?"Sexta-feira Santa":""}
const weekday=d=>new Date(d+"T12:00").getDay();
function dayType(d,fer){
  const wd=weekday(d),h=holiday(d);
  if(fer==="s")return{full:true,label:h||"Feriado"};
  if(wd===6)return{full:true,label:"Sábado"};
  if(wd===0)return{full:true,label:"Domingo"};
  if(h&&fer!=="n")return{full:true,label:h};
  return{full:false,label:"Dia útil"};
}
const hourRate=p=>p.tipo==="Diária"?p.valor/(cfg().hd||8):p.valor/(cfg().div||220);
const heValue=(e,pct)=>Math.round(e.vh*e.h*(1+pct/100)*100)/100;
const heHours=r=>(r.he||[]).reduce((s,e)=>s+e.h,0);
const heTotal=r=>(r.he||[]).reduce((s,e)=>s+(e.valor||0),0);
const headcount=r=>r.efetivo.reduce((a,e)=>a+(+e.q||0),0);
const loaded=new Set();
let store=null,assets=null,downloads=null,shared=false;
function cloudStore(db){return{
  watch(col,cb,err){db.collection(col).onSnapshot(s=>cb(s.docs.map(d=>({...d.data(),id:d.id})),!s.metadata.fromCache),err)},
  set(col,id,o){const c={...o};delete c.id;return db.collection(col).doc(id).set(c)},
  del(col,id){return db.collection(col).doc(id).delete()},
  async get(col,id){const s=await db.collection(col).doc(id).get();return s.exists?s.data():null}
}}
async function localStore(){
  let idb=null;const mem=new Map(),subs={};
  try{idb=await new Promise((ok,no)=>{const r=indexedDB.open("rdo-ac",1);r.onupgradeneeded=()=>r.result.createObjectStore("kv");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}catch{}
  const tx=(mode,fn)=>new Promise((ok,no)=>{const t=idb.transaction("kv",mode),r=fn(t.objectStore("kv"));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)});
  const all=async col=>{const keys=idb?await tx("readonly",s=>s.getAllKeys()):[...mem.keys()];const out=[];for(const k of keys)if(k.startsWith(col+"/"))out.push({...(idb?await tx("readonly",s=>s.get(k)):mem.get(k)),id:k.slice(col.length+1)});return out};
  const emit=async col=>subs[col]&&subs[col](await all(col),true);
  return{
    watch(col,cb){subs[col]=cb;emit(col)},
    async set(col,id,o){idb?await tx("readwrite",s=>s.put(o,col+"/"+id)):mem.set(col+"/"+id,o);await emit(col)},
    async del(col,id){idb?await tx("readwrite",s=>s.delete(col+"/"+id)):mem.delete(col+"/"+id);await emit(col)},
    async get(col,id){return (idb?await tx("readonly",s=>s.get(col+"/"+id)):mem.get(col+"/"+id))||null}
  }
}
/* banco compartilhado na Vercel (api/data.js): mesmos dados em qualquer aparelho */
async function api(method,qs,body){
  for(;;){
    const h={};const k=ls.get("rdo-key");if(k)h["x-app-key"]=k;if(body!==undefined)h["Content-Type"]="application/json";
    const r=await fetch("/api/data"+qs,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store"});
    if(r.status===401){const n=prompt("Digite a senha de acesso do Diário de Obra:");if(n===null)throw Object.assign(new Error("unauthorized"),{status:401});ls.set("rdo-key",n.trim());continue}
    const j=await r.json().catch(()=>null);
    if(!r.ok)throw Object.assign(new Error(j?.error||"HTTP "+r.status),{status:r.status});
    return j;
  }
}
async function remoteStore(){
  const first=await api("GET","?all=1");
  const vers=first.vers||{},docs=first.cols||{},subs={},fotos=new Map();
  const pull=async col=>{const r=await api("GET","?col="+col);vers[col]=r.ver;docs[col]=r.docs;subs[col]?.(r.docs,true)};
  let busy=false;
  const poll=async()=>{
    if(busy||document.hidden)return;busy=true;
    try{const{vers:v}=await api("GET","");for(const c of Object.keys(subs))if((v[c]||0)!==(vers[c]||0))await pull(c)}catch{}
    finally{busy=false}
  };
  setInterval(poll,20000);
  document.addEventListener("visibilitychange",poll);window.addEventListener("focus",poll);window.addEventListener("online",poll);
  return{
    watch(col,cb){subs[col]=cb;cb(docs[col]||[],true)},
    async set(col,id,o){
      if(col==="fotos"){await api("PUT",`?col=fotos&id=${encodeURIComponent(id)}`,o);fotos.set(id,o);return}
      await api("PUT",`?col=${col}&id=${encodeURIComponent(id)}`,o);await pull(col);
    },
    async del(col,id){
      if(col==="fotos"){await api("DELETE",`?col=fotos&id=${encodeURIComponent(id)}`);fotos.delete(id);return}
      await api("DELETE",`?col=${col}&id=${encodeURIComponent(id)}`);await pull(col);
    },
    async get(col,id){
      if(col!=="fotos")return(docs[col]||[]).find(d=>d.id===id)||null;
      if(!fotos.has(id))fotos.set(id,api("GET",`?col=fotos&id=${encodeURIComponent(id)}`).catch(e=>{fotos.delete(id);if(e.status===404)return null;throw e}));
      return await fotos.get(id);
    }
  };
}
/* dados lançados antes, no modo local deste aparelho: oferece enviar ao banco compartilhado */
async function migrateLocal(){
  if(ls.get("rdo-migrado"))return;
  let idb;try{idb=await new Promise((ok,no)=>{const r=indexedDB.open("rdo-ac",1);r.onupgradeneeded=()=>r.result.createObjectStore("kv");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}catch{return}
  const all=await new Promise((ok,no)=>{const t=idb.transaction("kv","readonly"),s=t.objectStore("kv"),out=[];const c=s.openCursor();c.onsuccess=()=>{const x=c.result;if(x){out.push([x.key,x.value]);x.continue()}else ok(out)};c.onerror=()=>no(c.error)});
  const items=all.filter(([k])=>typeof k==="string"&&k.includes("/")).map(([k,v])=>{const i=k.indexOf("/");return{col:k.slice(0,i),id:k.slice(i+1),v}}).filter(x=>x.col==="fotos"||x.col in data);
  const novos=items.filter(x=>x.col==="fotos"||!data[x.col].some(d=>d.id===x.id));
  if(!novos.length){ls.set("rdo-migrado",1);return}
  const regs=novos.filter(x=>x.col!=="fotos").length;
  if(!confirm(`Este aparelho tem ${regs} registro(s) e ${novos.length-regs} foto(s) salvos só nele, de antes do banco compartilhado.\n\nEnviar para o banco compartilhado, para aparecerem em todos os aparelhos?`)){ls.set("rdo-migrado",1);return}
  toast("Enviando dados deste aparelho…");let falhas=0;
  for(const x of novos.sort((a,b)=>(a.col==="fotos"?0:1)-(b.col==="fotos"?0:1))){try{await store.set(x.col,x.id,x.v)}catch{falhas++}}
  if(falhas)toast(`${falhas} item(ns) não foram enviados. Abra o app de novo para tentar outra vez.`);
  else{ls.set("rdo-migrado",1);toast("Dados deste aparelho enviados ao banco compartilhado.")}
}
async function write(fn,ok){
  if(!store){toast("Aguarde os dados carregarem.");return false}
  try{await fn();if(ok)toast(ok);return true}
  catch(e){toast(e&&e.code==="quota_exceeded"?"Armazenamento cheio. Exclua relatórios ou fotos antigas.":"Não foi possível salvar. Verifique a internet e a sua permissão.");return false}
}

/* ---------- diálogo ---------- */
function openForm(title,html,onSave,onDelete){
  const f=$("dlg-form");f.oninput=null;
  f.innerHTML=`<h1>${esc(title)}</h1>${html}<p class="status" id="f-err" style="color:var(--danger)"></p><div class="row"><button type="button" id="f-cancel">Cancelar</button><button class="primary">Salvar</button></div>${onDelete?'<button type="button" class="danger" id="f-del">Excluir</button>':""}`;
  $("f-cancel").onclick=()=>$("dlg").close();
  f.onsubmit=async e=>{e.preventDefault();const err=await onSave(n=>f.elements[n].value.trim());if(err)$("f-err").textContent=err;else $("dlg").close()};
  if(onDelete)confirmBtn($("f-del"),async()=>{const err=await onDelete();if(err)$("f-err").textContent=err;else $("dlg").close()});
  $("dlg").showModal();
}
function confirmBtn(b,fn){const label=b.textContent;let t;b.onclick=()=>{if(b.dataset.sure){clearTimeout(t);delete b.dataset.sure;b.textContent=label;fn()}else{b.dataset.sure=1;b.textContent="Toque de novo para confirmar";t=setTimeout(()=>{delete b.dataset.sure;b.textContent=label},4000)}}}

/* ---------- obras ---------- */
const obraNome=id=>(data.obras.find(o=>o.id===id)||{}).nome||"Sem obra";
const obrasSorted=()=>[...data.obras].sort((a,b)=>String(a.nome).localeCompare(b.nome));
function obraForm(o){
  openForm(o?"Editar obra":"Nova obra",`<label>Nome da obra<input name="nome" maxlength="80" value="${esc(o?.nome)}"></label><label>Endereço<input name="end" maxlength="140" value="${esc(o?.end)}"></label>`,
  async v=>{if(!v("nome"))return"Informe o nome da obra.";const id=o?.id||uid();if(!await write(()=>store.set("obras",id,{nome:v("nome"),end:v("end")}),"Obra salva"))return"Não foi salvo.";if(!o){cur.obra=id;fillObraSelects();loadForm()}},
  o&&(async()=>{if(data.rdos.some(r=>r.obra===o.id)||data.gastos.some(g=>g.obra===o.id)||data.equipe.some(p=>p.obra===o.id))return"Esta obra tem relatórios, gastos ou funcionários vinculados e não pode ser excluída.";if(!await write(()=>store.del("obras",o.id),"Obra excluída"))return"Não foi excluída."}));
}
function fillObraSelects(){
  const list=obrasSorted().map(o=>[o.id,o.nome]);
  if(!list.some(o=>o[0]===cur.obra)){const prev=cur.obra;cur.obra=list[0]?.[0]||"";if(prev!==cur.obra)setTimeout(loadForm)}
  $("r-obra").innerHTML=list.length?opts(list,cur.obra):'<option value="">Cadastre uma obra</option>';
  for(const id of["g-obra","p-obra","k-obra"]){const s=$(id).value;$(id).innerHTML=opts([["","Todas"],...list],s)}
  $("obra-edit").disabled=!cur.obra;
}

/* ---------- diário ---------- */
const cur={obra:ls.get("rdo-obra")||"",data:today};
const drafts=ls.get("rdo-drafts")||{};
let form,shown="";
const key=()=>cur.obra+"_"+cur.data;
const saved=()=>data.rdos.find(r=>r.id===key());
const blank=()=>({resp:ls.get("rdo-resp")||"",manha:"",tarde:"",efetivo:FUNCOES.map(f=>({f,q:0})),ativ:[{d:"",s:SIT[0]}],ocor:[],fotos:[],he:[],fer:"",pres:[]});
const clone=o=>JSON.parse(JSON.stringify(o));
function loadForm(){
  const s=saved(),d=drafts[key()];
  form=clone(d||s||blank());form.he=form.he||[];form.fer=form.fer||"";form.pres=form.pres||[];delete form.id;delete form.obra;delete form.data;
  shown=JSON.stringify(s||null);
  renderForm();
}
function dirty(){drafts[key()]=form;ls.set("rdo-drafts",drafts);status()}
function status(){
  $("r-status").textContent=!cur.obra?"Comece cadastrando a obra no botão Nova.":drafts[key()]?"Há alterações ainda não salvas.":saved()?"Relatório salvo.":"Relatório novo, ainda não salvo.";
  $("r-del").hidden=!saved();
  $("r-save").disabled=!cur.obra||!loaded.has("rdos");
  $("ef-total").textContent="· "+form.efetivo.reduce((a,e)=>a+e.q,0)+" pessoas";
}
function renderForm(){
  $("r-data").value=cur.data;$("r-resp").value=form.resp;
  for(const p of["manha","tarde"])$("c-"+p).innerHTML=CLIMAS.map(c=>`<button type="button" data-p="${p}" data-c="${c}" aria-pressed="${form[p]===c}">${WX[c]}${c}</button>`).join("");
  renderEf();
  $("at-list").innerHTML=form.ativ.map((a,i)=>`<div class="item"><textarea id="at-${i}" data-l="ativ" data-i="${i}" data-k="d" placeholder="Ex.: alvenaria do 1º pavimento" aria-label="Descrição da atividade">${esc(a.d)}</textarea><div class="row"><select data-l="ativ" data-i="${i}" data-k="s" aria-label="Situação">${opts(SIT,a.s)}</select><button class="fix danger" data-rm="ativ" data-i="${i}">Remover</button></div></div>`).join("");
  $("oc-list").innerHTML=form.ocor.length?form.ocor.map((a,i)=>`<div class="item"><textarea id="oc-${i}" data-l="ocor" data-i="${i}" data-k="d" placeholder="Descreva o que aconteceu" aria-label="Descrição da ocorrência">${esc(a.d)}</textarea><div class="row"><select data-l="ocor" data-i="${i}" data-k="t" aria-label="Tipo">${opts(TIPOS,a.t)}</select><button class="fix danger" data-rm="ocor" data-i="${i}">Remover</button></div></div>`).join(""):'<p class="hint">Nenhuma ocorrência registrada.</p>';
  renderPres();renderHE();renderPhotos();status();renderHistory();weekInfo();
}
function renderEf(){
  $("ef-list").innerHTML=form.efetivo.map((e,i)=>`<div class="step"><span>${esc(e.f)}</span><button data-ef="${i}" data-d="-1" aria-label="Menos ${esc(e.f)}">−</button><input id="ef-${i}" data-q="${i}" inputmode="numeric" value="${Number(e.q)||0}" aria-label="Quantidade de ${esc(e.f)}"><button data-ef="${i}" data-d="1" aria-label="Mais ${esc(e.f)}">+</button></div>`).join("");
}
const ST={P:"Presente",F:"Faltou",A:"Atestado","":"Não marcado"};
function presRows(){
  const map=new Map(form.pres.map(p=>[p.pid,p]));
  data.equipe.filter(p=>p.ativo&&p.obra===cur.obra&&!(p.adm&&p.adm>cur.data)&&!map.has(p.id)).forEach(p=>map.set(p.id,{pid:p.id,nome:p.nome,funcao:p.funcao,st:""}));
  return[...map.values()].sort((a,b)=>a.nome.localeCompare(b.nome));
}
const presCount=(list,st)=>(list||[]).filter(p=>p.st===st).length;
function renderPres(){
  const rows=presRows();
  $("pr-list").innerHTML=rows.length?rows.map(p=>`<div class="person"><span><b>${esc(p.nome)}</b> <small>· ${esc(p.funcao)}</small></span><div class="marks">${["P","F","A"].map(st=>`<button type="button" data-pid="${esc(p.pid)}" data-st="${st}" aria-pressed="${p.st===st}" aria-label="${ST[st]}: ${esc(p.nome)}">${ST[st]}</button>`).join("")}</div></div>`).join(""):'<p class="hint">Nenhum funcionário vinculado a esta obra. Cadastre na aba Equipe e escolha a obra.</p>';
  $("pr-total").textContent=rows.length?`Presentes: ${presCount(rows,"P")} · Faltas: ${presCount(rows,"F")} · Atestados: ${presCount(rows,"A")}`:"";
  const ids=new Set(rows.map(p=>p.pid)),others=data.equipe.filter(p=>p.ativo&&!ids.has(p.id)).sort((a,b)=>a.nome.localeCompare(b.nome));
  $("pr-extra").innerHTML=opts([["",others.length?"Escolher funcionário":"Ninguém para incluir"],...others.map(p=>[p.id,p.nome+" ("+p.funcao+")"])],"");
}
function setPres(rows){
  form.pres=rows;
  new Set(rows.map(p=>p.funcao.toLowerCase())).forEach(f=>{
    const same=rows.filter(p=>p.funcao.toLowerCase()===f),q=presCount(same,"P");
    let e=form.efetivo.find(e=>e.f.toLowerCase()===f);
    if(!e)form.efetivo.push(e={f:same[0].funcao,q:0});
    e.q=q;
  });
  dirty();renderPres();renderEf();
}
function renderHE(){
  const t=dayType(cur.data,form.fer),pct=t.full?100:cfg().pct;
  $("r-fer").value=form.fer;
  $("he-day").textContent=`${t.label}: horas extras a ${dec(pct)}%.`;
  $("he-list").innerHTML=form.he.length?form.he.map((e,i)=>`<div class="item"><div class="line" style="border:0;padding:0"><span><b>${esc(e.nome)}</b><br><small class="hint">${esc(e.funcao)} · hora ${brl(e.vh)}</small></span><span><b id="he-v${i}">${brl(heValue(e,pct))}</b></span></div><div class="row"><input data-he="${i}" id="he-q${i}" inputmode="decimal" value="${esc(String(e.h).replace(".",","))}" aria-label="Horas extras de ${esc(e.nome)}"><button class="fix danger" data-rm="he" data-i="${i}">Remover</button></div></div>`).join(""):'<p class="hint">Nenhuma hora extra lançada.</p>';
  heSum();heOptions();
}
function heSum(){
  const pct=dayType(cur.data,form.fer).full?100:cfg().pct;
  $("he-total").textContent=form.he.length?`· ${dec(form.he.reduce((s,e)=>s+e.h,0))} h · ${brl(form.he.reduce((s,e)=>s+heValue(e,pct),0))}`:"";
}
function heOptions(){
  const sel=$("he-emp").value;
  const list=data.equipe.filter(p=>p.ativo).sort((a,b)=>(b.obra===cur.obra)-(a.obra===cur.obra)||a.nome.localeCompare(b.nome));
  $("he-emp").innerHTML=list.length?opts(list.map(p=>[p.id,p.nome+" ("+p.funcao+")"]),sel):'<option value="">Cadastre na aba Equipe</option>';
}
const parseHours=s=>{const n=Number(String(s).trim().replace(",","."));return n>0&&n<=24?Math.round(n*100)/100:NaN};
function addHE(team){
  const h=parseHours($("he-h").value);
  if(!team.length){toast("Cadastre funcionários ativos para esta obra.");return}
  if(!h){toast("Informe as horas, de 0,5 a 24.");return}
  team.forEach(p=>{const old=form.he.find(e=>e.pid===p.id),item={pid:p.id,nome:p.nome,funcao:p.funcao,vh:hourRate(p),h};old?Object.assign(old,item):form.he.push(item)});
  dirty();renderHE();
}
async function photoSrc(p){if(p.a)return"/_blob/"+encodeURIComponent(p.a);const d=await store.get("fotos",p.f);return d&&/^data:image\/jpeg;base64,/.test(d.src)?d.src:""}
function renderPhotos(){
  $("ft-list").innerHTML=form.fotos.map((p,i)=>`<div class="photo"><img id="img-${i}" alt="Foto ${i+1}"><div><input data-l="fotos" data-i="${i}" data-k="leg" id="leg-${i}" placeholder="Descrição e local" aria-label="Legenda da foto" value="${esc(p.leg)}"><button class="danger" data-rm="fotos" data-i="${i}">Remover foto</button></div></div>`).join("");
  form.fotos.forEach(async(p,i)=>{try{const s=await photoSrc(p),el=$("img-"+i);if(el&&s)el.src=s}catch{}});
}
async function shrink(file,max,q){
  const url=URL.createObjectURL(file);
  try{const img=new Image();img.src=url;await img.decode();const k=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);return c.toDataURL("image/jpeg",q)}finally{URL.revokeObjectURL(url)}
}
const toBlob=d=>{const b=atob(d.split(",")[1]);return new Blob([Uint8Array.from(b,c=>c.charCodeAt(0))],{type:"image/jpeg"})};
async function addPhotos(files){
  if(!cur.obra||!store){toast("Cadastre a obra antes de adicionar fotos.");return}
  const target=form,k=key();
  for(const file of files){
    if(target.fotos.length>=20){toast("Limite de 20 fotos por dia.");break}
    toast("Enviando foto…");
    try{
      let src=await shrink(file,1280,.75),ref;
      if(assets){ref={a:(await assets.upload(toBlob(src))).id}}
      else{if(src.length>180000)src=await shrink(file,900,.6);if(src.length>240000)src=await shrink(file,640,.5);const id=uid();await store.set("fotos",id,{src});ref={f:id}}
      target.fotos.push({...ref,leg:""});drafts[k]=target;ls.set("rdo-drafts",drafts);
      if(form===target){renderPhotos();status()}
      toast("Foto adicionada. Salve o relatório.");
    }catch{toast("Não foi possível adicionar a foto. Tente outra imagem.")}
  }
}
async function dropPhotos(list){for(const p of list){try{if(p.a&&assets)await assets.delete(p.a);else if(p.f)await store.del("fotos",p.f)}catch{}}}
const pid=p=>p.a||p.f;
async function saveRdo(){
  const k=key(),old=saved();
  const type=dayType(cur.data,form.fer),pct=type.full?100:cfg().pct;
  const he=form.he.filter(e=>e.h>0).map(e=>({...e,pct,valor:heValue(e,pct)}));
  const rows=presRows(),pres=rows.some(p=>p.st)?rows:[];
  const doc={...clone(form),pres,he,tipoDia:type.label,obra:cur.obra,data:cur.data,ativ:form.ativ.filter(a=>a.d.trim()),ocor:form.ocor.filter(a=>a.d.trim())};
  if(!doc.manha||!doc.tarde){toast("Marque o clima da manhã e da tarde.");return}
  $("r-save").disabled=true;
  if(await write(()=>store.set("rdos",k,doc),"Relatório salvo")){
    delete drafts[k];ls.set("rdo-drafts",drafts);ls.set("rdo-resp",doc.resp);
    if(old)dropPhotos(old.fotos.filter(p=>!doc.fotos.some(n=>pid(n)===pid(p))));
    if(key()===k)loadForm();
  }
  status();
}
function renderHistory(){
  const list=data.rdos.filter(r=>r.obra===cur.obra).sort((a,b)=>b.data.localeCompare(a.data)).slice(0,30);
  $("r-history").innerHTML=list.length?list.map(r=>`<button class="entry" data-day="${esc(r.data)}"><span><b>${esc(br(r.data))}</b><small>${esc(r.manha)} / ${esc(r.tarde)} · ${r.efetivo.reduce((a,e)=>a+(+e.q||0),0)} pessoas · ${r.fotos.length} fotos${heHours(r)?` · ${dec(heHours(r))} h extras`:""}</small></span><span>Abrir</span></button>`).join(""):'<p class="hint">Os relatórios salvos aparecem aqui.</p>';
}
function week(){const d=new Date(($("pdf-week-date").value||today)+"T12:00");d.setDate(d.getDate()-(d.getDay()+6)%7);const a=iso(d);d.setDate(d.getDate()+6);return[a,iso(d)]}
const weekRdos=()=>{const[a,b]=week();return data.rdos.filter(r=>r.obra===cur.obra&&r.data>=a&&r.data<=b).sort((x,y)=>x.data.localeCompare(y.data))};
function weekInfo(){const[a,b]=week(),n=weekRdos().length;$("week-info").textContent=`De ${br(a)} a ${br(b)}: ${n} relatório(s) salvo(s).`}

/* ---------- PDF ---------- */
const txt=s=>String(s??"").replace(/[“”]/g,'"').replace(/[‘’]/g,"'").replace(/[–—]/g,"-").replace(/[^\n\x20-\x7e\xa0-\xff]/g,"");
async function photoData(p){
  const src=await photoSrc(p);if(!src)return null;
  if(src.startsWith("data:"))return src;
  const r=await fetch(src);if(!r.ok)return null;const b=await r.blob();
  return new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(b)});
}
async function buildPdf(rdos,title,period,weekly){
  const doc=new window.jspdf.jsPDF({unit:"mm",format:"a4"});
  const NAVY=[20,19,70],YELLOW=[245,200,20],INK=[30,32,48],GREY=[110,115,132],SOFT=[243,244,248],EDGE=[208,211,222];
  const obra=data.obras.find(o=>o.id===cur.obra)||{},money=$("pdf-values").checked;
  const M=12,W=186,C=105,TOP=36;let y=TOP;
  const font=(size,bold,color=INK)=>{doc.setFont("helvetica",bold?"bold":"normal");doc.setFontSize(size);doc.setTextColor(...color)};
  const need=h=>{if(y+h>278){doc.addPage();y=TOP}};
  const section=(t,room=26)=>{need(room);doc.setFillColor(...NAVY);doc.rect(M,y,W,7,"F");doc.setFillColor(...YELLOW);doc.rect(M,y+7,W,.8,"F");font(9.5,true,[255,255,255]);doc.text(txt(t).toUpperCase(),C,y+4.8,{align:"center"});y+=9.5};
  const table=(head,body,extra={})=>{doc.autoTable({startY:y,head:[head],body:body.map(r=>r.map(c=>txt(c))),theme:"grid",margin:{left:M,right:M,top:TOP,bottom:18},
    styles:{font:"helvetica",fontSize:9,cellPadding:2.2,halign:"center",valign:"middle",overflow:"linebreak",lineColor:EDGE,lineWidth:.2,textColor:INK},
    headStyles:{fillColor:[228,230,240],textColor:NAVY,fontStyle:"bold",halign:"center"},alternateRowStyles:{fillColor:[249,249,252]},
    didParseCell:d=>{if(d.section==="body"&&String(d.row.raw[0])==="Total"){d.cell.styles.fontStyle="bold";d.cell.styles.fillColor=[255,244,196]}},...extra});y=doc.lastAutoTable.finalY+5};
  const boxes=items=>{need(20);const g=3,w=(W-g*(items.length-1))/items.length;items.forEach(([label,value],i)=>{const x=M+i*(w+g);doc.setFillColor(...SOFT);doc.setDrawColor(...EDGE);doc.roundedRect(x,y,w,17,2,2,"FD");font(7.5,false,GREY);doc.text(txt(label).toUpperCase(),x+w/2,y+5.5,{align:"center"});let size=14;font(size,true,NAVY);while(size>7&&doc.getTextWidth(txt(value))>w-4)doc.setFontSize(--size);doc.text(txt(value),x+w/2,y+13,{align:"center"})});y+=22};
  const count=r=>r.efetivo.reduce((a,e)=>a+(+e.q||0),0);
  const resps=[...new Set(rdos.map(r=>r.resp).filter(Boolean))].join(", ");
  table(["Obra","Endereço",weekly?"Período":"Data","Responsável"],[[obra.nome||"-",obra.end||"-",weekly?period:`${period} (${new Date(rdos[0].data+"T12:00").toLocaleDateString("pt-BR",{weekday:"long"})})`,resps||"-"]],{columnStyles:{0:{cellWidth:48,fontStyle:"bold"},1:{cellWidth:58},2:{cellWidth:42},3:{cellWidth:38}}});

  if(weekly){
    const all=rdos.flatMap(r=>r.he||[]),[a,b]=week();
    const g=data.gastos.filter(x=>x.obra===cur.obra&&x.data>=a&&x.data<=b).sort((x,z)=>x.data.localeCompare(z.data));
    boxes([["Dias registrados",String(rdos.length)],["Pessoas-dia",String(rdos.reduce((s,r)=>s+count(r),0))],["Horas extras",dec(all.reduce((s,e)=>s+e.h,0))+" h"],["Ocorrências",String(rdos.reduce((s,r)=>s+r.ocor.length,0))],...(money?[["Extras + gastos",brl(all.reduce((s,e)=>s+e.valor,0)+g.reduce((s,x)=>s+x.valor,0))]]:[])]);
    section("Resumo da semana");
    table(["Data","Manhã","Tarde","Efetivo","Atividades","Ocorrências","Fotos","H. extras"],rdos.map(r=>[br(r.data),r.manha,r.tarde,count(r),r.ativ.length,r.ocor.length,r.fotos.length,dec(heHours(r))]));
    const people=new Map();rdos.forEach(r=>(r.pres||[]).forEach(p=>{const o=people.get(p.pid)||{n:p.nome,f:p.funcao,d:{}};o.d[r.data]=p.st;people.set(p.pid,o)}));
    if(people.size){section("Frequência da semana (P = presente, F = falta, A = atestado)");table(["Nome","Função",...rdos.map(r=>br(r.data).slice(0,5)),"Pres.","Faltas","Atest."],[...people.values()].sort((a,b)=>a.n.localeCompare(b.n)).map(o=>{const v=Object.values(o.d),n=st=>v.filter(x=>x===st).length;return[o.n,o.f,...rdos.map(r=>o.d[r.data]||"-"),n("P"),n("F"),n("A")]}),{styles:{font:"helvetica",fontSize:7.5,cellPadding:1.4,halign:"center",valign:"middle",lineColor:EDGE,lineWidth:.2,textColor:INK}})}
    const tot={};rdos.forEach(r=>r.efetivo.forEach(e=>{if(e.q>0){tot[e.f]=tot[e.f]||{};tot[e.f][r.data]=+e.q}}));
    const rows=Object.entries(tot).map(([f,d])=>[f,...rdos.map(r=>d[r.data]||0),Object.values(d).reduce((s,n)=>s+n,0)]);
    if(rows.length){section("Efetivo da semana");table(["Função",...rdos.map(r=>br(r.data).slice(0,5)),"Pessoas-dia"],rows)}
    const who=new Map();rdos.forEach(r=>(r.he||[]).forEach(e=>{const k=e.pid+"|"+e.pct,o=who.get(k)||{n:e.nome,f:e.funcao,p:e.pct,h:0,v:0};o.h+=e.h;o.v+=e.valor;who.set(k,o)}));
    const list=[...who.values()];
    if(list.length){section("Horas extras da semana");table(["Funcionário","Função","Adicional","Horas",...(money?["Valor"]:[])],[...list.map(o=>[o.n,o.f,dec(o.p)+"%",dec(o.h),...(money?[brl(o.v)]:[])]),["Total","","",dec(list.reduce((s,o)=>s+o.h,0)),...(money?[brl(list.reduce((s,o)=>s+o.v,0))]:[])]])}
    if(money&&g.length){section("Gastos da semana");table(["Data","Categoria","Descrição","Valor"],[...g.map(x=>[br(x.data),x.cat,x.desc,brl(x.valor)]),["Total","","",brl(g.reduce((s,x)=>s+x.valor,0))]])}
  }

  let missing=0;
  for(const[i,r]of rdos.entries()){
    if(weekly){doc.addPage();y=TOP;font(14,true,NAVY);doc.text(txt(`${new Date(r.data+"T12:00").toLocaleDateString("pt-BR",{weekday:"long"})}, ${br(r.data)}`).replace(/^./,c=>c.toUpperCase()),C,y+4,{align:"center"});y+=9}
    boxes([["Efetivo total",String(count(r))],["Clima manhã",r.manha||"-"],["Clima tarde",r.tarde||"-"],["Horas extras",dec(heHours(r))+" h"]]);
    if((r.pres||[]).length){
      section(`Lista de presença - Presentes: ${presCount(r.pres,"P")} | Faltas: ${presCount(r.pres,"F")} | Atestados: ${presCount(r.pres,"A")}`);
      table(["Nome","Função","Situação"],[...r.pres].sort((a,b)=>"PFA".indexOf(a.st||"-")-"PFA".indexOf(b.st||"-")||a.nome.localeCompare(b.nome)).map(p=>[p.nome,p.funcao,ST[p.st]]),{columnStyles:{0:{cellWidth:90},1:{cellWidth:56},2:{cellWidth:40}}});
    }
    section("Efetivo por função");
    const ef=r.efetivo.filter(e=>e.q>0);
    table(["Função","Quantidade"],ef.length?[...ef.map(e=>[e.f,e.q]),["Total",count(r)]]:[["Sem efetivo informado","0"]],{columnStyles:{0:{cellWidth:93},1:{cellWidth:93}}});
    section("Atividades executadas");
    const at=r.ativ.filter(a=>a.d.trim());
    table(["Item","Descrição","Situação"],at.length?at.map((a,n)=>[n+1,a.d,a.s]):[["-","Nenhuma atividade informada","-"]],{columnStyles:{0:{cellWidth:16},1:{cellWidth:132},2:{cellWidth:38}}});
    section("Ocorrências");
    const oc=r.ocor.filter(a=>a.d.trim());
    table(["Tipo","Descrição"],oc.length?oc.map(a=>[a.t,a.d]):[["-","Sem ocorrências"]],{columnStyles:{0:{cellWidth:48},1:{cellWidth:138}}});
    if((r.he||[]).length){section("Horas extras - "+(r.tipoDia||""));table(["Funcionário","Função","Adicional","Horas",...(money?["Valor"]:[])],[...r.he.map(e=>[e.nome,e.funcao,dec(e.pct)+"%",dec(e.h),...(money?[brl(e.valor)]:[])]),["Total","","",dec(heHours(r)),...(money?[brl(heTotal(r))]:[])]])}
    const photos=[];
    for(const p of r.fotos){let src=null;try{src=await photoData(p)}catch{}if(src)photos.push({src,leg:p.leg});else missing++}
    for(let n=0;n<photos.length;n+=2){
      const pair=photos.slice(n,n+2),bw=91,bh=78;
      if(n===0)section("Registro fotográfico",bh+14);else need(bh+4);
      let x=pair.length===1?C-bw/2:M;
      pair.forEach((p,j)=>{
        doc.setDrawColor(...EDGE);doc.setFillColor(...SOFT);doc.roundedRect(x,y,bw,bh,2,2,"FD");
        const pr=doc.getImageProperties(p.src),k=Math.min((bw-4)/pr.width,62/pr.height),iw=pr.width*k,ih=pr.height*k;
        doc.addImage(p.src,"JPEG",x+(bw-iw)/2,y+2+(62-ih)/2,iw,ih);
        font(8,false,INK);doc.text(doc.splitTextToSize(txt(`Foto ${n+j+1} - ${p.leg||"sem legenda"}`),bw-6).slice(0,2),x+bw/2,y+69,{align:"center"});
        x+=bw+4;
      });
      y+=bh+4;
    }
  }

  need(34);y+=20;
  const resp=[...new Set(rdos.map(r=>r.resp).filter(Boolean))];
  doc.setDrawColor(...GREY);doc.line(20,y,92,y);doc.line(118,y,190,y);
  font(9,true);doc.text(txt(resp.length===1?resp[0]:" "),56,y+5,{align:"center"});
  font(8,false,GREY);doc.text("Responsável pela obra",56,y+10,{align:"center"});doc.text("Fiscalização / Cliente",154,y+10,{align:"center"});

  const n=doc.getNumberOfPages(),now=new Date().toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
  for(let i=1;i<=n;i++){
    doc.setPage(i);
    doc.setFillColor(...NAVY);doc.rect(0,0,210,28,"F");doc.setFillColor(...YELLOW);doc.rect(0,28,210,1.5,"F");
    doc.addImage(LOGO,"PNG",M,4,48,19.8,"logo");
    font(14,true,[255,255,255]);doc.text(title.toUpperCase(),198,13,{align:"right"});
    font(9.5,false,[255,235,0]);doc.text(period,198,20,{align:"right"});
    doc.setDrawColor(...EDGE);doc.line(M,284,198,284);
    font(8,false,GREY);doc.text("AC Construção Civil",M,290);doc.text("Emitido em "+now,C,290,{align:"center"});doc.text(`Página ${i} de ${n}`,198,290,{align:"right"});
  }
  return{doc,missing};
}
async function exportPdf(btn,weekly){
  if(!window.jspdf){toast("O gerador de PDF não carregou. Verifique a internet e reabra o app.");return}
  if(!cur.obra){toast("Cadastre uma obra primeiro.");return}
  const rdos=weekly?weekRdos():saved()?[saved()]:[];
  if(!rdos.length){toast(weekly?"Não há relatórios salvos nessa semana.":"Salve o relatório antes de gerar o PDF.");return}
  if(!weekly&&drafts[key()]){toast("Salve as alterações antes de gerar o PDF.");return}
  btn.disabled=true;toast("Gerando PDF…");
  try{
    const[a,b]=week();
    const{doc,missing}=await buildPdf(rdos,weekly?"Relatório semanal de obra":"Relatório diário de obra",weekly?`${br(a)} a ${br(b)}`:br(cur.data),weekly);
    const slug=obraNome(cur.obra).normalize("NFD").replace(/[^\w ]/g,"").trim().replace(/ +/g,"-")||"obra";
    const filename=`RDO_${weekly?"semana_"+a:cur.data}_${slug}.pdf`;
    if(await saveFile(filename,doc.output("blob")))toast(missing?`PDF gerado, mas ${missing} foto(s) não carregaram.`:"PDF gerado");
  }catch(e){toast("Não foi possível gerar o PDF neste aparelho.")}
  btn.disabled=false;
}

/* ---------- equipe ---------- */
function empForm(p){
  openForm(p?"Editar funcionário":"Novo funcionário",
  `<label>Nome<input name="nome" maxlength="80" value="${esc(p?.nome)}"></label>
   <label>Função<input name="funcao" list="funcs" maxlength="40" value="${esc(p?.funcao)}"></label><datalist id="funcs">${opts(FUNCOES)}</datalist>
   <div class="row"><label>Pagamento<select name="tipo">${opts(["Mensal","Diária"],p?.tipo)}</select></label><label>Salário ou diária (R$)<input name="valor" inputmode="decimal" value="${p?esc(String(p.valor).replace(".",",")):""}"></label></div>
   <p class="hint" id="f-hora"></p>
   <label>Obra<select name="obra">${opts([["","Sem obra fixa"],...obrasSorted().map(o=>[o.id,o.nome])],p?.obra)}</select></label>
   <div class="row"><label>Admissão<input type="date" name="adm" value="${esc(p?.adm)}"></label><label>Situação<select name="ativo">${opts([["1","Ativo"],["0","Inativo"]],p&&!p.ativo?"0":"1")}</select></label></div>`,
  async v=>{const valor=parseMoney(v("valor"));if(!v("nome")||!v("funcao"))return"Informe nome e função.";if(isNaN(valor))return"Informe o valor, por exemplo 2.150,00.";
    if(!await write(()=>store.set("equipe",p?.id||uid(),{nome:v("nome"),funcao:v("funcao"),tipo:v("tipo"),valor,obra:v("obra"),adm:v("adm"),ativo:v("ativo")==="1"}),"Funcionário salvo"))return"Não foi salvo."},
  p&&(async()=>{if(!await write(()=>store.del("equipe",p.id),"Funcionário excluído"))return"Não foi excluído."}));
  const f=$("dlg-form"),show=()=>{const v=parseMoney(f.elements.valor.value);if(isNaN(v)){$("f-hora").textContent="";return}const h=hourRate({tipo:f.elements.tipo.value,valor:v});$("f-hora").textContent=`Hora normal ${brl(h)} · extra ${dec(cfg().pct)}% ${brl(h*(1+cfg().pct/100))} · extra 100% ${brl(h*2)}`};
  f.oninput=show;show();
}
const tile=(l,v,big)=>`<div class="tile${big?" big":""}"><small>${esc(l)}</small><strong>${esc(v)}</strong></div>`;
function renderTeam(){
  const q=$("emp-q").value.toLowerCase(),ativos=data.equipe.filter(p=>p.ativo);
  $("emp-tiles").innerHTML=tile("Ativos",ativos.length)+tile("Folha mensal fixa",brl(ativos.filter(p=>p.tipo!=="Diária").reduce((s,p)=>s+p.valor,0)));
  const list=data.equipe.filter(p=>(p.nome+" "+p.funcao).toLowerCase().includes(q)).sort((a,b)=>b.ativo-a.ativo||a.nome.localeCompare(b.nome));
  $("emp-list").innerHTML=list.length?list.map(p=>`<button class="entry" data-emp="${esc(p.id)}"><span><b>${esc(p.nome)}</b><small>${esc(p.funcao)} · ${esc(p.obra?obraNome(p.obra):"Sem obra fixa")}${p.ativo?"":" · Inativo"}</small></span><span class="val">${brl(p.valor)}<small>${p.tipo==="Diária"?" /dia":" /mês"}</small><small style="display:block">hora ${brl(hourRate(p))}</small></span></button>`).join(""):'<p class="hint">Nenhum funcionário encontrado. Use o botão Cadastrar funcionário.</p>';
}

/* ---------- gastos e painel ---------- */
function gastoForm(g){
  openForm(g?"Editar gasto":"Novo gasto",
  `<div class="row"><label>Data<input type="date" name="data" value="${esc(g?.data||today)}"></label><label>Valor (R$)<input name="valor" inputmode="decimal" value="${g?esc(String(g.valor).replace(".",",")):""}"></label></div>
   <label>Categoria<select name="cat">${opts(CATS,g?.cat)}</select></label>
   <label>Descrição<input name="desc" maxlength="140" value="${esc(g?.desc)}"></label>
   <label>Obra<select name="obra">${opts([["","Sem obra (escritório)"],...obrasSorted().map(o=>[o.id,o.nome])],g?g.obra:cur.obra)}</select></label>
   <label>Fornecedor / nota<input name="forn" maxlength="100" value="${esc(g?.forn)}"></label>`,
  async v=>{const valor=parseMoney(v("valor"));if(!v("data")||!v("desc"))return"Informe data e descrição.";if(!(valor>0))return"Informe um valor maior que zero.";
    if(!await write(()=>store.set("gastos",g?.id||uid(),{data:v("data"),valor,cat:v("cat"),desc:v("desc"),obra:v("obra"),forn:v("forn")}),"Gasto salvo"))return"Não foi salvo.";$("g-mes").value=v("data").slice(0,7);renderExpenses()},
  g&&(async()=>{if(!await write(()=>store.del("gastos",g.id),"Gasto excluído"))return"Não foi excluído."}));
}
const sum=a=>a.reduce((s,g)=>s+g.valor,0);
const gastosDe=(mes,obra)=>data.gastos.filter(g=>g.data.startsWith(mes)&&(!obra||g.obra===obra));
function renderExpenses(){
  if(fMode==="r"){
    const mes=$("g-mes").value,obra=$("g-obra").value;
    const list=data.receitas.filter(x=>x.data.startsWith(mes)&&(!obra||x.obra===obra)).sort((a,b)=>b.data.localeCompare(a.data));
    $("g-total").textContent=`${list.length} receita(s), total de ${brl(sum(list))}`;
    $("g-list").innerHTML=list.length?list.map(x=>`<button class="entry" data-rc="${esc(x.id)}"><span><b>${esc(x.desc)}</b><small>${esc(br(x.data))} · ${esc(obraNome(x.obra))}${x.cli?" · "+esc(x.cli):""}${x.doc?" · NF "+esc(x.doc):""}</small></span><span class="val pos">${brl(x.valor)}</span></button>`).join(""):'<p class="hint">Nenhuma receita neste filtro. Toque em Lançar receita para registrar uma medição ou faturamento.</p>';
    return;
  }
  const list=gastosDe($("g-mes").value,$("g-obra").value).sort((a,b)=>b.data.localeCompare(a.data));
  $("g-total").textContent=`${list.length} lançamento(s), total de ${brl(sum(list))}`;
  $("g-list").innerHTML=list.length?list.map(g=>`<button class="entry" data-g="${esc(g.id)}"><span><b>${esc(g.desc)}</b><small>${esc(br(g.data))} · ${esc(g.cat)} · ${esc(g.obra?obraNome(g.obra):"Escritório")}</small></span><span class="val">${brl(g.valor)}</span></button>`).join(""):'<p class="hint">Nenhum gasto neste filtro.</p>';
}
function bars(el,entries){
  entries=entries.filter(e=>e[1]>0).sort((a,b)=>b[1]-a[1]);const max=entries[0]?.[1]||1;
  $(el).innerHTML=entries.length?entries.map(([l,v])=>`<div class="hbar"><span>${esc(l)}</span><span>${brl(v)}</span><i style="width:${Math.max(2,v/max*100)}%"></i></div>`).join(""):'<p class="hint">Sem valores para mostrar neste filtro.</p>';
}
const group=(a,k,v)=>{const m=new Map();a.forEach(x=>m.set(k(x),(m.get(k(x))||0)+v(x)));return[...m]};
let fMode="g",pMode="dash",dPer="m";
function setFMode(m){fMode=m;document.querySelectorAll("[data-fm]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.fm===m));$("g-new").hidden=m!=="g";$("rc-new").hidden=m!=="r";renderExpenses()}
function receitaForm(x){
  openForm(x?"Editar receita":"Nova receita (medição)",
  `<div class="row"><label>Data<input type="date" name="data" value="${esc(x?.data||today)}"></label><label>Valor (R$)<input name="valor" inputmode="decimal" value="${x?esc(String(x.valor).replace(".",",")):""}"></label></div>
   <label>Obra<select name="obra">${opts([["","Selecione a obra"],...obrasSorted().map(o=>[o.id,o.nome])],x?x.obra:cur.obra)}</select></label>
   <label>Descrição<input name="desc" maxlength="140" placeholder="Ex.: Medição nº 3" value="${esc(x?.desc)}"></label>
   <label>Cliente<input name="cli" maxlength="100" value="${esc(x?.cli)}"></label>
   <label>Nota fiscal ou documento<input name="doc" maxlength="60" value="${esc(x?.doc)}"></label>
   <p class="hint">A receita entra no DRE no mês da data informada.</p>`,
  async v=>{const valor=parseMoney(v("valor"));if(!v("data")||!v("desc"))return"Informe data e descrição.";if(!v("obra"))return"Escolha a obra desta receita.";if(!(valor>0))return"Informe um valor maior que zero.";
    if(!await write(()=>store.set("receitas",x?.id||uid(),{data:v("data"),valor,obra:v("obra"),desc:v("desc"),cli:v("cli"),doc:v("doc")}),"Receita salva"))return"Não foi salva.";
    $("g-mes").value=v("data").slice(0,7);renderExpenses()},
  x&&(async()=>{if(!await write(()=>store.del("receitas",x.id),"Receita excluída"))return"Não foi excluída."}));
}

/* ---------- cálculo do resultado ---------- */
const r2=n=>Math.round((Number(n)||0)*100)/100;
const money=n=>Math.abs(n).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const fv=v=>v==null?"":Math.abs(v)<.005?"-":v<0?"("+money(v)+")":money(v);
const fp=v=>v==null||!isFinite(v)?"-":v.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})+"%";
const abbr=v=>{const a=Math.abs(v);return(v<0?"-":"")+(a>=1e6?(a/1e6).toFixed(1).replace(".",",")+" mi":a>=1000?(a/1000).toFixed(1).replace(".",",")+" mil":String(Math.round(a)))};
const cap=t=>t?t[0].toUpperCase()+t.slice(1):t;
const monthName=(m,o)=>new Date(m+"-01T12:00").toLocaleDateString("pt-BR",o);
const vals=o=>Object.values(o).reduce((s,v)=>s+v,0);
const catTipo=c=>(cfg().catTipo||{})[c]||(["Taxas e licenças","Outros"].includes(c)?"D":"C");
function calcMonth(m,obra){
  const c=cfg(),inM=d=>String(d).startsWith(m),ok=o=>!obra||o===obra;
  const rec=r2(sum(data.receitas.filter(x=>inM(x.data)&&ok(x.obra))));
  const ded=r2(rec*(Number(c.imp)||0)/100);
  const rd=data.rdos.filter(x=>inM(x.data)&&ok(x.obra));
  const eq=new Map(data.equipe.map(p=>[p.id,p]));
  let sal=0,adm=0;const byFunc={};
  const addF=(p,v)=>{sal+=v;byFunc[p.funcao]=(byFunc[p.funcao]||0)+v};
  rd.forEach(x=>(x.pres||[]).forEach(q=>{const p=q.st==="P"&&eq.get(q.pid);if(p&&p.tipo==="Diária")addF(p,p.valor)}));
  if(m<=today.slice(0,7))data.equipe.filter(p=>p.ativo&&p.tipo!=="Diária"&&m>=(p.adm?p.adm.slice(0,7):firstM())).forEach(p=>{if(p.obra){if(ok(p.obra))addF(p,p.valor)}else if(!obra)adm+=p.valor});
  const he=r2(rd.reduce((t,x)=>t+heTotal(x),0)),pe=(Number(c.enc)||0)/100;
  const catC={},catD={};
  data.gastos.filter(g=>inM(g.data)&&ok(g.obra)).forEach(g=>{const o=(catTipo(g.cat)==="D"||!g.obra)?catD:catC;o[g.cat]=r2((o[g.cat]||0)+g.valor)});
  return{rec,ded,sal:r2(sal),he,enc:r2((sal+he)*pe),catC,catD,adm:r2(adm*(1+pe)),byFunc};
}
const firstM=()=>[...data.rdos,...data.gastos,...data.receitas].map(x=>x.data.slice(0,7)).sort()[0]||today.slice(0,7);
const costOf=c=>r2(c.sal+c.he+c.enc+vals(c.catC));
const despOf=c=>r2(c.adm+vals(c.catD));
function dreMatrix(months,obra){
  const cs=months.map(m=>calcMonth(m,obra)),col=f=>cs.map(f),rows=[];
  const tot=a=>r2(a.reduce((t,v)=>t+v,0));
  const add=(label,kind,v,key)=>rows.push({label,kind,key,vals:v.map(r2),tot:tot(v)});
  const keys=k=>[...new Set(cs.flatMap(c=>Object.keys(c[k])))].sort((a,b)=>CATS.indexOf(a)-CATS.indexOf(b));
  const rec=col(c=>c.rec),ded=col(c=>c.ded),liq=rec.map((v,i)=>v-ded[i]),liqTot=tot(liq);
  const pct=(label,num)=>rows.push({label,kind:"p",vals:num.map((v,i)=>liq[i]?v/liq[i]*100:null),tot:liqTot?tot(num)/liqTot*100:null});
  add("Receita bruta (medições e faturamento)","n",rec,"rec");
  add("(-) Impostos sobre faturamento","n",ded.map(v=>-v));
  add("= Receita líquida","s",liq,"liq");
  rows.push({label:"CUSTOS DIRETOS DA OBRA",kind:"h"});
  const cost=[],ln=(label,v)=>{add(label,"l",v.map(x=>-x));cost.push(v)};
  ln("Mão de obra própria (salários e diárias)",col(c=>c.sal));
  ln("Horas extras",col(c=>c.he));
  ln("Encargos sobre a folha",col(c=>c.enc));
  keys("catC").forEach(k=>ln(k,col(c=>c.catC[k]||0)));
  const custo=months.map((_,i)=>cost.reduce((t,a)=>t+a[i],0));
  add("(-) Total dos custos diretos","s",custo.map(v=>-v),"custo");
  const bruto=liq.map((v,i)=>v-custo[i]);
  add("= Lucro bruto","s",bruto);pct("Margem bruta",bruto);
  rows.push({label:"DESPESAS OPERACIONAIS",kind:"h"});
  const desp=[],dl=(label,v)=>{add(label,"l",v.map(x=>-x));desp.push(v)};
  if(cs.some(c=>c.adm))dl("Equipe sem obra fixa (inclui encargos)",col(c=>c.adm));
  keys("catD").forEach(k=>dl(k,col(c=>c.catD[k]||0)));
  const despT=months.map((_,i)=>desp.reduce((t,a)=>t+a[i],0));
  add("(-) Total das despesas operacionais","s",despT.map(v=>-v),"desp");
  const res=bruto.map((v,i)=>v-despT[i]);
  add("= RESULTADO DO PERÍODO","r",res,"res");pct("Margem do resultado",res);
  return{rows,liqTot,months};
}
function dreState(){
  const mes=$("p-mes").value||today.slice(0,7),y=mes.slice(0,4);
  return{per:dPer,mes,y,obra:$("p-obra").value,months:dPer==="a"?Array.from({length:12},(_,i)=>`${y}-${String(i+1).padStart(2,"0")}`):[mes]};
}
const perLabel=st=>st.per==="a"?"Ano de "+st.y:cap(monthName(st.mes,{month:"long",year:"numeric"}));
const mShort=m=>monthName(m,{month:"short"}).replace(".","");

/* ---------- dashboard ---------- */
function renderDash(){
  document.querySelectorAll("[data-pm]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.pm===pMode));
  $("p-dash").hidden=pMode!=="dash";$("p-dre").hidden=pMode!=="dre";
  if(pMode==="dre"){renderDre();return}
  const mes=$("p-mes").value||today.slice(0,7),obra=$("p-obra").value;
  const c=calcMonth(mes,obra),liq=r2(c.rec-c.ded),custo=costOf(c),desp=despOf(c),res=r2(liq-custo-desp);
  $("p-norec").hidden=c.rec>0;
  $("p-tiles").innerHTML=`<div class="tile big"><small>Resultado do mês</small><strong${res<0?' style="color:#ff8a80"':""}>${brl(res)}</strong></div>`+tile("Receita líquida",brl(liq))+tile("Custos diretos",brl(custo))+tile("Despesas operacionais",brl(desp))+tile("Margem do resultado",liq?fp(res/liq*100):"-");
  const[y,m]=mes.split("-").map(Number);
  const ms=[5,4,3,2,1,0].map(i=>{const k=iso(new Date(y,m-1-i,1,12)).slice(0,7),x=calcMonth(k,obra),l=r2(x.rec-x.ded),t=r2(costOf(x)+despOf(x));return{k,l,t,r:r2(l-t)}});
  const mx=Math.max(1,...ms.flatMap(x=>[x.l,x.t]));
  $("p-chart").innerHTML='<div class="mch">'+ms.map(x=>`<div class="mc" title="${esc(`${cap(monthName(x.k,{month:"long",year:"numeric"}))}: receita ${brl(x.l)}, custos e despesas ${brl(x.t)}, resultado ${brl(x.r)}`)}"><div class="bb"><i style="height:${Math.max(2,x.l/mx*120)}px;background:var(--bar)"></i><i style="height:${Math.max(2,x.t/mx*120)}px;background:var(--yellow)"></i></div><b class="${x.r<0?"neg":"pos"}">${abbr(x.r)}</b><span>${esc(mShort(x.k))}</span></div>`).join("")+"</div>";
  $("p-byobra").parentNode.hidden=!!obra;
  if(!obra){
    const all=calcMonth(mes,""),items=obrasSorted().map(o=>{const x=calcMonth(mes,o.id),l=r2(x.rec-x.ded),t=r2(costOf(x)+despOf(x));return{n:o.nome,l,t,r:r2(l-t),any:x.rec||t}}).filter(x=>x.any);
    const adm=r2(costOf(all)+despOf(all)-items.reduce((t,x)=>t+x.t,0));
    if(Math.abs(adm)>=.01)items.push({n:"Administrativo (sem obra)",l:0,t:adm,r:-adm});
    $("p-byobra").innerHTML=items.length?items.map(x=>`<div class="line"><span><b>${esc(x.n)}</b><br><small class="hint">Receita líquida ${brl(x.l)} · Custos e despesas ${brl(x.t)}</small></span><span class="res ${x.r<0?"neg":"pos"}">${brl(x.r)}<br><small class="hint">${x.l?"margem "+fp(x.r/x.l*100):"sem receita"}</small></span></div>`).join(""):'<p class="hint">Sem movimento neste mês.</p>';
  }
  const rd=data.rdos.filter(x=>x.data.startsWith(mes)&&(!obra||x.obra===obra));
  const bad=["Chuva","Impraticável"];
  $("p-ops").innerHTML=tile("Dias com relatório",new Set(rd.map(x=>x.data)).size)+tile("Pessoas-dia",rd.reduce((t,x)=>t+headcount(x),0))+tile("Faltas / atestados",rd.reduce((t,x)=>t+presCount(x.pres,"F"),0)+" / "+rd.reduce((t,x)=>t+presCount(x.pres,"A"),0))+tile("Horas extras",dec(rd.reduce((t,x)=>t+heHours(x),0))+" h")+tile("Dias de chuva ou impraticável",new Set(rd.filter(x=>bad.includes(x.manha)||bad.includes(x.tarde)).map(x=>x.data)).size)+tile("Ocorrências",rd.reduce((t,x)=>t+x.ocor.length,0));
  const byEmp=new Map();rd.flatMap(x=>x.he||[]).forEach(e=>{const o=byEmp.get(e.pid)||{n:e.nome,h:0,v:0};o.h+=e.h;o.v+=e.valor;byEmp.set(e.pid,o)});
  bars("p-he",[...byEmp.values()].map(o=>[`${o.n} (${dec(o.h)} h)`,o.v]));
  const freq=new Map();rd.forEach(x=>(x.pres||[]).forEach(p=>{if(!p.st)return;const o=freq.get(p.pid)||{n:p.nome,f:p.funcao,P:0,F:0,A:0};o[p.st]++;freq.set(p.pid,o)}));
  $("p-freq").innerHTML=freq.size?[...freq.values()].sort((a,b)=>b.F-a.F||a.n.localeCompare(b.n)).map(o=>`<div class="line"><span><b>${esc(o.n)}</b><br><small class="hint">${esc(o.f)}</small></span><span>${o.P} presença(s)<br><small class="hint">${o.F} falta(s) · ${o.A} atestado(s)</small></span></div>`).join(""):'<p class="hint">Marque a presença no Diário para ver a frequência.</p>';
  bars("p-cat",group(gastosDe(mes,obra),x=>x.cat,x=>x.valor));
  bars("p-func",Object.entries(c.byFunc));
}

/* ---------- DRE na tela ---------- */
function renderDreRules(){
  const c=cfg();
  for(const[id,v]of[["c-imp",c.imp],["c-enc",c.enc]])if(document.activeElement!==$(id))$(id).value=String(v).replace(".",",");
  if(!$("c-cats").contains(document.activeElement))$("c-cats").innerHTML=CATS.map((k,i)=>`<label class="catsel"><span>${esc(k)}</span><select data-cat="${i}" aria-label="Tipo de ${esc(k)}">${opts([["C","Custo direto"],["D","Despesa"]],catTipo(k))}</select></label>`).join("");
}
function renderDre(){
  const st=dreState(),mx=dreMatrix(st.months,st.obra),year=st.per==="a";
  document.querySelectorAll("[data-dp]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.dp===dPer));
  $("d-info").textContent=`${perLabel(st)} · ${st.obra?obraNome(st.obra):"Todas as obras"} · valores pela data de cada lançamento`;
  $("d-norec").hidden=mx.rows[0].tot>0;
  const row=x=>{
    if(x.kind==="h")return`<tr class="h"><td colspan="3">${esc(x.label)}</td></tr>`;
    const p=x.kind==="p",av=!p&&["l","s","r"].includes(x.kind)&&mx.liqTot?fp(x.tot/mx.liqTot*100):"";
    const cls=!p&&x.tot<0?"neg":x.kind==="r"&&x.tot>0?"pos":"";
    return`<tr class="${x.kind}"><td>${esc(x.label)}</td><td class="${cls}">${p?fp(x.tot):fv(x.tot)}</td><td>${av}</td></tr>`;
  };
  $("d-table").innerHTML=`<thead><tr><th>Descrição</th><th>${year?"Ano (R$)":"Valor (R$)"}</th><th>% rec. líq.</th></tr></thead><tbody>${mx.rows.map(row).join("")}</tbody>`;
  $("d-monthly").hidden=!year;
  if(year){
    const pick=["liq","custo","desp","res"].map(k=>mx.rows.find(x=>x.key===k)),nm={liq:"Receita líquida",custo:"Custos diretos",desp:"Despesas",res:"Resultado"};
    $("d-mtable").innerHTML=`<thead><tr><th>R$</th>${mx.months.map(m=>`<th>${esc(mShort(m))}</th>`).join("")}<th>Ano</th></tr></thead><tbody>${pick.map(x=>`<tr class="${x.kind==="r"?"r":"l"}"><td>${nm[x.key]}</td>${[...x.vals,x.tot].map(v=>`<td class="${v<0?"neg":""}">${fv(v)}</td>`).join("")}</tr>`).join("")}</tbody>`;
  }
}

/* ---------- DRE: PDF e planilha ---------- */
function buildDrePdf(st,mx){
  const year=st.per==="a",doc=new window.jspdf.jsPDF({unit:"mm",format:"a4",orientation:year?"landscape":"portrait"});
  const PW=doc.internal.pageSize.getWidth(),PH=doc.internal.pageSize.getHeight(),M=12,W=PW-2*M,C=PW/2,TOP=36;
  const NAVY=[20,19,70],YELLOW=[245,200,20],INK=[30,32,48],GREY=[110,115,132],EDGE=[208,211,222],SOFT=[243,244,248],RED=[176,42,28];
  const font=(size,bold,color=INK)=>{doc.setFont("helvetica",bold?"bold":"normal");doc.setFontSize(size);doc.setTextColor(...color)};
  const labels=mx.months.map(mShort),kinds=mx.rows.map(x=>x.kind),by=k=>mx.rows.find(x=>x.key===k);
  const liq=by("liq").tot,res=by("res").tot,custo=-by("custo").tot-by("desp").tot;
  const per=perLabel(st),obraTxt=st.obra?obraNome(st.obra):"Todas as obras";
  let y=TOP;
  doc.autoTable({startY:y,head:[["Empresa","Obra","Período","Critério"]],body:[["AC Construção Civil",obraTxt,per,"Competência (gerencial)"].map(txt)],theme:"grid",margin:{left:M,right:M,top:TOP,bottom:18},
    styles:{fontSize:9,cellPadding:2.2,halign:"center",lineColor:EDGE,lineWidth:.2,textColor:INK},headStyles:{fillColor:[228,230,240],textColor:NAVY,fontStyle:"bold"}});
  y=doc.lastAutoTable.finalY+5;
  const boxes=[["Receita líquida",money(liq)],["Custos e despesas",money(custo)],["Resultado",(res<0?"-":"")+money(res)],["Margem",liq?fp(res/liq*100):"-"]],g=3,bw=(W-g*3)/4;
  boxes.forEach(([l,v],i)=>{const x=M+i*(bw+g);doc.setFillColor(...SOFT);doc.setDrawColor(...EDGE);doc.roundedRect(x,y,bw,16,2,2,"FD");font(7.5,false,GREY);doc.text(txt(l).toUpperCase(),x+bw/2,y+5,{align:"center"});font(13,true,i===2&&res<0?RED:NAVY);doc.text(txt(v),x+bw/2,y+12,{align:"center"})});
  y+=21;
  const cell=(x,v)=>x.kind==="p"?fp(v):fv(v);
  const body=mx.rows.map(x=>{
    if(x.kind==="h")return[x.label,...Array((year?13:1)+1).fill("")];
    const av=["l","s","r"].includes(x.kind)&&mx.liqTot?fp(x.tot/mx.liqTot*100):"";
    return[x.label,...(year?x.vals.map(v=>cell(x,v)):[]),cell(x,x.tot),x.kind==="p"?"":av];
  });
  const head=year?["Descrição",...labels,"Total (R$)","%"]:["Descrição","Valor (R$)","% s/ rec. líquida"];
  const colStyles=year?{0:{cellWidth:46},13:{cellWidth:19},14:{cellWidth:11}}:{0:{cellWidth:100},1:{cellWidth:46},2:{cellWidth:40}};
  if(year)for(let i=1;i<=12;i++)colStyles[i]={cellWidth:16};
  doc.autoTable({startY:y,head:[head],body:body.map(r=>r.map(txt)),theme:"grid",margin:{left:M,right:M,top:TOP,bottom:18},columnStyles:colStyles,
    styles:{font:"helvetica",fontSize:year?6.6:9,cellPadding:year?1.3:1.9,lineColor:EDGE,lineWidth:.2,textColor:INK,overflow:"linebreak",valign:"middle"},
    headStyles:{fillColor:NAVY,textColor:[255,255,255],halign:"center",fontStyle:"bold"},
    didParseCell:d=>{
      const s=d.cell.styles;
      if(d.section==="head"){if(d.column.index===0)s.halign="left";return}
      const k=kinds[d.row.index];
      if(d.column.index>0)s.halign="right";
      if(k==="h"){s.fillColor=[228,230,240];s.fontStyle="bold";s.textColor=NAVY}
      else if(k==="s"){s.fontStyle="bold";s.fillColor=SOFT}
      else if(k==="r"){s.fontStyle="bold";s.fillColor=[255,244,196];s.textColor=NAVY}
      else if(k==="p"){s.fontStyle="italic";s.textColor=GREY}
      else if(k==="l"&&d.column.index===0)s.cellPadding={left:year?4:7,top:s.cellPadding,bottom:s.cellPadding,right:2};
      if(d.column.index>0&&String(d.cell.raw).startsWith("("))s.textColor=RED;
    }});
  y=doc.lastAutoTable.finalY+6;
  const c=cfg(),notes=[
    "Premissas e critérios",
    "Resultado gerencial por competência (data de cada lançamento), antes de IRPJ e CSLL.",
    `Impostos sobre faturamento: ${fp(Number(c.imp)||0)} da receita bruta. Encargos sobre a folha: ${fp(Number(c.enc)||0)} sobre salários e horas extras.`,
    "Mão de obra própria: salário do mês cheio dos mensalistas ativos vinculados à obra, mais a diária dos diaristas pelos dias com presença registrada no diário de obra.",
    "Horas extras: as dos relatórios diários salvos (50% em dia útil, 100% em sábado, domingo e feriado). Gastos sem obra e de categoria Despesa entram nas despesas operacionais."
  ];
  font(8,false,GREY);const lines=notes.slice(1).flatMap(t=>doc.splitTextToSize(txt(t),W-4));
  if(y+8+lines.length*3.6>PH-18){doc.addPage();y=TOP}
  font(8.5,true,NAVY);doc.text(txt(notes[0]),M,y);y+=4.5;font(8,false,GREY);doc.text(lines,M,y);y+=lines.length*3.6+14;
  if(y+12>PH-18){doc.addPage();y=TOP+10}
  doc.setDrawColor(...GREY);doc.line(M+8,y,C-12,y);doc.line(C+12,y,PW-M-8,y);font(8,false,GREY);doc.text("Responsável financeiro",(M+8+C-12)/2,y+4.5,{align:"center"});doc.text("Diretoria",(C+12+PW-M-8)/2,y+4.5,{align:"center"});
  const n=doc.getNumberOfPages(),now=new Date().toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});
  for(let i=1;i<=n;i++){
    doc.setPage(i);doc.setFillColor(...NAVY);doc.rect(0,0,PW,28,"F");doc.setFillColor(...YELLOW);doc.rect(0,28,PW,1.5,"F");
    doc.addImage(LOGO,"PNG",M,4,48,19.8,"logo");
    font(14,true,[255,255,255]);doc.text("DRE - DEMONSTRATIVO DE RESULTADO",PW-M,13,{align:"right"});font(9.5,false,[255,235,0]);doc.text(txt(per),PW-M,20,{align:"right"});
    doc.setDrawColor(...EDGE);doc.line(M,PH-13,PW-M,PH-13);font(8,false,GREY);doc.text("AC Construção Civil",M,PH-7);doc.text("Emitido em "+now,C,PH-7,{align:"center"});doc.text(`Página ${i} de ${n}`,PW-M,PH-7,{align:"right"});
  }
  return doc;
}
async function exportDre(btn,fmt){
  const st=dreState(),mx=dreMatrix(st.months,st.obra),year=st.per==="a";
  const slug=(st.obra?obraNome(st.obra):"todas-as-obras").normalize("NFD").replace(/[^\w ]/g,"").trim().replace(/ +/g,"-")||"obra";
  const name=`DRE_${year?st.y:st.mes}_${slug}.${fmt}`;
  btn.disabled=true;
  try{
    if(fmt==="pdf"){
      if(!window.jspdf){toast("O gerador de PDF não carregou. Verifique a internet e reabra o app.");return}
      toast("Gerando PDF…");
      if(await saveFile(name,buildDrePdf(st,mx).output("blob")))toast("DRE gerado");
    }else{
      const T=v=>{v=String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return'"'+v.replace(/"/g,'""')+'"'};
      const N=v=>v==null||!isFinite(v)?"":(Math.round(v*100)/100).toFixed(2).replace(".",",");
      const W=v=>/^-?\d+(,\d+)?$/.test(v)?v:T(v);
      const clean=t=>t.replace(/^(\(-\)|=)\s*/,"");
      const out=[["DRE - AC Construção Civil"],["Período",perLabel(st)],["Obra",st.obra?obraNome(st.obra):"Todas as obras"],["Critério","Competência (gerencial), antes de IRPJ e CSLL"],[],
        ["Descrição",...(year?[...mx.months.map(mShort),"Total"]:[mShort(mx.months[0])+" (R$)"]),"% s/ receita líquida"]];
      mx.rows.forEach(x=>{
        if(x.kind==="h")out.push([cap(x.label.toLowerCase())]);
        else out.push([clean(x.label)+(x.kind==="p"?" (%)":""),...(year?[...x.vals,x.tot]:[x.tot]).map(N),["l","s","r"].includes(x.kind)&&mx.liqTot?N(x.tot/mx.liqTot*100):""]);
      });
      const csv="﻿"+out.map(l=>l.map(W).join(";")).join("\r\n");
      if(await saveFile(name,new Blob([csv],{type:"text/csv"})))toast("Planilha gerada");
    }
  }catch(e){toast("Não foi possível gerar o arquivo neste aparelho.")}
  finally{btn.disabled=false}
}

/* ---------- calendário ---------- */
let kMonth=today.slice(0,7),kSel=today;
const kRdos=d=>data.rdos.filter(r=>r.data.startsWith(d)&&(!$("k-obra").value||r.obra===$("k-obra").value));
function renderCal(){
  const[y,m]=kMonth.split("-").map(Number),first=new Date(y,m-1,1,12),days=new Date(y,m,0).getDate();
  const t=first.toLocaleDateString("pt-BR",{month:"long",year:"numeric"});$("k-title").textContent=t[0].toUpperCase()+t.slice(1);
  let html=["DOM","SEG","TER","QUA","QUI","SEX","SÁB"].map(d=>`<div class="chd">${d}</div>`).join("")+"<div></div>".repeat(first.getDay());
  for(let n=1;n<=days;n++){
    const d=kMonth+"-"+String(n).padStart(2,"0"),list=kRdos(d),people=list.reduce((s,r)=>s+headcount(r),0),he=list.reduce((s,r)=>s+heHours(r),0),h=holiday(d);
    const cls=!list.length?"":list.some(r=>r.manha==="Impraticável"||r.tarde==="Impraticável")?"imp":list.some(r=>r.ocor.length)?"oc":"ok";
    const label=`${br(d)}${h?", "+h:""}${list.length?`, ${people} pessoas`:", sem relatório"}${he?", com hora extra":""}`;
    html+=`<button class="cd ${cls}${h||weekday(d)===0?" off":""}${d===today?" today":""}" data-k="${d}" aria-pressed="${d===kSel}" aria-label="${esc(label)}"><span>${n}</span>${he?"<i>HE</i>":""}${list.length?`<em>${people}</em>`:""}</button>`;
  }
  $("k-grid").innerHTML=html;
  const month=kRdos(kMonth),rain=new Set(month.filter(r=>[r.manha,r.tarde].some(c=>c==="Chuva"||c==="Impraticável")).map(r=>r.data)).size;
  $("k-sum").textContent=`${new Set(month.map(r=>r.data)).size} dia(s) registrados · ${month.reduce((s,r)=>s+headcount(r),0)} pessoas-dia · ${rain} com chuva ou impraticável · ${dec(month.reduce((s,r)=>s+heHours(r),0))} h extras (${brl(month.reduce((s,r)=>s+heTotal(r),0))})`;
  renderDay();
}
const line=(a,b)=>`<div class="line"><span>${a}</span><span>${b}</span></div>`;
function renderDay(){
  const box=$("k-day");if(!kSel.startsWith(kMonth)){box.innerHTML="";return}
  const list=kRdos(kSel).sort((a,b)=>obraNome(a.obra).localeCompare(obraNome(b.obra))),g=gastosDe(kSel,$("k-obra").value),h=holiday(kSel);
  const wd=new Date(kSel+"T12:00").toLocaleDateString("pt-BR",{weekday:"long"});
  let html=`<h1>${esc(br(kSel))} <small class="hint">${esc(wd)}${h?" · "+esc(h):""}</small></h1>`;
  const photos=[];
  html+=list.map(r=>{
    const ef=r.efetivo.filter(e=>e.q>0),he=r.he||[];
    return`<div class="card"><h2>${esc(obraNome(r.obra))}</h2><div class="body">
    <div class="facts"><div><small>Efetivo</small><b>${headcount(r)}</b></div><div><small>Manhã</small><b>${esc(r.manha)}</b></div><div><small>Tarde</small><b>${esc(r.tarde)}</b></div></div>
    ${line("Responsável",esc(r.resp||"-"))}
    ${(r.pres||[]).length?["P","F","A",""].map(st=>{const l=r.pres.filter(p=>p.st===st);return l.length?`<h3 class="sec">${{P:"Presentes",F:"Faltaram",A:"Atestado","":"Não marcados"}[st]} (${l.length})</h3>${l.map(p=>line(esc(p.nome),esc(p.funcao))).join("")}`:""}).join(""):'<h3 class="sec">Presença</h3><p class="hint">Nomes não registrados neste dia. Toque em Abrir no diário para marcar.</p>'}
    <h3 class="sec">Efetivo por função</h3>${ef.map(e=>line(esc(e.f),Number(e.q)||0)).join("")||'<p class="hint">Não informado.</p>'}
    <h3 class="sec">Atividades</h3>${r.ativ.map(a=>line(esc(a.d),esc(a.s))).join("")||'<p class="hint">Nenhuma atividade.</p>'}
    <h3 class="sec">Ocorrências</h3>${r.ocor.map(a=>line(esc(a.d),esc(a.t))).join("")||'<p class="hint">Sem ocorrências.</p>'}
    ${he.length?`<h3 class="sec">Horas extras (${esc(r.tipoDia||"")})</h3>${he.map(e=>line(`${esc(e.nome)} · ${dec(e.h)} h a ${dec(e.pct)}%`,brl(e.valor))).join("")}${line("<b>Total</b>",`<b>${brl(heTotal(r))}</b>`)}`:""}
    ${r.fotos.length?`<h3 class="sec">Fotos</h3><div class="thumbs">${r.fotos.map(p=>{photos.push(p);return`<figure><img id="k-img${photos.length-1}" alt="${esc(p.leg||"Foto da obra")}"><figcaption>${esc(p.leg)}</figcaption></figure>`}).join("")}</div>`:""}
    <button data-open="${esc(r.obra)}">Abrir no diário</button></div></div>`}).join("");
  if(!list.length)html+=`<div class="card"><div class="body"><p class="hint">Nenhum relatório salvo neste dia.</p>${data.obras.length?'<button data-open="">Preencher este dia</button>':""}</div></div>`;
  if(g.length)html+=`<div class="card"><h2>Gastos do dia</h2><div class="body">${g.map(x=>line(`${esc(x.desc)} · ${esc(x.obra?obraNome(x.obra):"Escritório")}`,brl(x.valor))).join("")}${line("<b>Total</b>",`<b>${brl(sum(g))}</b>`)}</div></div>`;
  box.innerHTML=html;
  photos.forEach(async(p,i)=>{try{const src=await photoSrc(p),el=$("k-img"+i);if(el&&src)el.src=src}catch{}});
}
function moveMonth(n){const[y,m]=kMonth.split("-").map(Number);kMonth=iso(new Date(y,m-1+n,1,12)).slice(0,7);kSel=kMonth===today.slice(0,7)?today:kMonth+"-01";renderCal()}
function renderRules(){
  const c=cfg();
  for(const[id,v]of[["c-pct",c.pct],["c-div",c.div],["c-hd",c.hd]])if(document.activeElement!==$(id))$(id).value=String(v).replace(".",",");
  $("fer-list").innerHTML=[...c.feriados].sort((a,b)=>a.d.localeCompare(b.d)).map(f=>`<div class="line"><span>${esc(br(f.d))} · ${esc(f.nome)}</span><button class="danger" data-fer="${esc(f.d)}">Remover</button></div>`).join("");
}
function saveCfg(change,msg){const{id,...c}=cfg();return write(()=>store.set("config","geral",{...c,...change}),msg)}

/* ---------- tema ---------- */
const isDark=()=>{const t=document.documentElement.dataset.theme;return t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches};
function themeLabel(){$("theme").innerHTML=isDark()?'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>Modo claro':'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z"/></svg>Modo escuro'}
{const t=ls.get("rdo-tema");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}
themeLabel();
$("theme").onclick=()=>{const t=isDark()?"light":"dark";document.documentElement.dataset.theme=t;ls.set("rdo-tema",t);themeLabel()};
new MutationObserver(themeLabel).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change",themeLabel);
$("hoje").textContent=new Date().toLocaleDateString("pt-BR",{weekday:"short",day:"2-digit",month:"short"});

/* ---------- atalhos ---------- */
$("r-copy").onclick=e=>{
  const last=data.rdos.filter(r=>r.obra===cur.obra&&r.data<cur.data).sort((a,b)=>b.data.localeCompare(a.data))[0];
  if(!last){toast("Não há relatório anterior desta obra.");return}
  form.efetivo=clone(last.efetivo);
  form.ativ=clone(last.ativ.filter(a=>a.s!=="Concluída"));if(!form.ativ.length)form.ativ=[{d:"",s:SIT[0]}];
  dirty();renderForm();toast("Copiado de "+br(last.data)+". Confira antes de salvar.");
};
$("p-csv").onclick=async()=>{
  const mes=$("p-mes").value||today.slice(0,7),obra=$("p-obra").value;
  const rows=data.rdos.filter(r=>r.data.startsWith(mes)&&(!obra||r.obra===obra)).sort((a,b)=>a.data.localeCompare(b.data)).flatMap(r=>(r.he||[]).map(e=>[br(r.data),r.tipoDia||"",obraNome(r.obra),e.nome,e.funcao,dec(e.h),dec(e.pct)+"%",e.vh.toFixed(2).replace(".",","),e.valor.toFixed(2).replace(".",",")]));
  if(!rows.length){toast("Não há horas extras salvas neste filtro.");return}
  const cell=v=>{let t=String(v);if(/^[=+\-@\t\r]/.test(t))t="'"+t;return'"'+t.replace(/"/g,'""')+'"'};
  const csv="\ufeff"+[["Data","Tipo do dia","Obra","Funcionário","Função","Horas","Adicional","Valor da hora","Valor total"],...rows].map(l=>l.map(cell).join(";")).join("\r\n");
  await saveFile(`horas-extras_${mes}.csv`,new Blob([csv],{type:"text/csv"}));
};
async function saveFile(filename,blob){
  try{
    if(downloads)await downloads.save({filename,data:blob});
    else{const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=filename;a.click()}
    return true;
  }catch(e){toast(e&&e.code==="declined"?"Download cancelado.":"Não foi possível baixar o arquivo neste aparelho.");return false}
}

/* ---------- eventos ---------- */
function tab(){
  const t=["rdo","calendario","equipe","gastos","painel"].includes(location.hash.slice(1))?location.hash.slice(1):"rdo";
  document.querySelectorAll(".view").forEach(v=>v.hidden=v.id!=="v-"+t);
  document.querySelectorAll("nav button").forEach(b=>b.setAttribute("aria-current",b.dataset.tab===t?"page":"false"));
}
addEventListener("hashchange",()=>{tab();scrollTo(0,0)});
document.querySelector("nav").onclick=e=>{const b=e.target.closest("[data-tab]");if(b)location.hash=b.dataset.tab};
$("obra-new").onclick=()=>obraForm();
$("obra-edit").onclick=()=>{const o=data.obras.find(o=>o.id===cur.obra);if(o)obraForm(o)};
$("r-obra").onchange=e=>{cur.obra=e.target.value;ls.set("rdo-obra",cur.obra);$("obra-edit").disabled=!cur.obra;loadForm()};
$("r-data").onchange=e=>{if(e.target.value){cur.data=e.target.value;$("pdf-week-date").value=cur.data;loadForm()}};
$("r-resp").oninput=e=>{form.resp=e.target.value;dirty()};
$("v-rdo").addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;const d=b.dataset;
  if(d.c){form[d.p]=d.c;dirty();b.parentNode.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x===b))}
  else if(d.pid){const rows=presRows(),p=rows.find(p=>p.pid===d.pid);p.st=p.st===d.st?"":d.st;setPres(rows)}
  else if(d.ef){const it=form.efetivo[d.ef];it.q=Math.max(0,it.q+Number(d.d));$("ef-"+d.ef).value=it.q;dirty()}
  else if(d.rm){form[d.rm].splice(Number(d.i),1);dirty();renderForm()}
  else if(d.day){cur.data=d.day;$("pdf-week-date").value=d.day;loadForm();scrollTo(0,0)}
});
$("v-rdo").addEventListener("input",e=>{
  const d=e.target.dataset;
  if(d.he){const it=form.he[d.he],h=parseHours(e.target.value);it.h=h||0;$("he-v"+d.he).textContent=brl(heValue(it,dayType(cur.data,form.fer).full?100:cfg().pct));heSum();dirty()}
  else if(d.q){form.efetivo[d.q].q=Math.min(999,parseInt(e.target.value,10)||0);dirty()}
  else if(d.l){form[d.l][d.i][d.k]=e.target.value;dirty()}
});
$("pr-all").onclick=()=>{const rows=presRows();if(!rows.length){toast("Vincule funcionários a esta obra na aba Equipe.");return}rows.forEach(p=>{if(!p.st)p.st="P"});setPres(rows)};
$("pr-extra").onchange=e=>{const p=data.equipe.find(p=>p.id===e.target.value);if(p)setPres([...presRows(),{pid:p.id,nome:p.nome,funcao:p.funcao,st:"P"}])};
$("ef-add").onclick=()=>{const f=$("ef-new").value.trim();if(!f)return;if(form.efetivo.some(e=>e.f.toLowerCase()===f.toLowerCase())){toast("Essa função já está na lista.");return}form.efetivo.push({f,q:1});$("ef-new").value="";dirty();renderForm()};
$("at-add").onclick=()=>{form.ativ.push({d:"",s:SIT[0]});dirty();renderForm();$("at-"+(form.ativ.length-1)).focus()};
$("oc-add").onclick=()=>{form.ocor.push({d:"",t:TIPOS[0]});dirty();renderForm();$("oc-"+(form.ocor.length-1)).focus()};
$("r-fer").onchange=e=>{form.fer=e.target.value;dirty();renderHE()};
$("he-add").onclick=()=>addHE(data.equipe.filter(p=>p.id===$("he-emp").value));
$("he-all").onclick=()=>{const ids=new Set(presRows().filter(p=>p.st==="P").map(p=>p.pid));if(!ids.size){toast("Marque a presença primeiro.");return}addHE(data.equipe.filter(p=>ids.has(p.id)))};
$("k-prev").onclick=()=>moveMonth(-1);
$("k-next").onclick=()=>moveMonth(1);
$("k-today").onclick=()=>{kMonth=today.slice(0,7);kSel=today;renderCal()};
$("k-obra").onchange=renderCal;
$("k-grid").onclick=e=>{const b=e.target.closest("[data-k]");if(!b)return;kSel=b.dataset.k;$("k-grid").querySelectorAll("[data-k]").forEach(x=>x.setAttribute("aria-pressed",x===b));renderDay();$("k-day").scrollIntoView({behavior:"smooth",block:"start"})};
$("k-day").onclick=e=>{const b=e.target.closest("[data-open]");if(!b)return;const o=b.dataset.open||$("k-obra").value||cur.obra;cur.obra=o;cur.data=kSel;ls.set("rdo-obra",o);$("r-obra").value=o;$("obra-edit").disabled=!o;$("pdf-week-date").value=kSel;loadForm();location.hash="rdo"};
$("c-save").onclick=()=>{const pct=parseMoney($("c-pct").value),div=parseMoney($("c-div").value),hd=parseMoney($("c-hd").value);if(!(pct>=50)||!(div>0)||!(hd>0)){toast("Confira os valores. O adicional mínimo é 50%.");return}saveCfg({pct,div,hd},"Regras salvas")};
$("fer-add").onclick=async()=>{const d=$("fer-d").value,nome=$("fer-n").value.trim();if(!d||!nome){toast("Informe data e nome do feriado.");return}if(await saveCfg({feriados:[...cfg().feriados.filter(f=>f.d!==d),{d,nome}]},"Feriado salvo")){$("fer-d").value=$("fer-n").value=""}};
$("fer-list").onclick=e=>{const b=e.target.closest("[data-fer]");if(b)saveCfg({feriados:cfg().feriados.filter(f=>f.d!==b.dataset.fer)},"Feriado removido")};
$("ft-in").onchange=async e=>{const files=[...e.target.files];e.target.value="";await addPhotos(files)};
$("r-save").onclick=saveRdo;
confirmBtn($("r-del"),async()=>{const old=saved(),k=key();if(old&&await write(()=>store.del("rdos",k),"Relatório excluído")){delete drafts[k];ls.set("rdo-drafts",drafts);dropPhotos(old.fotos);loadForm()}});
$("pdf-day").onclick=e=>exportPdf(e.target,false);
$("pdf-week").onclick=e=>exportPdf(e.target,true);
$("pdf-week-date").onchange=weekInfo;
$("emp-new").onclick=()=>empForm();
$("emp-q").oninput=renderTeam;
$("emp-list").onclick=e=>{const b=e.target.closest("[data-emp]");if(b)empForm(data.equipe.find(p=>p.id===b.dataset.emp))};
$("g-new").onclick=()=>gastoForm();
$("g-list").onclick=e=>{const b=e.target.closest("[data-g],[data-rc]");if(!b)return;if(b.dataset.rc)receitaForm(data.receitas.find(x=>x.id===b.dataset.rc));else gastoForm(data.gastos.find(g=>g.id===b.dataset.g))};
$("f-mode").onclick=e=>{const b=e.target.closest("[data-fm]");if(b)setFMode(b.dataset.fm)};
$("rc-new").onclick=()=>receitaForm();
$("p-mode").onclick=e=>{const b=e.target.closest("[data-pm]");if(b){pMode=b.dataset.pm;renderDash()}};
$("d-per").onclick=e=>{const b=e.target.closest("[data-dp]");if(b){dPer=b.dataset.dp;renderDash()}};
$("p-rec").onclick=$("d-rec").onclick=$("d-rec2").onclick=()=>receitaForm();
$("d-pdf").onclick=e=>exportDre(e.target,"pdf");
$("d-csv").onclick=e=>exportDre(e.target,"csv");
$("d-save").onclick=()=>{
  const imp=parseMoney($("c-imp").value),enc=parseMoney($("c-enc").value);
  if(isNaN(imp)||imp>100||isNaN(enc)||enc>200){toast("Confira os percentuais.");return}
  const catTipo={};CATS.forEach((c,i)=>{catTipo[c]=document.querySelector(`[data-cat="${i}"]`).value});
  saveCfg({imp,enc,catTipo},"Regras do DRE salvas");
};
$("g-mes").onchange=$("g-obra").onchange=renderExpenses;
$("p-mes").onchange=$("p-obra").onchange=renderDash;

/* ---------- início ---------- */
function renderAll(col){
  if(col==="obras")fillObraSelects();
  if(col==="rdos"){if(JSON.stringify(saved()||null)!==shown&&!drafts[key()])loadForm();else{status();renderHistory();weekInfo()}}
  if(col==="gastos")weekInfo();
  if(col==="equipe"){heOptions();renderPres()}
  if(col==="obras")renderPres();
  if(col==="config")renderHE();
  renderTeam();renderExpenses();renderDash();renderRules();renderDreRules();renderCal();
}
$("g-mes").value=$("p-mes").value=today.slice(0,7);
$("pdf-week-date").value=today;
document.querySelector("main").inert=true;
tab();loadForm();renderTeam();renderExpenses();renderDash();renderRules();renderDreRules();renderCal();
(async()=>{
  const use=async n=>{try{return window.claude?.use?await window.claude.use(n):null}catch{return null}};
  const[db,as,dl,user]=await Promise.all(["db","assets","downloads","user"].map(use));
  assets=db?as:null;downloads=dl;
  if(db){
    store=cloudStore(db);
    if(user&&await user.canEdit()===false)banner("Seu acesso não permite ver ou alterar os dados. Peça ao dono do app o acesso de Editor.");
  }else if(location.protocol==="file:"){store=await localStore();banner("Modo local: os dados ficam somente neste aparelho e podem ser perdidos se o navegador for limpo.")}
  else{
    try{store=await remoteStore();shared=true}
    catch(e){
      const stop=m=>{banner(m);$("loading").hidden=true};
      if(e.status===401)return stop("É preciso a senha de acesso para ver os dados. Recarregue a página para digitá-la.");
      if(!e.status)return stop("Sem conexão com o servidor. Verifique a internet e recarregue a página.");
      if(e.status!==404&&e.status!==503)return stop("Não foi possível acessar o banco compartilhado ("+e.message+"). Recarregue a página.");
      store=await localStore();
      banner(e.status===503?"Banco compartilhado ainda não configurado na Vercel. Por enquanto os dados ficam somente neste aparelho.":"Modo local: os dados ficam somente neste aparelho e podem ser perdidos se o navegador for limpo.");
    }
  }
  const slow=setTimeout(()=>banner("Ainda não foi possível carregar os dados. Verifique a internet."),10000);
  for(const col of Object.keys(data))store.watch(col,(docs,fresh)=>{
    data[col]=docs;
    if(fresh){loaded.add(col);if(loaded.size===Object.keys(data).length){clearTimeout(slow);$("loading").hidden=true;document.querySelector("main").inert=false}}
    renderAll(col);
  },()=>{clearTimeout(slow);$("loading").hidden=true;banner("Não foi possível acessar os dados. Feche e abra o app novamente.")});
  if(shared)setTimeout(()=>migrateLocal().catch(()=>{}),1000);
})();
