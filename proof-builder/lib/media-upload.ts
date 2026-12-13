import { apiClient } from "./api/client";
type Ticket={objectId:string;uploadUrl:string;uploadMethod?:string;formData?:Record<string,string>;requiredHeaders?:Record<string,string>;expiresAt?:string;uploaded?:boolean};
const tickets=new WeakMap<File,Map<string,Ticket>>();
// Some systems leave File.type empty for videos (notably .mov); the API needs the real type.
const EXTENSION_TYPES:Record<string,string>={mp4:"video/mp4",m4v:"video/mp4",webm:"video/webm",mov:"video/quicktime"};
export function fileMimeType(file:File){return file.type||EXTENSION_TYPES[file.name.split(".").pop()?.toLowerCase()??""]||"application/octet-stream";}
/** Reuse the same object on retry, including when completion's response was lost. */
export async function uploadMedia(path:string,file:File,metadata:Record<string,string>={}) {
  let paths=tickets.get(file);if(!paths){paths=new Map();tickets.set(file,paths);}
  let ticket=paths.get(path);
  if(!ticket||(!ticket.uploaded&&ticket.expiresAt&&Date.parse(ticket.expiresAt)<Date.now())){const r=await apiClient(path+"/upload-url",{method:"POST",body:JSON.stringify({filename:file.name,mimeType:fileMimeType(file),sizeBytes:file.size,...(path.includes("/media")?metadata:{})})});ticket=r.data as Ticket;paths.set(path,ticket);}
  if(!ticket.uploaded){let response:Response;if(ticket.uploadMethod==="POST"){const form=new FormData();Object.entries(ticket.formData??{}).forEach(([k,v])=>form.append(k,String(v)));form.append("file",file);response=await fetch(ticket.uploadUrl,{method:"POST",body:form});}else response=await fetch(ticket.uploadUrl,{method:"PUT",headers:ticket.requiredHeaders??{"Content-Type":fileMimeType(file)},body:file});if(!response.ok)throw Error(`Upload failed (${response.status}). Please retry.`);ticket.uploaded=true;}
  return apiClient(path+"/"+ticket.objectId+"/complete",{method:"POST",body:JSON.stringify(metadata)});
}
