import { useEffect, useState, useRef } from "react";
import { repository, isDemo, STORAGE_KEY } from "./repository.js";
import { CATEGORIES, STATUSES, summarize, filterTickets } from "../shared/domain.js";
import { Badge, Dialog, TicketForm } from "./App.jsx";
import { Icon } from "./icons.jsx";

const trackingKey = "chamados-ti-tracking-" + (isDemo ? "demo" : "api") + "-v1";
const services = [
  ["hardware", "grid", "Equipamentos", "Computadores, impressoras e periféricos"],
  ["software", "bolt", "Sistemas e aplicativos", "Erros, instalações e atualizações"],
  ["rede", "external", "Internet e conexão", "Wi-Fi, rede e conectividade"],
  ["acesso", "ticket", "Acessos e permissões", "Contas, sistemas e pastas compartilhadas"],
];
const formatDate = value => new Intl.DateTimeFormat("pt-BR", {dateStyle:"medium",timeStyle:"short"}).format(new Date(value));
function getTracked() {
  try {
    const value = JSON.parse(localStorage.getItem(trackingKey) || "[]");
    return Array.isArray(value) ? value.filter(Number.isSafeInteger) : [];
  } catch { return []; }
}
function PortalDetail({ticket, busy, error, onComment}) {
  const formRef = useRef(null);
  const steps = Object.entries(STATUSES);
  const current = steps.findIndex(([key]) => key === ticket.status);
  return <div className="portal-detail">
    <div className="detail-top"><span className="ticket-number">TI-{ticket.id}</span><Badge type="status" value={ticket.status}/></div>
    <h3>{ticket.title}</h3>
    <p className="portal-muted">{CATEGORIES[ticket.category]} · {formatDate(ticket.createdAt)}</p>
    <ol className="portal-steps" aria-label="Andamento do chamado">{steps.map(([key,label],i)=><li key={key} className={i<=current?"complete":""} aria-current={i===current?"step":undefined}><span>{i<current?<Icon name="check" size={16}/>:i+1}</span>{label}</li>)}</ol>
    <p className="detail-description">{ticket.description}</p>
    {ticket.resolution && <div className="resolution"><Icon name="checkCircle"/><div><strong>Solução da equipe</strong><p>{ticket.resolution}</p></div></div>}
    <div className="history-head"><h4>Atualizações do chamado</h4></div>
    <ol className="timeline">{ticket.events.map(event=><li key={event.id}><span className="event-icon"><Icon name={event.kind==="comment"?"message":"check"} size={15}/></span><div><p>{event.message}</p><time dateTime={event.createdAt}>{formatDate(event.createdAt)}</time></div></li>)}</ol>
    {ticket.status!=="resolvido" && <form className="comment-form" ref={formRef} onSubmit={async e=>{e.preventDefault(); const message=new FormData(e.currentTarget).get("message"); if(await onComment({message:"Solicitante: "+message})) formRef.current?.reset();}}><label htmlFor="portal-message">Complementar informações</label><textarea id="portal-message" name="message" required minLength={3} maxLength={987} rows={3} placeholder="Adicione informações úteis para o atendimento."/><button className="button primary" disabled={busy}>{busy?"Enviando…":"Enviar atualização"}</button></form>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}
export default function RequesterPortal() {
  const [tracked,setTracked]=useState(getTracked);
  const [tickets,setTickets]=useState([]);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [modal,setModal]=useState(null);
  const [status,setStatus]=useState("");
  const active=tickets.find(t=>t.id===modal?.id);
  const own=tickets.filter(t=>tracked.includes(t.id));
  const summary=summarize(own);
  const visible=filterTickets(own,{status});
  useEffect(()=>{
    if(busy) return;
    let alive=true, inFlight=false;
    async function refresh(){
      if(inFlight||!alive)return;
      inFlight=true;
      try {const list=await repository.list();if(alive){setTickets(list);setLoadError("");}}
      catch(e){if(alive)setLoadError(e.message);}
      finally{inFlight=false;if(alive)setLoading(false);}
    }
    const handle=e=>{if(e.key===trackingKey)setTracked(getTracked());if(isDemo&&e.key===STORAGE_KEY)refresh();};
    refresh();
    window.addEventListener("storage",handle);
    window.addEventListener("focus",refresh);
    const timer=isDemo?null:setInterval(refresh,5000);
    return()=>{alive=false;window.removeEventListener("storage",handle);window.removeEventListener("focus",refresh);if(timer!==null)clearInterval(timer);};
  },[busy]);
  function open(value){setError("");setModal(value);}
  function close(){if(!busy)setModal(null);}
  function update(ticket){setTickets(all=>[...all.filter(t=>t.id!==ticket.id),ticket]);}
  async function create(input){
    if(busy)return;
    setBusy(true);setError("");setNotice("");
    try {
      const ticket=await repository.create(input);
      const next=[...new Set([...tracked,...getTracked(),ticket.id])];
      setTracked(next);update(ticket);setStatus("");setModal({type:"detail",id:ticket.id});
      try{localStorage.setItem(trackingKey,JSON.stringify(next));setNotice("Chamado TI-"+ticket.id+" enviado à equipe de TI.");}
      catch{setNotice("Chamado TI-"+ticket.id+" criado. Não foi possível salvar o acompanhamento neste navegador.");}
    } catch(e){setError(e.message);} finally{setBusy(false);}
  }
  async function comment(input){
    if(busy||!active)return false;
    setBusy(true);setError("");
    try{update(await repository.comment(active.id,input));return true;}
    catch(e){setError(e.message);return false;}finally{setBusy(false);}
  }
  return <div className="portal-shell">
    <a className="skip-link" href="#portal-main">Ir para o conteúdo</a>
    <header className="portal-header"><a className="portal-brand" href="#solicitante"><span className="portal-logo"><Icon name="headset" size={24}/></span><span><strong>Chamados TI</strong><small>Central de serviços</small></span></a><div className="portal-header-actions"><a href="#meus-chamados" className="portal-nav-anchor" onClick={e=>{e.preventDefault();document.getElementById("meus-chamados")?.scrollIntoView({behavior:"auto"});}}>Meus chamados</a>{import.meta.env.PROD && isDemo && <a className="role-link" href={import.meta.env.BASE_URL+"cloud/"}>Acesso Cloud ↗</a>}<a className="role-link" href="#tecnico"><Icon name="grid" size={17}/> Área técnica <Icon name="arrowUp" size={14}/></a></div></header>
    <main className="portal-main" id="portal-main" tabIndex={-1}>
      <div className="portal-environment"><span className="environment-dot"/>{isDemo?"Ambiente demonstrativo · dados fictícios":"Ambiente local · sem autenticação"}<span className="portal-env-extra">Perfis de navegação, não permissões de acesso</span></div>
      <section className="portal-hero" aria-labelledby="portal-title"><div><p className="portal-kicker">CENTRAL DE SUPORTE / AUTOATENDIMENTO</p><h1 id="portal-title">Como podemos<br/>ajudar você?</h1><p>Abra uma solicitação, acompanhe o atendimento e converse com a equipe de TI em um só lugar.</p><button className="button primary portal-cta" onClick={()=>open({type:"form",category:"hardware"})} disabled={loading||!!loadError}><Icon name="plus"/> Abrir chamado <Icon name="arrow" size={17}/></button></div><div className="portal-hero-art" aria-hidden="true"><div className="portal-orbit orbit-a"/><div className="portal-orbit orbit-b"/><div className="portal-art-core"><Icon name="headset" size={62}/></div><span className="portal-art-tag tag-a"><Icon name="ticket" size={19}/> Solicitação</span><span className="portal-art-tag tag-b"><Icon name="checkCircle" size={19}/> Solução</span></div></section>
      <section className="portal-section" aria-labelledby="services-title"><div className="portal-section-head"><div><h2 id="services-title">Do que você precisa?</h2><p>Escolha uma categoria para começar.</p></div></div><div className="service-grid">{services.map(([category,icon,title,description])=><button key={category} className="service-card" disabled={loading||!!loadError} onClick={()=>open({type:"form",category})}><span className="service-icon"><Icon name={icon} size={24}/></span><Icon name="arrowUp" className="service-arrow" size={19}/><strong>{title}</strong><span>{description}</span></button>)}</div></section>
      <section className="portal-section" id="meus-chamados" aria-labelledby="my-title"><div className="portal-section-head"><div><h2 id="my-title">Meus chamados</h2><p>Acompanhe os protocolos abertos neste navegador.</p></div><button className="button secondary" onClick={()=>open({type:"form",category:"hardware"})} disabled={loading||!!loadError}><Icon name="plus" size={17}/> Novo chamado</button></div>
      <div className="portal-summary">{Object.entries(STATUSES).map(([key,label])=><button className={"portal-metric "+(status===key?"selected":"")} key={key} aria-pressed={status===key} onClick={()=>setStatus(status===key?"":key)}><span>{label}</span><strong>{summary[key]}</strong></button>)}</div>
      {notice&&<p className="portal-notice" role="status"><Icon name="checkCircle"/>{notice}</p>}
      {loading?<div className="portal-empty" role="status">Carregando solicitações…</div>:loadError?<div className="portal-empty" role="alert">{loadError} <button className="button secondary" onClick={()=>window.location.reload()}>Tentar novamente</button></div>:visible.length?<div className="portal-ticket-list">{visible.map(t=><button key={t.id} className="portal-ticket-row" onClick={()=>open({type:"detail",id:t.id})}><span className="portal-ticket-icon"><Icon name="ticket"/></span><span className="portal-ticket-title"><small>TI-{t.id} · {CATEGORIES[t.category]}</small><strong>{t.title}</strong><small>Atualizado em {formatDate(t.updatedAt)}</small></span><Badge type="status" value={t.status}/><Icon name="arrow" size={18}/></button>)}</div>:<div className="portal-empty"><span className="service-icon"><Icon name="inbox" size={28}/></span><h3>{status?"Nenhum chamado neste status":"Nenhum chamado para acompanhar"}</h3><p>{status?"Selecione outro status para consultar.":"Sua primeira solicitação aparecerá aqui depois de ser enviada."}</p><button className="button secondary" onClick={()=>status?setStatus(""):open({type:"form",category:"hardware"})}>{status?"Ver todos":"Abrir primeiro chamado"}</button></div>}
      </section>
      <footer className="portal-footer"><span>Chamados TI · Central de serviços</span><a href="#tecnico">Acessar demonstração técnica ↗</a></footer>
    </main>
    {modal?.type==="form"&&<Dialog key="request-form" title="Abrir solicitação de suporte" onClose={close}><TicketForm initialCategory={modal.category} requesterMode busy={busy} error={error} onSave={create} onClose={close}/></Dialog>}
    {modal?.type==="detail"&&active&&<Dialog key="request-detail" title="Acompanhar chamado" onClose={close} className="detail-dialog"><PortalDetail ticket={active} busy={busy} error={error} onComment={comment}/></Dialog>}
  </div>;
}
