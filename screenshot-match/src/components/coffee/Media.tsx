import { useEffect, useState } from 'react';
import { mediaBlob } from '@/offline/db';
import type { Evidence } from '@/offline/model';
import { ImageOff, LoaderCircle, FileText } from 'lucide-react';
export function LocalMedia({evidence}:{evidence:Evidence}) {
  const [url,setUrl]=useState('');const [loading,setLoading]=useState(true);
  useEffect(()=>{let objectUrl='';let active=true;setLoading(true);
    if(evidence.remoteUrl){setUrl(evidence.remoteUrl);setLoading(false);}
    else if(evidence.mediaId) void mediaBlob(evidence.mediaId).then(blob=>{if(blob&&active){objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);}if(active)setLoading(false);}).catch(()=>setLoading(false));
    else setLoading(false);
    return()=>{active=false;if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[evidence.mediaId]);
  if(evidence.type==='text')return <div className="note-preview"><FileText size={22}/><p>{evidence.text}</p></div>;
  if(loading)return <div className="media-placeholder"><LoaderCircle className="animate-spin"/></div>;
  if(!url)return <div className="media-placeholder"><ImageOff/><span>Evidencia no disponible en este dispositivo</span></div>;
  if(evidence.type==='audio')return <div className="audio-preview"><span>Nota de voz</span><audio controls src={url} preload="metadata"/></div>;
  return <img className="evidence-photo" src={url} alt={evidence.text||'Foto de la cosecha'}/>;
}