import type { Snapshot } from './model';
export function seedData(): Snapshot {
  const farms = [
    {name:'La Esperanza',region:'Huila',owner:'Andriely Casallas'},
    {name:'El Porvenir',region:'Nariño',owner:'Daniel Muñoz'},
    {name:'Las Brisas',region:'Cauca',owner:'Valentina Rojas'},
    {name:'Monte Verde',region:'Antioquia',owner:'Camilo Restrepo'},
    {name:'La Primavera',region:'Tolima',owner:'María Torres'},
    {name:'Alto del Sol',region:'Santander',owner:'Luis García'},
  ];
  const names = ['Cosecha de noviembre','Microlote de altura','Selección especial','Lote origen Antioquia','Cosecha de temporada','Reserva de la finca'];
  const varieties = ['Castillo','Caturra','Colombia','Bourbon rosado','Castillo','Geisha'];
  const weights = [1250,875,625,2100,1500,500];
  const prices = [12800,14200,15600,13200,13800,18500];
  const harvests = farms.map((farm,i) => ({ id:`demo-h-${i}`,name:names[i] ?? 'Cosecha', farm:farm.name, region:farm.region, owner:farm.owner, variety:varieties[i] ?? 'Castillo', kg:weights[i] ?? 1250, phase:i+1, price:prices[i] ?? 12800, syncStatus:'synced' as const, createdAt:'2026-11-25T10:00:00Z' }));
  return {
    catalog:{regions:farms.map(f=>f.region),farms}, harvests,queue:[],
    evidences: harvests.flatMap((h,i)=>[
      {id:`demo-note-${i}`,harvestId:h.id,type:'text' as const,text:['Recolección selectiva de cerezas maduras. Buen clima y excelente calidad.','Fermentación controlada: 36 horas. Altitud: 1.850 m.','Humedad final: 11,2 %. Secado al sol en marquesina.','Recepción y pesaje verificados. Sacos identificados por origen.','Documentación de origen y calidad lista para embarque.','Lote recibido en destino. Calidad aprobada por el comprador.'][i] ?? '',createdAt:'2026-11-26T14:30:00Z',syncStatus:'synced' as const},
      {id:`demo-photo-${i}`,harvestId:h.id,type:'photo' as const,text:'Cafetales · registro de la finca',mediaId:'demo-farm-photo',createdAt:'2026-11-25T12:00:00Z',syncStatus:'synced' as const},
    ]),
    prices: harvests.flatMap(h=> Array.from({length:h.phase},(_,i)=>({id:`demo-price-${h.id}-${i}`,harvestId:h.id,perKg:h.price-((h.phase-i-1)*400),role:['Productor','Intermediario','Centro de Acopio','Centro de Acopio','Exportadora','Comprador Exterior'][i] ?? 'Productor', date:`2026-11-${20+i}T10:00:00Z`,syncStatus:'synced' as const}))),
  };
}