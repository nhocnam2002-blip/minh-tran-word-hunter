'use strict';
const crypto=require('node:crypto');

module.exports=function createMfa({env,fail,supabase,consumeBudget}){
  const key=()=>crypto.createHash('sha256').update('reasy-mfa-v1\0'+env.SESSION_SECRET).digest();
  function seal(data){
    const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key(),iv);
    const encrypted=Buffer.concat([cipher.update(JSON.stringify(data),'utf8'),cipher.final()]);
    return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url');
  }
  function open(token){
    try{
      if(typeof token!=='string'||token.length>12000)throw Error();
      const raw=Buffer.from(token,'base64url'),cipher=crypto.createDecipheriv('aes-256-gcm',key(),raw.subarray(0,12));
      cipher.setAuthTag(raw.subarray(12,28));
      const data=JSON.parse(Buffer.concat([cipher.update(raw.subarray(28)),cipher.final()]).toString('utf8'));
      if(data.expires<=Date.now())throw Error();
      return data;
    }catch{fail('Verification expired. Sign in again.',401);}
  }
  const verifiedFactors=user=>(user.factors||[]).filter(f=>f.factor_type==='totp'&&f.status==='verified');
  async function begin(result,user,role,body){
    if(!result.access_token)fail('Sign in again before setting up verification.',401);
    const current=await supabase('user','GET',undefined,false,result.access_token);
    if(current.id!==user.id)fail('Account verification failed.',401);
    let factor=verifiedFactors(current)[0],setup;
    if(!factor){
      if(role==='student')return null;
      for(const stale of current.factors||[]){
        if(stale.factor_type==='totp'&&stale.status==='unverified'&&stale.friendly_name==='Reasy')await supabase('factors/'+encodeURIComponent(stale.id),'DELETE',undefined,false,result.access_token);
      }
      const enrolled=await supabase('factors','POST',{factor_type:'totp',friendly_name:'Reasy'},false,result.access_token);
      if(!enrolled.id||!enrolled.totp?.secret)fail('Could not set up two-step verification.',502);
      factor=enrolled;
      setup={secret:enrolled.totp.secret,qrCode:enrolled.totp.qr_code||''};
    }
    return {mfaRequired:true,pending:seal({accessToken:result.access_token,userId:user.id,role,factorId:factor.id,adminKey:body.adminKey||'',remember:body.remember!==false,expires:Date.now()+300000}),setup};
  }
  async function verify(body){
    const pending=open(body.pending);
    if(!/^\d{6}$/.test(String(body.code||'')))fail('Enter the six-digit verification code.');
    await consumeBudget('mfa:'+pending.userId,10,300);
    const path='factors/'+encodeURIComponent(pending.factorId);
    const challenge=await supabase(path+'/challenge','POST',{},false,pending.accessToken);
    const result=await supabase(path+'/verify','POST',{challenge_id:challenge.id,code:String(body.code)},false,pending.accessToken);
    let aal;
    try{aal=JSON.parse(Buffer.from(result.access_token.split('.')[1],'base64url').toString()).aal;}catch{}
    if(aal!=='aal2')fail('Verification failed. Sign in again.',401);
    const user=await supabase('user','GET',undefined,false,result.access_token);
    if(user.id!==pending.userId||!verifiedFactors(user).some(f=>f.id===pending.factorId))fail('Verification failed. Sign in again.',401);
    return {user,pending};
  }
  return {begin,verify};
};
