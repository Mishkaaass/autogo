import {useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {api} from './api';
import type {User} from './api';
import {Brand,Icon,errorText} from './ui';
import {CustomerApp} from './storefront';
import {OperationsWorkspace} from './operations';
import './style.css';
import './product.css';
import './platform.css';
import './journey.css';
import './flow.css';
import './edge.css';
import './visit-experience.css';
import {initMapPreference,clearMapPreference,isDemoMapUser} from './map-policy';
import {AccountAccess} from './platform';
import {PasswordReset} from './service-tools';
import {mobileRole,mobileAllows,mobileName,demoAccounts} from './mobile-role';
const MOBILE=mobileRole(window.location.search);
if(MOBILE)document.documentElement.dataset.autogoMobileRole=MOBILE;
async function checkMobileUser(u:User){
  if(!mobileAllows(MOBILE,u.role)){
    clearMapPreference();
    try{await api('/auth/logout','POST');}catch{/* Do not render a mismatched workspace even if revocation fails. */}
    throw new Error('Use your '+(MOBILE==='provider'?'service partner':'customer')+' account in this app.');
  }
  return u;
}
function Login({onLogin}:{onLogin:(u:User)=>void}){
  const [email,setEmail]=useState(MOBILE==='provider'?'provider@autogo.test':'customer@autogo.test'),[password,setPassword]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[mapChoice,setMapChoice]=useState<boolean|null>(null);
  async function submit(e:FormEvent){e.preventDefault();setError('');setBusy(true);try{const u=await checkMobileUser(await api<User>('/auth/login','POST',{email,password}));initMapPreference(u,mapChoice??isDemoMapUser(u.email));onLogin(u);}catch(e){setError(errorText(e));}finally{setBusy(false);}}
  return <main className="auth-layout"><div className="auth-visual"><Brand/><div className="auth-story"><span className="eyebrow">MOBILE AUTOMOTIVE CARE</span><h1>Car care.<br/>On your terms.</h1><p>Professional automotive care, wherever your day takes you.</p><div className="auth-benefits"><div><Icon name="car"/><span><b>Choose your services</b><small>Build a package for one visit.</small></span></div><div><Icon name="pin"/><span><b>Care at your location</b><small>Follow your assigned partner.</small></span></div><div><Icon name="shield"/><span><b>Know the total upfront</b><small>Review a server-verified price.</small></span></div></div></div><div className="auth-foot"><span>AUTOGO</span><span>LOCAL DEMO</span></div></div><div className="auth-form"><div className="mobile-brand"><Brand/></div><div className="form-inner"><span className="eyebrow">{MOBILE?mobileName(MOBILE):'YOUR ACCOUNT'}</span><h2>Welcome back</h2><p className="muted">Sign in to your AutoGo account.</p><form onSubmit={submit}><label>Email address<input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" autoComplete="current-password" required maxLength={200} value={password} onChange={e=>setPassword(e.target.value)}/></label><label className="ag-check"><input type="checkbox" checked={mapChoice??isDemoMapUser(email.trim().toLowerCase())} onChange={e=>setMapChoice(e.target.checked)}/>Show detailed maps automatically</label><small className="subtle">Street tiles share the visible map area and your IP with OpenStreetMap. Use fictional locations in the demo. Change this in settings.</small>{error&&<div className="notice error" role="alert">{error}</div>}<button className="button primary full" disabled={busy}>{busy?'Signing in…':'Sign in'}<Icon name="arrow" size={18}/></button></form><AccountAccess fixedRole={MOBILE??undefined}/><PasswordReset/><div className="demo-accounts"><span className="eyebrow">LOCAL DEMO ACCESS</span><div className="account-grid">{demoAccounts(MOBILE).map(([name,value])=><button className={`account ${email===`${value}@autogo.test`?'selected':''}`} key={value} onClick={()=>setEmail(`${value}@autogo.test`)} type="button">{name}</button>)}</div><details className="login-help"><summary>Get local demo password</summary><code>sed -n 's/^DEMO_PASSWORD=//p' ~/projects/autogo/.env</code><p className="small muted">Monitoring password (optional)</p><code>bash ~/projects/autogo/scripts/monitoring.sh password</code><p className="small muted">Run locally. Never share the output.</p></details></div><p className="small muted">Developed by Moshe Bogo</p></div></div></main>
}
function App(){const [user,setUser]=useState<User|null>(null),[ready,setReady]=useState(false);const logout=useRef(()=>{clearMapPreference();setUser(null);}).current;useEffect(()=>{api<User>('/auth/me').then(checkMobileUser).then(u=>{initMapPreference(u);setUser(u);}).catch(()=>{}).finally(()=>setReady(true));},[]);return !ready?<main className="loading"><Brand/><p>Loading workspace…</p></main>:user?(user.role==='customer'?<CustomerApp key={user.id} user={user} onLogout={logout}/>:<OperationsWorkspace key={user.id} user={user} onLogout={logout}/>):<Login onLogin={setUser}/>;}
createRoot(document.getElementById('root')!).render(<App/>);
if(import.meta.env.PROD&&'serviceWorker' in navigator){window.addEventListener('load',()=>{void navigator.serviceWorker.register('/sw.js').catch(()=>{});});}
