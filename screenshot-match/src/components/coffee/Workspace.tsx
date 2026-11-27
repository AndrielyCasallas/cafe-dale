import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { Sprout, LayoutGrid, Route, Images, MapPin, Wifi, WifiOff, RefreshCw, CloudUpload, ShieldCheck, Menu, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useOffline } from '@/offline/provider';
import { roles } from '@/offline/model';
import { QueueDialog } from './Dialogs';
import { AuthDialog } from './AuthDialog';
const PersonaContext=createContext<string>('Productor');
export function usePersona(){return useContext(PersonaContext);}
function roleName(role:string){return ({productor:'Productor',intermediario:'Intermediario',centro_acopio:'Centro de Acopio',exportadora:'Exportadora',comprador_exterior:'Comprador Exterior',admin:'Administrador'} as Record<string,string>)[role]??role;}
const navigation=[{to:'/' as const,label:'Mis cosechas',Icon:LayoutGrid},{to:'/trazabilidad' as const,label:'Trazabilidad',Icon:Route},{to:'/evidencias' as const,label:'Evidencias',Icon:Images},{to:'/regiones' as const,label:'Regiones y fincas',Icon:MapPin}];
function roleDescription(role:string){
  return ({
    productor:'Registra fincas, crea cosechas y documenta el origen.',
    intermediario:'Recibe lotes y registra su paso hacia el beneficio.',
    centro_acopio:'Gestiona la recepción, clasificación y acopio.',
    exportadora:'Prepara lotes y documenta su salida a exportación.',
    comprador_exterior:'Confirma la recepción final y el cierre del recorrido.',
    admin:'Supervisa la trazabilidad y administra fincas y cosechas.',
  } as Record<string,string>)[role]??'Gestiona la trazabilidad de tus cosechas.';
}
export function Workspace({children}:{children:ReactNode}) {
  const {data,session,authReady,logout,online,connected,simulateOffline,setSimulateOffline,sync,syncing}=useOffline();
  const [queueOpen,setQueueOpen]=useState(false);const [authOpen,setAuthOpen]=useState(false);const [menuOpen,setMenuOpen]=useState(false);const [role,setRole]=useState('Productor');
  const pathname=useRouterState({select:s=>s.location.pathname});
  const title=navigation.find(n=>n.to===pathname)?.label??'Mis cosechas';
  const activeRole=session?roleName(session.user.rol):role;
  useEffect(()=>{if(authReady)setAuthOpen(!session);},[authReady,session]);
  useEffect(()=>{const saved=localStorage.getItem('coffee-demo-role');if(saved&&roles.some(r=>r===saved))setRole(saved);},[]);
  const count=data?.queue.length??0;
  return <PersonaContext.Provider value={activeRole}><div className="app-shell">
    {menuOpen&&<div className="nav-scrim" onClick={()=>setMenuOpen(false)} aria-hidden/>}
    <aside className={`sidebar ${menuOpen?'open':''}`}><Link to="/" search={{q:'',region:'',phase:'',view:'grid'}} className="brand" onClick={()=>setMenuOpen(false)}><Sprout className="brand-mark" strokeWidth={1.6}/><strong>Cosecha<br/><span>Conecta</span><span className="sr-only"> · Inicio</span></strong></Link>
      <div className="nav-label">{session?`ESPACIO ${activeRole.toUpperCase()}`:'TU ESPACIO CAFETERO'}</div><nav className="side-nav" aria-label="Navegación principal">{navigation.map(n=><Button asChild variant="nav" className={`nav-link ${pathname===n.to?'active':''}`} key={n.to}><Link to={n.to} onClick={()=>setMenuOpen(false)}><n.Icon/>{n.to==='/'&&session&&session.user.rol!=='productor'&&session.user.rol!=='admin'?'Cosechas de la región':n.label}</Link></Button>)}</nav>
      {!session&&<><label className="role-label" htmlFor="demo-role">Perfil de la demo</label><select id="demo-role" aria-label="Perfil de la demo" className="role-selector" value={role} onChange={e=>{setRole(e.target.value);localStorage.setItem('coffee-demo-role',e.target.value);}}>{roles.filter(r=>r!=='Administrador').map(r=><option key={r}>{r}</option>)}</select></>}
      <div className="sidebar-bottom"><div className="local-box"><div><ShieldCheck size={18}/>{session?`Tareas de ${activeRole}`:'Tu cosecha está segura'}</div><p>{session?roleDescription(session.user.rol):count?`${count} cambios guardados en este dispositivo.`:'Todos tus registros están al día.'}</p></div><div className="sidebar-footer"><span>Hecho para el campo</span><Sprout size={13}/></div></div>
    </aside>
    <div className="workspace"><header className="topbar"><Button variant="ghost" size="icon" className="mobile-menu" aria-label="Abrir menú" onClick={()=>setMenuOpen(v=>!v)}><Menu/></Button><div className="breadcrumb"><span>Mi espacio</span><ChevronRight size={13}/><strong>{title}</strong></div>
      <div className="connection-controls"><Button variant="ghost" className={`online-indicator ${online?'':'offline'}`} onClick={()=>setQueueOpen(true)}><span className="status-dot"/>{online?'Online':'Modo Offline (Sin señal)'}</Button>
        <label className="demo-switch" title="Simular corte o recuperación de conexión"><Switch aria-label="Simular modo offline" checked={simulateOffline} onCheckedChange={setSimulateOffline}/><span>Simular offline</span></label>
        <Button className="sync-button" variant="outline" disabled={!online||syncing} onClick={()=>void sync()}><RefreshCw className={syncing?'animate-spin':''}/>{syncing?'Sincronizando…':'Sincronizar ahora'}</Button>
        <Button variant="ghost" size="icon" className="queue-button" aria-label={`Cola Offline, ${count} cambios pendientes`} title="Cola Offline" onClick={()=>setQueueOpen(true)}><CloudUpload/>{count>0&&<span className="count-badge">{count}</span>}</Button>
      </div><div className="profile"><div className="avatar">{session?session.user.nombre_completo.split(/\s+/).slice(0,2).map(part=>part[0]).join('').toUpperCase():'AC'}</div><div><strong>{session?session.user.nombre_completo:'Andriely Casallas'}</strong><small>{session?activeRole:role}</small></div><Button size="sm" variant="outline" aria-label={session?'Cerrar sesión':'Iniciar sesión o registrarse'} onClick={()=>session?logout():setAuthOpen(true)}>{session?'Salir':'Acceder'}</Button></div>
    </header>
    {!online&&<div className="offline-banner"><WifiOff size={17}/><strong>Modo Offline (Sin señal)</strong><span>{connected?'Conexión simulada.':'Sin conexión.'} {count} cambios pendientes.</span><Button variant="ghost" onClick={()=>setQueueOpen(true)}>Ver cola <ChevronRight/></Button></div>}
    {children}
    </div><QueueDialog open={queueOpen} onClose={()=>setQueueOpen(false)}/><AuthDialog open={authOpen} onClose={()=>setAuthOpen(false)} required={!session}/>
  </div></PersonaContext.Provider>;
}