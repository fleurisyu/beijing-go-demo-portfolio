// The new project's Auth Admin credential remains inside its own function runtime.
Deno.serve(async (request) => {
  const result = (status: number) => new Response(null,{status,headers:{"cache-control":"no-store"}});
  if (request.method !== "POST") return result(405);
  const bearer = request.headers.get("authorization");
  if (!bearer?.startsWith("Bearer ")) return result(401);
  const input = await request.json().catch(()=>null);
  if (input?.confirm !== "DELETE") return result(400);
  const base=Deno.env.get("SUPABASE_URL"), anon=Deno.env.get("SUPABASE_ANON_KEY"), service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!base||!anon||!service)return result(503);
  const signal=AbortSignal.timeout(7500);
  try {
    const identity=await fetch(base+"/auth/v1/user",{headers:{apikey:anon,authorization:bearer},signal});
    if(!identity.ok)return result(identity.status===401||identity.status===403?401:503);
    const user=await identity.json();
    if(typeof user.id!=="string"||!/^[a-f\d-]{36}$/i.test(user.id)||!user.email_confirmed_at)return result(403);
    const owner=await fetch(base+"/rest/v1/rpc/is_admin_owner",{method:"POST",headers:{apikey:anon,authorization:bearer,"content-type":"application/json"},body:"{}",signal});
    if(!owner.ok)return result(503);
    if(await owner.json()!==false)return result(403);
    const deleted=await fetch(base+"/auth/v1/admin/users/"+user.id,{method:"DELETE",headers:{apikey:service,authorization:"Bearer "+service,"content-type":"application/json"},body:JSON.stringify({should_soft_delete:false}),signal});
    return result(deleted.ok?204:503);
  }catch{return result(503);}
});
