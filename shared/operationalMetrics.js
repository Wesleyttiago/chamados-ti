import { CATEGORIES, STATUSES, summarize } from "./domain.js";

// Local calendar days: the dashboard reflects the operator's browser timezone.
function dayKey(date) {
  return [date.getFullYear(), date.getMonth()+1, date.getDate()].join("-");
}
export function operationalMetrics(tickets, now = new Date()) {
  const time = now.getTime();
  const summary = summarize(tickets);
  const pending = tickets.filter(t => t.status !== "resolvido");
  const age = t => Math.max(0, time - Date.parse(t.createdAt));
  const older = pending.filter(t => age(t) >= 24 * 3600000);
  const priorityRank = { alta: 0, media: 1, baixa: 2 };
  const attention = [...pending].sort((a,b) =>
    priorityRank[a.priority] - priorityRank[b.priority] ||
    Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id-b.id
  ).slice(0,5);
  const days = Array.from({length:7}, (_,i)=>{
    const d = new Date(now);
    d.setDate(d.getDate()-6+i);
    return { key:dayKey(d), label:new Intl.DateTimeFormat("pt-BR",{day:"2-digit",month:"2-digit"}).format(d), opened:0, resolutions:0 };
  });
  const buckets = new Map(days.map(d=>[d.key,d]));
  for (const ticket of tickets) {
    const created = buckets.get(dayKey(new Date(ticket.createdAt)));
    if(created && Date.parse(ticket.createdAt)<=time) created.opened++;
    for (const event of ticket.events || []) {
      // Existing schema has no status-to field; this recognizes its canonical status event format.
      if(event.kind !== "status" || !/^Status: Em atendimento → Resolvido\./.test(event.message)) continue;
      const bucket=buckets.get(dayKey(new Date(event.createdAt)));
      if(bucket && Date.parse(event.createdAt)<=time) bucket.resolutions++;
    }
  }
  const categories = Object.entries(CATEGORIES).map(([key,label])=>({
    key,label,count:pending.filter(t=>t.category===key).length
  })).sort((a,b)=>b.count-a.count);
  return {
    ...summary, pending:pending.length, older:older.length,
    oldestHours: pending.length ? Math.floor(Math.max(...pending.map(age))/3600000) : null,
    openedToday:days[6].opened, resolvedToday:days[6].resolutions,
    days,categories,attention,
    statuses:Object.entries(STATUSES).map(([key,label])=>({key,label,count:summary[key]}))
  };
}
