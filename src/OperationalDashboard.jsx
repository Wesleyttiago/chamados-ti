import { useEffect, useMemo, useState } from "react";
import { operationalMetrics } from "../shared/operationalMetrics.js";
import { PRIORITIES, STATUSES } from "../shared/domain.js";
import { Icon } from "./icons.jsx";

export default function OperationalDashboard({tickets, lastSync, syncError, isDemo, onStatus, onPriority, onTicket, onRefresh}) {
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),30000);return()=>clearInterval(timer);},[]);
  const m=useMemo(()=>operationalMetrics(tickets,now),[tickets,now]);
  const max=Math.max(1,...m.days.flatMap(d=>[d.opened,d.resolutions]));
  const stale=!isDemo && (!lastSync || now.getTime()-lastSync>20000);
  const formatAge=h=>h===null?"—":h<1?"< 1 h":h<24?h+" h":Math.floor(h/24)+"d "+(h%24)+"h";
  const metrics=[
    {title:"Aguardando atendimento",value:m.aberto,icon:"inbox",color:"amber",detail:"Na fila",action:()=>onStatus("aberto")},
    {title:"Em atendimento",value:m.em_andamento,icon:"headset",color:"blue",detail:"Em execução",action:()=>onStatus("em_andamento")},
    {title:"Alta prioridade",value:m.alta,icon:"bolt",color:"red",detail:"Pendentes",action:onPriority},
    {title:"Resolvidos hoje",value:m.resolvedToday,icon:"checkCircle",color:"green",detail:"Eventos de resolução"},
  ];
  return <section className="ops-dashboard" aria-labelledby="ops-title">
    <div className="ops-heading"><div><p className="ops-kicker">ACOMPANHAMENTO OPERACIONAL</p><h2 id="ops-title">Situação da central</h2></div><div className="ops-sync"><span className={"ops-signal "+(syncError||stale?"warning":"")}/><div><strong>{syncError?"Falha na atualização":stale?"Dados desatualizados":isDemo?"Dados da demonstração":"Atualização automática"}</strong><small>{lastSync?"Última leitura: "+new Date(lastSync).toLocaleTimeString("pt-BR"):"Aguardando leitura"}</small></div><button className="button secondary" onClick={onRefresh} aria-label="Atualizar indicadores">Atualizar</button></div></div>
    {syncError&&<p className="ops-alert" role="alert">Não foi possível sincronizar. Os indicadores exibem a última leitura disponível.</p>}
    <div className="ops-metrics">{metrics.map(x=>{const body=<><span className={"ops-icon "+x.color}><Icon name={x.icon} size={21}/></span><span className="ops-metric-label">{x.title}</span><strong>{x.value}</strong><small>{x.detail}</small>{x.action&&<Icon className="ops-card-arrow" name="arrowUp" size={16}/>}</>;return x.action?<button className="ops-metric" key={x.title} onClick={x.action}>{body}</button>:<div className="ops-metric" key={x.title}>{body}</div>;})}</div>
    <div className="ops-insights"><span><strong>{m.pending}</strong> pendentes no total</span><span><strong>{m.openedToday}</strong> abertos hoje</span><span><strong>{m.older}</strong> pendentes há 24h ou mais</span><span>Mais antigo: <strong>{formatAge(m.oldestHours)}</strong></span></div>
    <div className="ops-charts"><section className="ops-panel"><div className="ops-panel-title"><div><h3>Movimentação da fila</h3><p>Últimos 7 dias · aberturas e eventos de resolução</p></div></div><div className="ops-legend"><span><i className="ops-legend-open"/>Aberturas</span><span><i className="ops-legend-resolved"/>Resoluções</span></div><div className="ops-chart" role="img" aria-label={m.days.map(d=>d.label+": "+d.opened+" aberturas, "+d.resolutions+" resoluções").join("; ")}>{m.days.map(d=><div className="ops-day" key={d.key}><div className="ops-bars"><div className="ops-bar-wrap"><span>{d.opened}</span><i className="ops-bar-open" style={{height:(d.opened/max*100)+"%"}}/></div><div className="ops-bar-wrap"><span>{d.resolutions}</span><i className="ops-bar-resolved" style={{height:(d.resolutions/max*100)+"%"}}/></div></div><small>{d.label}</small></div>)}</div></section>
    <section className="ops-panel"><div className="ops-panel-title"><div><h3>Pendências por categoria</h3><p>Volume de trabalho ainda não resolvido</p></div></div><div className="ops-category-list">{m.categories.map(x=><div key={x.key}><div><span>{x.label}</span><strong>{x.count}</strong></div><div className="ops-track"><i style={{width:(m.pending?x.count/m.pending*100:0)+"%"}}/></div></div>)}</div></section></div>
    <section className="ops-panel ops-attention"><div className="ops-panel-title"><div><h3>Requer atenção</h3><p>Até cinco chamados pendentes, por prioridade e antiguidade</p></div><span className="ops-pending-count">{m.pending} pendentes</span></div>{m.attention.length?<div className="ops-attention-list">{m.attention.map(t=><button key={t.id} onClick={()=>onTicket(t.id)}><span className={"ops-priority "+t.priority}>{PRIORITIES[t.priority]}</span><span className="ops-ticket-name"><small>TI-{t.id} · {STATUSES[t.status]}</small><strong>{t.title}</strong></span><span className="ops-age">{formatAge(Math.max(0,Math.floor((now-Date.parse(t.createdAt))/3600000)))}</span><Icon name="arrow" size={18}/></button>)}</div>:<p className="ops-empty"><Icon name="checkCircle"/> Não há chamados pendentes.</p>}</section>
  </section>;
}
