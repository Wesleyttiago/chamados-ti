// Accept a configured official Supabase JS client. Do not use a service-role key.
function unwrap(result) {
  if(result.error) throw result.error;
  return result.data;
}
export function createCloudServices(client) {
  if(!client?.auth || typeof client.rpc!=="function") throw new Error("Configure o provedor de identidade.");
  const rpc=async(name,params)=>unwrap(await client.rpc(name,params));
  return {
    auth:{
      register:async(email,password,redirectTo)=>unwrap(await client.auth.signUp({email,password,options:{emailRedirectTo:redirectTo}})),
      login:async(email,password)=>unwrap(await client.auth.signInWithPassword({email,password})),
      corporateLogin:async(provider,redirectTo)=>{
        if(!["google","azure"].includes(provider))throw new Error("Provedor inválido.");
        return unwrap(await client.auth.signInWithOAuth({provider,options:{redirectTo,...(provider==="azure"?{scopes:"email"}:{})}}));
      },
      reset:async(email,redirectTo)=>unwrap(await client.auth.resetPasswordForEmail(email,{redirectTo})),
      changePassword:async(password)=>unwrap(await client.auth.updateUser({password})),
      assurance:async()=>unwrap(await client.auth.mfa.getAuthenticatorAssuranceLevel()),
      factors:async()=>unwrap(await client.auth.mfa.listFactors()),
      enrollTotp:async()=>unwrap(await client.auth.mfa.enroll({factorType:"totp"})),
      verifyTotp:async(factorId,code)=>unwrap(await client.auth.mfa.challengeAndVerify({factorId,code})),
      logout:async()=>unwrap(await client.auth.signOut()),
      currentUser:async()=>unwrap(await client.auth.getUser()),
    },
    organizations:{
      list:async()=>unwrap(await client.from("organizations").select("id,name,legal_name,timezone").order("name")),
      register:(name,legalName,displayName,cnpj,timezone)=>rpc("register_organization",{p_name:name,p_legal_name:legalName,p_display_name:displayName,p_cnpj:cnpj||null,p_timezone:timezone||"America/Recife"}),
      invite:(org,email,role)=>rpc("issue_organization_invite",{p_org:org,p_email:email,p_role:role}),
      accept:(token,name)=>rpc("accept_organization_invite",{p_token:token,p_display_name:name}),
      members:async org=>unwrap(await client.from("memberships").select("user_id,role,display_name,department,active").eq("organization_id",org)),
      deactivate:(org,user)=>rpc("deactivate_organization_member",{p_org:org,p_user:user}),
    },
    tickets:{
      list:async(org,from=0,to=49)=>unwrap(await client.from("service_tickets").select("*").eq("organization_id",org).order("updated_at",{ascending:false}).range(from,to)),
      events:async(org,id)=>unwrap(await client.from("service_ticket_events").select("*").eq("organization_id",org).eq("ticket_id",id).order("created_at")),
      create:(org,{title,description,category})=>rpc("create_service_ticket",{p_org:org,p_title:title,p_description:description,p_category:category}),
      comment:(org,id,message,internal=false)=>rpc("comment_service_ticket",{p_org:org,p_id:id,p_message:message,p_internal:internal}),
      dashboard:org=>rpc("service_dashboard",{p_org:org}),
      priority:(org,id,priority)=>rpc("set_service_ticket_priority",{p_org:org,p_id:id,p_priority:priority}),
      assign:(org,id,user)=>rpc("assign_service_ticket",{p_org:org,p_id:id,p_assignee:user}),
      transition:(org,id,status,resolution="")=>rpc("transition_service_ticket",{p_org:org,p_id:id,p_status:status,p_resolution:resolution}),
    },
  };
}
