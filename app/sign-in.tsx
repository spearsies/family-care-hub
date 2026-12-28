"use client";
import { useEffect, useState } from "react";
import { HeartHandshake, ShieldCheck, CalendarDays, Users, Mail } from "lucide-react";

type Provider = "google" | "azure" | "apple" | "email";
type Config = { mode: "sites" | "standalone" | "disabled"; ready: boolean; providers: Provider[] };
const options: { id: Exclude<Provider,"email">; name: string; mark: React.ReactNode }[] = [
  {id:"google",name:"Google",mark:<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.6h3.3c1.9-1.8 2.9-4.3 2.9-7.5z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.7-2.3l-3.3-2.6c-.9.6-2 .9-3.4.9-2.6 0-4.8-1.7-5.6-4.1H3v2.7A10 10 0 0 0 12 22z"/><path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.4H3a10 10 0 0 0 0 9.2z"/><path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A9.5 9.5 0 0 0 12 2a10 10 0 0 0-9 5.4l3.4 2.7C7.2 7.7 9.4 6 12 6z"/></svg>},
  {id:"azure",name:"Microsoft",mark:<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#f25022" d="M2 2h9.5v9.5H2z"/><path fill="#7fba00" d="M12.5 2H22v9.5h-9.5z"/><path fill="#00a4ef" d="M2 12.5h9.5V22H2z"/><path fill="#ffb900" d="M12.5 12.5H22V22h-9.5z"/></svg>},
  {id:"apple",name:"Apple",mark:<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M17.1 12.1c0-2.8 2.3-4.1 2.4-4.2-1.3-1.9-3.4-2.2-4-2.2-1.7-.2-3 .9-3.9.9-.9 0-2.2-.9-3.5-.9-1.8 0-3.5 1-4.5 2.6-1.9 3.3-.5 8.2 1.4 10.9.9 1.3 1.9 2.7 3.3 2.6 1.3-.1 1.8-.8 3.5-.8s2.1.8 3.5.8 2.3-1.2 3.2-2.5c1-1.5 1.4-3 1.5-3.1-.1 0-2.9-1.1-2.9-4.1zM14.4 4.1c.7-.9 1.2-2.1 1-3.3-1.1 0-2.3.7-3.1 1.6-.7.8-1.3 2-1.1 3.2 1.2.1 2.4-.6 3.2-1.5z"/></svg>},
];
async function post(path: string, body: object) {
  const response = await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store"});
  const result = await response.json() as {error?:string;url?:string};
  if (!response.ok) throw new Error(result.error || "Couldn't complete sign-in.");
  return result;
}
export function SignIn() {
  const [config,setConfig]=useState<Config|null>(null);
  const [email,setEmail]=useState("");
  const [code,setCode]=useState("");
  const [step,setStep]=useState<"email"|"code">("email");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(()=>{
    const error=typeof window==="undefined"?null:new URLSearchParams(window.location.search).get("auth");
    if(error==="invite")return "This account does not have an invitation. Ask the family hub owner to invite the exact email you used.";
    if(error==="failed")return "Sign-in wasn't completed. Please try again.";
    return "";
  });
  useEffect(()=>{
    const error=new URLSearchParams(window.location.search).get("auth");
    if(error)window.history.replaceState(null,"","/");
    fetch("/api/auth/config",{cache:"no-store"}).then(r=>r.json()).then(value=>setConfig(value as Config)).catch(()=>setMessage("Sign-in is temporarily unavailable."));
  },[]);
  const enabled=(p:Provider)=>!!config?.ready&&config.providers.includes(p);
  async function social(provider:Provider){
    setBusy(true);setMessage("");
    try{const result=await post("/api/auth/social",{provider});if(!result.url)throw new Error("Couldn't start sign-in.");window.location.assign(result.url);}
    catch(e){setMessage((e as Error).message);setBusy(false);}
  }
  async function submit(e:React.FormEvent){
    e.preventDefault();setBusy(true);setMessage("");
    try{
      if(step==="email"){await post("/api/auth/email/start",{email});setStep("code");setMessage("If this email has an invitation, check your inbox for a sign-in code.");}
      else{await post("/api/auth/email/verify",{email,code});window.location.replace("/");}
    }catch(e){setMessage((e as Error).message);}finally{setBusy(false);}
  }
  return <main className="signin-layout">
    <section className="signin-story" aria-label="Family Care Hub">
      <div className="signin-brand"><span className="brand-icon"><HeartHandshake size={30}/></span><span><strong>Family Care Hub</strong><small>CARE COORDINATION</small></span></div>
      <div className="signin-story-copy"><h1>Care, together.</h1><p>A private place for family and caregivers to keep everyone on the same page.</p>
        <ul><li><CalendarDays/> Share care schedules and appointments</li><li><Users/> Coordinate responsibilities and updates</li><li><ShieldCheck/> Keep access within your invited family</li></ul>
      </div><div className="signin-story-footer"><ShieldCheck size={18}/> Your care information stays in your private household.</div>
    </section>
    <section className="signin-main">
      <div className="signin-card">
        <div className="signin-title"><span className="signin-label">WELCOME</span><h2>Sign in to your care hub</h2><p>Use the account email your family hub owner invited.</p></div>
        {!config?<p role="status">Loading secure sign-in…</p>:<>
          {config.mode==="sites"?<><a className="signin-provider signin-native" href="/signin-with-chatgpt?return_to=%2F" target="_top">Sign in to the existing pilot</a><p className="signin-note">Independent Google, Microsoft and Apple sign-in will be available when the new authentication service is configured.</p></>:<>
            <div className="signin-providers">{options.map(item=><button key={item.id} className="signin-provider" disabled={busy||!enabled(item.id)} onClick={()=>social(item.id)}>{item.mark}<span>Continue with {item.name}</span></button>)}</div>
            {config.ready?<><div className="signin-divider">or use your email</div><form onSubmit={submit} className="signin-form">
              <label>Email address<input type="email" autoComplete="email" placeholder="you@example.com" required value={email} disabled={step==="code"||busy||!enabled("email")} onChange={e=>setEmail(e.target.value)}/></label>
              {step==="code"&&<label>Sign-in code<input value={code} onChange={e=>setCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6,10}" maxLength={10} required placeholder="Code from your inbox"/></label>}
              <button className="primary signin-submit" disabled={busy||!enabled("email")} type="submit"><Mail size={18}/>{busy?"Please wait…":step==="code"?"Verify and sign in":"Send email code"}</button>
              {step==="code"&&<button type="button" className="text-button" disabled={busy} onClick={()=>{setStep("email");setCode("");setMessage("");}}>Change email or request a new code</button>}
            </form></>:<p role="status" className="signin-note">Independent sign-in is being configured. Your family records are not accessible until authentication is ready.</p>}
          </>}
        </>}
        {message&&<p className="signin-message" role="status">{message}</p>}
        <div className="signin-invite"><ShieldCheck size={20}/><p><strong>By invitation only.</strong> Need access? Ask the family hub owner to invite your email. If using Apple Hide My Email, use the invited email-code option instead or ask the owner to invite your relay address.</p></div>
        <footer className="signin-footer"><a href="/privacy">Privacy policy</a><span>·</span><a href="/terms">Terms of service</a></footer>
      </div>
    </section>
  </main>;
}
