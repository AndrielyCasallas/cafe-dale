import { createFileRoute } from "@tanstack/react-router";
import { HarvestsScreen } from '@/components/coffee/Screens';

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  validateSearch:(s:Record<string,unknown>)=>({q:typeof s['q']==='string'?s['q']:'',region:typeof s['region']==='string'?s['region']:'',phase:typeof s['phase']==='string'?s['phase']:'',view:typeof s['view']==='string'?s['view']:'grid'}),
  head:()=>({meta:[{title:'Mis cosechas | Cosecha Conecta'},{name:'description',content:'Tu espacio cafetero para registrar cosechas, fases, precios y evidencias incluso sin señal.'},{property:'og:title',content:'Mis cosechas | Cosecha Conecta'},{property:'og:description',content:'Del cuidado de tu finca al siguiente destino. Cada grano cuenta.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),
  component: Index,
});

// IMPORTANT: Replace this placeholder. See ./README.md for routing conventions.
function Index() {
  const search=Route.useSearch();const navigate=Route.useNavigate();
  return <HarvestsScreen filters={search} onFilters={next=>void navigate({search:prev=>({...prev,...next}),replace:true})}/>;
}
