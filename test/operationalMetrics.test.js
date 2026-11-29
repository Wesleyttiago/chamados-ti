import test from "node:test";
import assert from "node:assert/strict";
import { operationalMetrics } from "../shared/operationalMetrics.js";

const now=new Date(2026,10,29,12,0,0);
const iso=hours=>new Date(now.getTime()-hours*3600000).toISOString();
const ticket=(id,status,priority,hours,category="hardware",events=[])=>({id,status,priority,category,createdAt:iso(hours),events});
test("empty dashboard has no invented counts",()=>{
 const m=operationalMetrics([],now);
 assert.equal(m.pending,0);assert.equal(m.oldestHours,null);assert.equal(m.days.length,7);
 assert.ok(m.days.every(d=>d.opened===0&&d.resolutions===0));
});
test("prioritizes pending high-priority tickets and age, excludes resolved",()=>{
 const m=operationalMetrics([ticket(1,"aberto","media",48),ticket(2,"em_andamento","alta",3),ticket(3,"aberto","alta",25),ticket(4,"resolvido","alta",100)],now);
 assert.equal(m.pending,3);assert.equal(m.older,2);assert.equal(m.oldestHours,48);assert.equal(m.alta,2);
 assert.deepEqual(m.attention.map(t=>t.id),[3,2,1]);assert.equal(m.categories.find(c=>c.key==="hardware").count,3);
});
test("counts actual resolution events, including reopened tickets, not updatedAt",()=>{
 const events=[{kind:"status",message:"Status: Em atendimento → Resolvido. Solução: Ajuste.",createdAt:iso(1)},{kind:"status",message:"Status: Resolvido → Aberto.",createdAt:iso(.5)},{kind:"comment",message:"Status: Em atendimento → Resolvido.",createdAt:iso(.25)}];
 const m=operationalMetrics([ticket(1,"aberto","baixa",4,"rede",events),ticket(2,"resolvido","media",24)],now);
 assert.equal(m.openedToday,1);assert.equal(m.resolvedToday,1);assert.equal(m.days[6].resolutions,1);assert.equal(m.pending,1);
});
