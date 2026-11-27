import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { cacheDemoPhoto, clearDemoData, initialize, readSnapshot, replaceServerSnapshot, saveChange } from './db';
import { synchronize } from './syncQueue';
import { registerOfflineShell } from './pwa';
import type { Evidence, Harvest, Price, QueueItem, Snapshot } from './model';
import farmAsset from '@/assets/coffee-farm.asset.json';
import { API_URL, CafeApi, type ApiParticipant, type AuthSession } from './api';

const SESSION_KEY = 'cosecha-conecta-api-session';
const api = new CafeApi(API_URL);

function storedSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  const saved = localStorage.getItem(SESSION_KEY);
  if (!saved) return null;
  try {
    const value: unknown = JSON.parse(saved);
    if (value && typeof value === 'object' && 'token' in value && typeof value.token === 'string' &&
      'user' in value && value.user && typeof value.user === 'object') return value as AuthSession;
  } catch {
    localStorage.removeItem(SESSION_KEY);
  }
  return null;
}

function useStore() {
  const [data,setData]=useState<Snapshot|null>(null);
  const [error,setError]=useState('');
  const [session,setSession]=useState<AuthSession|null>(null);
  const [authReady,setAuthReady]=useState(false);
  const [remoteReady,setRemoteReady]=useState(true);
  const [participants,setParticipants]=useState<ApiParticipant[]>([]);
  const [connected,setConnected]=useState(true);
  const [simulateOffline,setSimulateOffline]=useState(false);
  const [syncing,setSyncing]=useState(false);
  const busy=useRef(false);
  const online=connected&&!simulateOffline;
  const refresh=async()=>setData(await readSnapshot());
  const loadRemote=async(token:string)=>{
    const snapshot=await api.loadSnapshot(token);
    await clearDemoData();
    await replaceServerSnapshot(snapshot);
    setParticipants(snapshot.participants);
    await refresh();
  };
  const login=async(email:string,password:string)=>{
    const result=await api.login(email,password);
    const next={token:result.token,user:result.user};
    await loadRemote(next.token);
    localStorage.setItem(SESSION_KEY,JSON.stringify(next));
    setSession(next);
    setRemoteReady(true);
  };
  const register=async(payload:Parameters<CafeApi['register']>[0])=>{
    await api.register(payload);
    await login(payload.email,payload.password);
  };
  const regions=useCallback(()=>api.regions(),[]);
  const createFarm=async(payload:Parameters<CafeApi['createFarm']>[1])=>{
    if(!session)throw new Error('Inicia sesión con el backend para crear una finca.');
    await api.createFarm(session.token,payload);
    try {await loadRemote(session.token);return true;}
    catch(error) {toast.error('La finca se creó, pero no se pudo actualizar el catálogo.',{description:error instanceof Error?error.message:undefined});return false;}
  };
  const logout=()=>{
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setRemoteReady(false);
    setParticipants([]);
  };
  const sync=async()=>{
    if(!online){toast('Sin señal. Tus cambios están seguros en este dispositivo.');return;}
    if(!session){toast('Inicia sesión para sincronizar con el backend.');return;}
    if(busy.current)return;
    busy.current=true;setSyncing(true);
    try {const result=await synchronize(API_URL,session.token);await refresh();
      if(result.pending) toast.warning('Hay cambios pendientes',{description:`${result.pending} cambios siguen guardados en este dispositivo. Revisa el detalle en la cola e inténtalo de nuevo.`});
      else if(result.sent) toast.success(`${result.sent} cambios sincronizados`);
      else toast.success('Todo está al día');
    } catch(error) {toast.error('No se pudo sincronizar. Tus datos locales se conservan.',{description:error instanceof Error?error.message:undefined});}
    finally {busy.current=false;setSyncing(false);}
  };
  useEffect(()=>{
    let active=true;
    setConnected(navigator.onLine);
    initialize().then(snapshot=>{if(active)setData(snapshot);return cacheDemoPhoto(farmAsset.url);}).then(async()=>{
      if(active)await refresh();
      const restored=storedSession();
      if(active&&restored){
        setRemoteReady(false);
        setSession(restored);
        await loadRemote(restored.token);
        if(active)setRemoteReady(true);
      }
    }).catch(error=>{if(active)setError(error instanceof Error?`No se pudo preparar el espacio local o cargar los datos del backend: ${error.message}`:'No se pudo abrir el almacenamiento del dispositivo.');}).finally(()=>{if(active)setAuthReady(true);});
    void registerOfflineShell().catch(()=>{});
    const update=()=>setConnected(navigator.onLine);
    const onFocus=()=>{void refresh().catch(()=>{});};
    window.addEventListener('online',update);window.addEventListener('offline',update);window.addEventListener('focus',onFocus);
    return()=>{active=false;window.removeEventListener('online',update);window.removeEventListener('offline',update);window.removeEventListener('focus',onFocus);};
  },[]);
  const ready=data!==null;
  useEffect(()=>{if(online&&ready&&session&&remoteReady)void sync();},[online,ready,session,remoteReady]);
  const persist=async(kind:QueueItem['kind'],record:Harvest|Evidence|Price,label:string,blob?:Blob)=>{
    try {await saveChange(kind,record,label,blob);await refresh();toast.success('Guardado en tu dispositivo',{description:'Tu cambio está en la cola de sincronización.'});return true;}
    catch {toast.error('No se pudo guardar',{description:'Revisa el espacio del dispositivo. No cierres el formulario; tu cambio aún no está guardado.'});return false;}
  };
  const clearDemo=async()=>{try{await clearDemoData();await refresh();toast.success('Ejemplos eliminados. Tus cambios personales se conservaron.');}catch{toast.error('No se pudieron limpiar los ejemplos.');}};
  return {data,error,session,authReady,participants,login,register,regions,logout,createFarm,online,connected,simulateOffline,setSimulateOffline,syncing,sync,persist,refresh,clearDemo};
}
type Store=ReturnType<typeof useStore>;
const OfflineContext=createContext<Store|null>(null);
export function OfflineProvider({children}:{children:ReactNode}) {const store=useStore();return <OfflineContext.Provider value={store}>{children}</OfflineContext.Provider>;}
export function useOffline(){const store=useContext(OfflineContext);if(!store)throw new Error('OfflineProvider required');return store;}