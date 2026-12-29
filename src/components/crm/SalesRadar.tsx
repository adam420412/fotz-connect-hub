import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { decodeRadar } from "@/lib/salesRadar";
import RadarView from "./RadarView";
import type {Lead,Deal,ContactHistory,CreateLeadInput} from "@/hooks/useCRM";

type Props={userId:string;leads:Lead[];deals?:Deal[];history:ContactHistory[];edit:(id:string)=>void;create:(v:CreateLeadInput)=>Promise<unknown>};
export default function SalesRadar({userId,...props}:Props){
 const cache=useQueryClient();
 const q=useQuery({queryKey:["radar-27",userId],gcTime:0,retry:1,queryFn:async()=>{
   const r=await supabase.from("crm_atlas").select("key,payload").like("key","radar:27:%").order("key");
   if(r.error)throw r.error;
   const data=decodeRadar(r.data);
   const meta=r.data.find(d=>d.key==="radar:27:returns")?.payload as {rytm?:string};
   const rytm=meta?.rytm&&/^https:\/\/[a-z\d.-]+\.chatgpt\.site\/?$/i.test(meta.rytm)?meta.rytm:undefined;
   return {data,rytm};
 }});
 if(q.isPending)return <p>Wczytywanie radaru…</p>;
 if(q.isError)return <p role="alert">Nie udało się odczytać danych radaru. <button className="underline" onClick={()=>q.refetch()}>Spróbuj ponownie</button></p>;
 return <RadarView {...props} {...q.data} refresh={()=>{q.refetch();for(const key of ["leads","contact_history","deals"])cache.invalidateQueries({queryKey:[key]})}}/>;
}
