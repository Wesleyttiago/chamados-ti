import test from "node:test";
import assert from "node:assert/strict";
import { createCloudServices } from "../src/cloud/services.js";

test("adapter sends organization context and ticket data, not a spoofable requester",async()=>{
 const calls=[];
 const client={auth:{},rpc:async(name,params)=>{calls.push([name,params]);return {data:42,error:null};}};
 const api=createCloudServices(client);
 assert.equal(await api.tickets.create("org-a",{title:"Problema",description:"Descrição",category:"rede",requester_id:"forged",priority:"alta"}),42);
 assert.deepEqual(calls,[["create_service_ticket",{p_org:"org-a",p_title:"Problema",p_description:"Descrição",p_category:"rede"}]]);
});
test("OAuth supports only configured corporate providers",async()=>{
 const calls=[];
 const api=createCloudServices({rpc(){},auth:{signInWithOAuth:async input=>{calls.push(input);return {data:{},error:null};}}});
 await api.auth.corporateLogin("azure","https://example.invalid/login");
 await assert.rejects(api.auth.corporateLogin("github","https://example.invalid/login"),/Provedor inválido/);
 assert.deepEqual(calls,[{provider:"azure",options:{redirectTo:"https://example.invalid/login",scopes:"email"}}]);
});
test("RPC authorization errors are not swallowed or replaced by demo data",async()=>{
 const api=createCloudServices({auth:{},rpc:async()=>({data:null,error:new Error("Access denied")})});
 await assert.rejects(api.organizations.deactivate("org-b","user"),/Access denied/);
});
