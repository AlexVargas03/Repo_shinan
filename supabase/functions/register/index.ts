import {createClient} from 'npm:@supabase/supabase-js@2.120.1'
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'OPTIONS, POST'}
const reply=(status:number)=>new Response('{}',{status,headers:cors})
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return reply(200)
 if(req.method!=='POST')return reply(405)
 try{
 const {email,password,mode}=await req.json()
 if(typeof email!=='string'||email.length>160||!/^\S+@\S+\.\S+$/.test(email)||typeof password!=='string'||password.length<8||password.length>128)return reply(400)
 const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
 const admin=createClient(Deno.env.get('SUPABASE_URL')!,key,{auth:{persistSession:false}})
 const ip=req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',').pop()||'shared'
 const k=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key+ip+Math.floor(Date.now()/3600000))))).join('-')
 const {data}=await admin.rpc('allow_registration',{k})
 if(!data)return reply(429)
 const {error}=await admin.auth.admin.createUser({email:email.trim(),password,email_confirm:true,user_metadata:{mode:mode==='creator'?'creator':'buyer'}})
 return reply(error?400:200)
 }catch{return reply(400)}
})
