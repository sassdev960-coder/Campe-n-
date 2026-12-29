/* LaYayo | Adaptador de conexión para frontend HTML/CSS/JS. Sesión solo en memoria.
   La clave anon identifica la aplicación. El JWT del usuario autoriza las RPC.
   No usar localStorage como alternativa cuando falla Supabase. */
(function(root){
'use strict';
const URL_SUPABASE='https://wzixsohxprcobfsmiksf.supabase.co';
const ANON_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind6aXhzb2h4cHJjb2Jmc21pa3NmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE0Njg1MjUsImV4cCI6MjA5NzA0NDUyNX0.xBVJVEKVBoKjVzOt9TtrDtD1XkAMriq-de4yZdV9nHE';
class LayayoAPI {
 #session=null; #refreshing=null; #generation=0;
 async #request(path,{body,token=ANON_KEY,timeout=15000}={}) {
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),timeout);
  try {
   const response=await fetch(URL_SUPABASE+path,{method:'POST',headers:{apikey:ANON_KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body??{}),signal:ctl.signal,cache:'no-store',credentials:'omit'});
   const text=await response.text(); let data=null; try{data=text?JSON.parse(text):null;}catch{}
   if(!response.ok){const error=new Error(data?.message||data?.msg||data?.error_description||'No se pudo completar la solicitud ('+response.status+').');error.status=response.status;error.code=data?.code;throw error;}
   return data;
  } catch(err){if(err.name==='AbortError')throw new Error('Tiempo de conexión agotado. Si era una escritura, reintenta con el mismo identificador.');throw err;}
  finally{clearTimeout(timer);}
 }
 #accept(data){if(!data?.access_token||!data?.refresh_token)throw new Error('Sesión inválida.');this.#session={access:data.access_token,refresh:data.refresh_token,expires:Date.now()+Number(data.expires_in||3600)*1000};}
 async login(email,password){
  this.#session=null;this.#refreshing=null;const generation=++this.#generation;
  const data=await this.#request('/auth/v1/token?grant_type=password',{body:{email:email.trim(),password}});
  if(generation!==this.#generation)throw new Error('Acceso cancelado.');
  this.#accept(data);
  try{return await this.state();}catch(error){if(generation===this.#generation)this.#session=null;throw error;}
 }
 async #token(){
  if(!this.#session)throw new Error('Inicia sesión.');
  if(Date.now()<this.#session.expires-60000)return this.#session.access;
  if(!this.#refreshing){const generation=this.#generation;this.#refreshing=(async()=>{
   const data=await this.#request('/auth/v1/token?grant_type=refresh_token',{body:{refresh_token:this.#session.refresh}});
   if(generation!==this.#generation)throw new Error('Sesión cerrada.');this.#accept(data);return this.#session.access;
  })();}
  const pending=this.#refreshing;try{return await pending;}catch(error){if(this.#refreshing===pending)this.#session=null;throw error;}finally{if(this.#refreshing===pending)this.#refreshing=null;}
 }
 async state(){const generation=this.#generation;const token=await this.#token();const data=await this.#request('/rest/v1/rpc/layayo_estado',{token});if(generation!==this.#generation)throw new Error('Sesión cerrada o cambiada.');if(!data?.currentUser||!Array.isArray(data.products))throw new Error('Respuesta de LaYayo inválida.');return data;}
 async operation(requestId,action,payload){
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requestId||''))throw new Error('Se requiere UUID de solicitud. Conserva el mismo UUID al reintentar.');
  const token=await this.#token();return this.#request('/rest/v1/rpc/layayo_operacion',{token,body:{p_request_id:requestId,p_action:action,p_data:payload}});
 }
 async logout(){const token=this.#session?.access;this.#generation++;this.#session=null;this.#refreshing=null;if(token)await this.#request('/auth/v1/logout?scope=local',{token});}
}
if(typeof module==='object'&&module.exports)module.exports=LayayoAPI;else root.LayayoAPI=LayayoAPI;
})(typeof globalThis!=='undefined'?globalThis:this);
