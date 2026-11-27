export function refusesWorker(host:string,prod:boolean,iframe:boolean,off:boolean) {
  const name=host.toLowerCase();
  const platform=['lovable.app','gpt-eng.com','gptengineer.run'].some(d=>name.endsWith(`.${d}`));
  const label=name.split('.')[0] ?? '';
  return !prod || iframe || off || (platform && (/^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/.test(label) || /^project--.+-dev$/.test(label))) || ['lovableproject.com','lovableproject-dev.com','beta.lovable.dev'].some(d=>name===d||name.endsWith(`.${d}`));
}
export async function registerOfflineShell() {
  if(!('serviceWorker' in navigator)) return;
  if(refusesWorker(window.location.hostname,import.meta.env.PROD,window.self!==window.top,new URLSearchParams(window.location.search).get('sw')==='off')) {
    const registrations=await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.filter(r=>[r.active,r.waiting,r.installing].some(w=>w && new URL(w.scriptURL).pathname==='/sw.js')).map(r=>r.unregister()));return;
  }
  const {registerSW}=await import('virtual:pwa-register');
  registerSW({immediate:true,onRegisteredSW:(_url,registration)=>{
    if(!registration)return;
    void caches.open(`workbox-runtime-${registration.scope}`).then(async cache=>{if(!await cache.match(location.pathname)) await cache.add(location.pathname);}).catch(()=>{});
  }});
}