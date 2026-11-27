import { openDB, type DBSchema } from 'idb';
import type { Catalog, Evidence, Harvest, Price, QueueItem, Snapshot } from './model';
import { seedData } from './seed';

interface CoffeeDB extends DBSchema {
  harvests: {key:string;value:Harvest};
  evidences: {key:string;value:Evidence};
  prices: {key:string;value:Price};
  queue: {key:string;value:QueueItem};
  media: {key:string;value:Blob};
  meta: {key:string;value:Catalog};
}
export function database() {
  return openDB<CoffeeDB>('cosecha-conecta-v1',1,{upgrade(db){
    db.createObjectStore('harvests',{keyPath:'id'});db.createObjectStore('evidences',{keyPath:'id'});
    db.createObjectStore('prices',{keyPath:'id'});db.createObjectStore('queue',{keyPath:'id'});
    db.createObjectStore('media');db.createObjectStore('meta');
  }});
}
export async function initialize() {
  const db = await database();
  const tx = db.transaction(['meta','harvests','evidences','prices'],'readwrite');
  if (!await tx.objectStore('meta').get('catalog')) {
    const seed = seedData();
    await tx.objectStore('meta').put(seed.catalog,'catalog');
    for(const row of seed.harvests) await tx.objectStore('harvests').put(row);
    for(const row of seed.evidences) await tx.objectStore('evidences').put(row);
    for(const row of seed.prices) await tx.objectStore('prices').put(row);
  }
  await tx.done;
  return readSnapshot();
}
export async function readSnapshot():Promise<Snapshot> {
  const db = await database();
  const tx = db.transaction(['meta','harvests','evidences','prices','queue']);
  const [harvests,evidences,prices,queue,catalog]=await Promise.all([tx.objectStore('harvests').getAll(),tx.objectStore('evidences').getAll(),tx.objectStore('prices').getAll(),tx.objectStore('queue').getAll(),tx.objectStore('meta').get('catalog')]);
  return {harvests,evidences,prices,queue:queue.sort((a,b)=>a.createdAt.localeCompare(b.createdAt)),catalog:catalog ?? {regions:[],farms:[]}};
}
export async function replaceServerSnapshot(snapshot:Pick<Snapshot,'catalog'|'harvests'|'evidences'|'prices'>) {
  const db=await database();
  const tx=db.transaction(['meta','harvests','evidences','prices'],'readwrite');
  for(const storeName of ['harvests','evidences','prices'] as const) {
    const store=tx.objectStore(storeName);
    for(const row of await store.getAll()) {
      if(row.serverId!==undefined&&row.syncStatus==='synced') await store.delete(row.id);
    }
  }
  await tx.objectStore('meta').put(snapshot.catalog,'catalog');
  for(const row of snapshot.harvests) await tx.objectStore('harvests').put(row);
  for(const row of snapshot.evidences) await tx.objectStore('evidences').put(row);
  for(const row of snapshot.prices) await tx.objectStore('prices').put(row);
  await tx.done;
}
export async function saveChange(kind:QueueItem['kind'],payload:Harvest|Evidence|Price,label:string,blob?:Blob) {
  const db = await database();
  const tx=db.transaction(['harvests','evidences','prices','queue','media'],'readwrite');
  const pending={...payload,syncStatus:'pending' as const};
  if(kind==='harvest'||kind==='phase') await tx.objectStore('harvests').put(pending as Harvest);
  if(kind==='evidence') { await tx.objectStore('evidences').put(pending as Evidence); if(blob && 'mediaId' in payload && payload.mediaId) await tx.objectStore('media').put(blob,payload.mediaId); }
  if(kind==='price') {
    const price=pending as Price; await tx.objectStore('prices').put(price);
    const h=await tx.objectStore('harvests').get(price.harvestId);
    if(h) await tx.objectStore('harvests').put({...h,price:price.perKg,syncStatus:'pending'});
  }
  await tx.objectStore('queue').put({id:crypto.randomUUID(),entityId:payload.id,kind,label,payload:pending,createdAt:new Date().toISOString(),attempts:0});
  await tx.done;
}
export async function mediaBlob(id:string) { return (await database()).get('media',id); }
export async function cacheDemoPhoto(url:string) {
  const db=await database(); if(await db.get('media','demo-farm-photo')) return;
  const response=await fetch(url); if(!response.ok) return;
  await db.put('media',await response.blob(),'demo-farm-photo');
}
export async function clearDemoData() {
  const db=await database();
  const tx=db.transaction(['harvests','evidences','prices','queue','media'],'readwrite');
  const queue=await tx.objectStore('queue').getAll();
  const evidences=await tx.objectStore('evidences').getAll();
  const prices=await tx.objectStore('prices').getAll();
  const protectedIds=new Set([...evidences,...prices].filter(r=>!r.id.startsWith('demo-')||r.syncStatus==='pending').map(r=>r.harvestId));
  for(const q of queue) { protectedIds.add(q.entityId); if('harvestId' in q.payload) protectedIds.add(q.payload.harvestId); }
  for(const h of await tx.objectStore('harvests').getAll()) {
    if(h.id.startsWith('demo-') && h.syncStatus==='synced' && !protectedIds.has(h.id)) {
      await tx.objectStore('harvests').delete(h.id);
      for(const e of evidences.filter(e=>e.harvestId===h.id)) await tx.objectStore('evidences').delete(e.id);
      for(const p of prices.filter(p=>p.harvestId===h.id)) await tx.objectStore('prices').delete(p.id);
    }
  }
  await tx.done;
}