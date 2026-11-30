import React,{useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import {api,client,configured,loadIdentityProviders,redirectTo,unwrap} from "./client.js";
import {Workspace} from "./workspace.jsx";
import "./styles.css";

export const roles={admin:"Administrador",manager:"Gestor de TI",technician:"Técnico",requester:"Solicitante"};
export function ErrorMessage({message}){return message?<p className="error" role="alert">{message}</p>:null;}
export function Frame({title,subtitle,children}){return <main className="auth-layout"><aside className="auth-brand"><div className="brand"><span>TI</span> Chamados TI</div><div><p className="eyebrow">SERVICE DESK / CLOUD</p><h1>Tecnologia a serviço das pessoas.</h1><p>Uma central de suporte. Equipes conectadas. Atendimento com confiança.</p></div></aside><section className="auth-content"><div className="auth-card"><p className="eyebrow">CENTRAL DE SERVIÇOS</p><h2>{title}</h2><p className="muted">{subtitle}</p>{children}</div></section></main>}
const socialProviders = [
  { id: "google", name: "Google" },
  { id: "azure", name: "Microsoft" },
];

function Login(){
 const [available,setAvailable]=useState({});
 useEffect(()=>{
  const controller=new AbortController();
  loadIdentityProviders(controller.signal).then(providers=>{
   if (!controller.signal.aborted) setAvailable(providers);
  }).catch(()=>{}); // O login por e-mail continua disponível se a consulta falhar.
  return ()=>controller.abort();
 },[]);
 const enabledProviders=socialProviders.filter(provider=>available[provider.id]);
 const [mode,setMode]=useState("login"),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 async function submit(e){e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setNotice("");setError("");try{
  if(mode==="register"){await api.auth.register(f.get("email"),f.get("password"),redirectTo);setNotice("Se o cadastro for aceito, verifique sua caixa de e-mail para confirmar a conta.");}
  else if(mode==="reset"){await api.auth.reset(f.get("email"),redirectTo);setNotice("Se a conta existir, você receberá instruções de recuperação.");}
  else await api.auth.login(f.get("email"),f.get("password"));
 }catch{setError("Não foi possível concluir. Confira os dados e tente novamente.");}finally{setBusy(false);}}
 async function social(provider){setBusy(true);setError("");try{await api.auth.corporateLogin(provider,redirectTo);}catch{setError("Não foi possível iniciar o acesso corporativo.");}finally{setBusy(false);}}
 function change(next){setMode(next);setNotice("");setError("");}
 return <Frame title={mode==="register"?"Crie sua conta":mode==="reset"?"Recupere seu acesso":"Bem-vindo de volta"} subtitle="Acesse a central de serviços da sua organização."><form onSubmit={submit} className="stack"><label>E-mail<input name="email" type="email" required autoComplete="email" placeholder="voce@empresa.com.br"/></label>{mode!=="reset"&&<label>Senha<input name="password" type="password" required minLength={mode==="register"?12:1} autoComplete={mode==="register"?"new-password":"current-password"}/></label>}{mode==="register"&&<small>Use pelo menos 12 caracteres. O acesso empresarial exige confirmação do e-mail.</small>}<ErrorMessage message={error}/>{notice&&<p className="notice" role="status">{notice}</p>}<button disabled={busy} className="primary">{busy?"Aguarde…":mode==="login"?"Entrar":mode==="register"?"Criar conta":"Enviar instruções"}</button></form>{mode==="login"&&<button className="text" onClick={()=>change("reset")}>Esqueci minha senha</button>}
 {mode!=="reset"&&enabledProviders.length>0&&<div className="social">{enabledProviders.map(provider=>
  <button key={provider.id} type="button" disabled={busy} onClick={()=>social(provider.id)}>Continuar com {provider.name}</button>
 )}</div>}
 {mode==="login"?<button className="text" onClick={()=>change("register")}>Criar conta ou cadastrar empresa</button>:<button className="text" onClick={()=>change("login")}>Voltar ao login</button>}</Frame>;
}
function Recovery({onDone}){const [busy,setBusy]=useState(false),[error,setError]=useState("");return <Frame title="Defina uma nova senha" subtitle="Escolha uma senha exclusiva e forte."><form className="stack" onSubmit={async e=>{e.preventDefault();const f=new FormData(e.currentTarget);setError("");if(f.get("password")!==f.get("confirm")){setError("As senhas não coincidem.");return;}setBusy(true);try{await api.auth.changePassword(f.get("password"));await api.auth.logout();onDone();}catch{setError("Não foi possível atualizar a senha. Solicite um novo link.");}finally{setBusy(false);}}}><label>Nova senha<input name="password" type="password" minLength="12" required autoComplete="new-password"/></label><label>Confirme a senha<input name="confirm" type="password" minLength="12" required autoComplete="new-password"/></label><ErrorMessage message={error}/><button className="primary" disabled={busy}>Atualizar senha</button></form></Frame>}
function MFA({onVerified}){const [factor,setFactor]=useState(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");useEffect(()=>{let alive=true;(async()=>{try{const d=await api.auth.factors();if(alive)setFactor((d.totp||[]).find(f=>f.status==="verified")||null);}catch{if(alive)setError("Não foi possível consultar os fatores.");}finally{if(alive)setLoading(false);}})();return()=>{alive=false;};},[]);
 async function enroll(){setBusy(true);setError("");try{const d=await api.auth.enrollTotp();setFactor({id:d.id,qr:d.totp.qr_code,secret:d.totp.secret});}catch{setError("Não foi possível cadastrar o autenticador.");}finally{setBusy(false);}}
 async function verify(e){e.preventDefault();const code=new FormData(e.currentTarget).get("code");setBusy(true);setError("");try{await api.auth.verifyTotp(factor.id,code);setFactor(null);onVerified();}catch{setError("Código inválido ou expirado. Tente novamente.");}finally{setBusy(false);}}
 return <Frame title="Verificação em duas etapas" subtitle="Proteja sua conta com um aplicativo autenticador."><ErrorMessage message={error}/>{loading?<p>Consultando fatores…</p>:factor?<form className="stack" onSubmit={verify}>{factor.qr&&<><p>Escaneie o QR Code com seu aplicativo autenticador.</p><img className="qr" src={factor.qr} alt="QR Code para cadastrar autenticador"/><details><summary>Inserir chave manualmente</summary><code className="secret">{factor.secret}</code></details></>}<label>Código de 6 dígitos<input name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" required autoComplete="one-time-code"/></label><button className="primary" disabled={busy}>Verificar código</button></form>:<button className="primary wide" disabled={busy} onClick={enroll}>Configurar autenticador</button>}<button className="text" onClick={()=>api.auth.logout().catch(()=>setError("Não foi possível sair."))}>Sair da conta</button></Frame>;
}
function Organizations({user,onSelect}){const [orgs,setOrgs]=useState([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[mode,setMode]=useState("list"),[error,setError]=useState("");
 async function list(){setLoading(true);setError("");try{const rows=await unwrap(client.from("memberships").select("organization_id,role,display_name,organizations(id,name,legal_name,timezone)").eq("user_id",user.id).eq("active",true));setOrgs(rows.filter(x=>x.organizations));}catch{setError("Não foi possível consultar suas organizações.");}finally{setLoading(false);}}
 useEffect(()=>{list();},[user.id]);
 async function submit(e){e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);setError("");try{if(mode==="register")await api.organizations.register(f.get("name"),f.get("legal"),f.get("display"),String(f.get("cnpj")).replace(/[.\/-]/g,"").trim().toUpperCase(),f.get("timezone"));else await api.organizations.accept(String(f.get("token")).trim(),f.get("display"));setMode("list");await list();}catch{setError("Não foi possível concluir. Confira as informações, o convite e as permissões.");}finally{setBusy(false);}}
 return <Frame title={mode==="register"?"Cadastre sua empresa":mode==="invite"?"Aceite um convite":"Escolha sua organização"} subtitle={user.email}><ErrorMessage message={error}/>{mode==="list"?<div className="stack">{loading?<p>Carregando organizações…</p>:orgs.length?orgs.map(m=><button className="org-card" key={m.organization_id} onClick={()=>onSelect(m)}><strong>{m.organizations.name}</strong><small>{roles[m.role]}</small><span>→</span></button>):<p className="muted">Você ainda não está vinculado a uma organização.</p>}<button className="primary" onClick={()=>setMode("register")}>Cadastrar empresa</button><button onClick={()=>setMode("invite")}>Tenho um convite</button></div>:<form className="stack" onSubmit={submit}><label>Seu nome<input name="display" minLength="2" maxLength="100" required/></label>{mode==="register"?<><label>Nome da empresa<input name="name" minLength="2" maxLength="120" required/></label><label>Razão social<input name="legal" minLength="2" maxLength="180" required/></label><label>CNPJ (opcional)<input name="cnpj" maxLength="18"/></label><label>Fuso horário<select name="timezone"><option value="America/Recife">Recife</option><option value="America/Sao_Paulo">São Paulo</option><option value="America/Manaus">Manaus</option><option value="America/Belem">Belém</option></select></label></>:<label>Código recebido<input name="token" required pattern="[a-f0-9]{64}" maxLength="64" autoComplete="off"/></label>}<button className="primary" disabled={busy}>{mode==="register"?"Cadastrar":"Aceitar convite"}</button><button type="button" onClick={()=>setMode("list")}>Voltar</button></form>}<button className="text" onClick={()=>api.auth.logout().catch(()=>setError("Não foi possível sair."))}>Sair</button></Frame>
}
function Root(){
 const [session,setSession]=useState(null),[loading,setLoading]=useState(true),[assurance,setAssurance]=useState(null),[verified,setVerified]=useState(false),[authError,setAuthError]=useState(""),[recover,setRecover]=useState(false),[org,setOrg]=useState(null),[check,setCheck]=useState(0);
 useEffect(()=>{if(!client)return;let alive=true;const {data:{subscription}}=client.auth.onAuthStateChange((event,s)=>{if(!alive)return;if(event==="PASSWORD_RECOVERY")setRecover(true);if(event==="SIGNED_OUT"){setOrg(null);setRecover(false);}setSession(s);setLoading(false);});return()=>{alive=false;subscription.unsubscribe();};},[]);
 useEffect(()=>{if(!session){setAssurance(null);setVerified(false);return;}let alive=true;setAssurance(null);setAuthError("");(async()=>{try{const u=await api.auth.currentUser();const a=await api.auth.assurance();if(alive){setVerified(Boolean(u.user?.email_confirmed_at));setAssurance(a.currentLevel||"aal1");}}catch{if(alive)setAuthError("Não foi possível validar a sessão. Tente novamente.");}})();return()=>{alive=false;};},[session?.access_token,check]);
 if(!configured)return <Frame title="Ambiente não configurado" subtitle="A versão cloud não usa dados locais. Configure a URL e a chave publicável do projeto antes de iniciar."/>;
 if(loading)return <Frame title="Conectando…" subtitle="Validando a sessão."/>;
 if(recover&&session)return <Recovery onDone={()=>setRecover(false)}/>;
 if(!session)return <Login/>;
 if(authError)return <Frame title="Falha de autenticação" subtitle={authError}><button onClick={()=>setCheck(x=>x+1)}>Tentar novamente</button><button className="text" onClick={()=>api.auth.logout().catch(()=>{})}>Sair</button></Frame>;
 if(!assurance)return <Frame title="Validando acesso…" subtitle="Verificando identidade e permissões."/>;
 if(!verified)return <Frame title="Confirme seu e-mail" subtitle="Abra o link enviado ao seu endereço. Depois entre novamente."><button onClick={()=>api.auth.logout().catch(()=>{})}>Voltar ao login</button></Frame>;
 if(assurance!=="aal2")return <MFA onVerified={()=>setCheck(x=>x+1)}/>;
 if(!org)return <Organizations user={session.user} onSelect={setOrg}/>;
 return <Workspace key={org.organization_id+":"+session.user.id} user={session.user} membership={org} onSwitch={()=>setOrg(null)} onLogout={()=>api.auth.logout()}/>;
}
createRoot(document.getElementById("root")).render(<Root/>);
