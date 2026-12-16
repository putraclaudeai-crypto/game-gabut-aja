export const config={runtime:'edge'};
// Server uang & ikan. Secret: SERVICE_ACCOUNT = isi file JSON service account Firebase
const PID='gamegabut-d8f54';
const RODS={r1:[10000,1,1,1],r2:[75000,.8,1.8,1.15],r3:[300000,.65,3,1.3],r4:[1000000,.5,5,1.6]}; // harga, tunggu, langka, berat
const FISH=[['teri',.1,.4,6000,30,1],['nila',.3,1.5,5000,28,1],['lele',.5,2.5,4500,20,1],['koi',.5,3,35000,2.2,1],
['baronang',.3,1.2,9000,26,2],['kakap',1,6,7000,20,2],['tuna',5,25,3500,9,2],['kerapu',2,12,22000,2,2],
['barakuda',1,8,12000,26,3],['napoleon',6,30,10000,14,3],['arwana',1,4,90000,1.4,3],
['todak',25,120,2200,28,4],['marlin',50,250,2000,12,4],['hiu',29,1735,2000,1.4,4]]; // id, minKg, maxKg, harga/kg, bobot di tingkatnya, tingkat
// tiap joran punya kolam ikan sendiri: ikan tingkatnya + ikan tingkat di bawahnya yang tetap bisa didapat. Joran bawah tidak bisa dapat ikan tingkat atas.
const MIX={r1:{1:1},r2:{2:.6,1:.4},r3:{3:.5,2:.3,1:.2},r4:{4:.45,3:.25,2:.18,1:.12}};
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization,Content-Type','Access-Control-Allow-Methods':'POST,OPTIONS'};
const enc=new TextEncoder(),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),unb=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const part=s=>JSON.parse(new TextDecoder().decode(unb(s))),ALG={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
// Hiu: panjang total 1.5-5.5 m (condong ke kecil), bobot dari rumus panjang-bobot hiu putih (Kohler dkk., NOAA 1996): W=7.5763e-6*FL^3.0848, FL=0.9442*TL-5.7441 (cm)
const sharkKg=()=>{const tl=150+400*Math.random()**1.8,fl=.9442*tl-5.7441;return +(7.5763e-6*Math.pow(fl,3.0848)).toFixed(1)};
const fail=(m,c=400)=>{throw Object.assign(new Error(m),{c})};
async function user(token){const[h,p,sig]=token.split('.');if(!sig)fail('Belum login',401);
const{keys}=await(await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com',{cf:{cacheTtl:3600,cacheEverything:true}})).json();
const jwk=keys.find(k=>k.kid===part(h).kid);if(!jwk)fail('Token tidak dikenal',401);
const key=await crypto.subtle.importKey('jwk',jwk,ALG,false,['verify']),d=part(p),now=Date.now()/1000;
if(!await crypto.subtle.verify(ALG,key,unb(sig),enc.encode(h+'.'+p))||d.aud!==PID||d.iss!=='https://securetoken.google.com/'+PID||d.exp<now||!d.sub)fail('Token tidak sah, login ulang',401);
return d.sub}
let cache={t:0};
async function access(env){if(Date.now()<cache.t)return cache.v;const sa=JSON.parse(env.SERVICE_ACCOUNT),now=Date.now()/1000|0;
const body=[{alg:'RS256',typ:'JWT'},{iss:sa.client_email,scope:'https://www.googleapis.com/auth/datastore',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600}].map(o=>b64(enc.encode(JSON.stringify(o)))).join('.');
const der=Uint8Array.from(atob(sa.private_key.replace(/-----[^-]+-----|\s/g,'')),c=>c.charCodeAt(0));
const key=await crypto.subtle.importKey('pkcs8',der,ALG,false,['sign']),jwt=body+'.'+b64(await crypto.subtle.sign(ALG,key,enc.encode(body)));
const r=await(await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt})})).json();
if(!r.access_token)fail('Service account salah',500);cache={v:r.access_token,t:Date.now()+3e6};return r.access_token}
// ===== TOKO BAJU: harga (id = "indeksOpsi:nomor", sama dgn OPT di index.html) =====
const CLOTHES={'4:2':20000,'4:3':25000,'4:4':18000,'4:6':45000,'6:2':12000,'6:3':20000,'6:4':25000,'6:5':30000,'13:1':30000,'13:2':40000,'13:3':55000,'9:2':15000,'9:3':20000,'9:4':120000,'9:5':150000,'10:1':200000,'10:2':30000,'10:3':80000,'11:1':60000,'11:2':90000,'11:3':10000,'15:1':1500000,'15:2':1500000};
const OPTN=[2,4,10,10,7,10,6,10,10,6,4,4,3,4,3,3],COLORI=[3,5,7,8],CUSTOMC=16777216;
function act(s,q){const rod=RODS[s.rod],now=Date.now(),out={};
if(q.action==='land'){const h=s.hook;s.hook=null;if(!h||now-h.at<800||now-h.at>90000)fail('Ikannya lepas!');out.got=h.f;s.fish.push(h.f)}
else if(q.action==='buy'){const r=RODS[q.rod];if(!r||s.rods.includes(q.rod))fail('Tidak bisa dibeli');if(s.money<r[0])fail('Uang kurang');s.money-=r[0];s.rods.push(q.rod);s.rod=q.rod}
else if(q.action==='equip'){if(!s.rods.includes(q.rod))fail('Belum punya');s.rod=q.rod;s.bite=0}
else if(q.action==='cast'){if(!rod)fail('Beli pancingan dulu');if(s.fish.length>=20)fail('Ikan penuh (20), jual dulu');out.wait=Math.round((3000+Math.random()*5000)*rod[1]);s.bite=now+out.wait;s.hook=null}
else if(q.action==='pull'){if(!rod||!s.bite||now<s.bite-500||now>s.bite+5400)fail('Ikannya lepas!');s.bite=0;
const mx=MIX[s.rod]||MIX.r1,tw={};for(const f of FISH)tw[f[5]]=(tw[f[5]]||0)+f[4];const w=FISH.map(f=>(mx[f[5]]||0)*f[4]/tw[f[5]]);let n=Math.random()*w.reduce((a,b)=>a+b),i=0;while((n-=w[i])>0)i++;
const f=FISH[i];out.got={id:crypto.randomUUID(),t:f[0],kg:f[0]==='hiu'?sharkKg():+((f[1]+(f[2]-f[1])*Math.random()**2)*rod[3]).toFixed(2)};s.hook={f:out.got,at:now}}
else if(q.action==='sell'){const ids=new Set(q.ids),sold=s.fish.filter(f=>ids.has(f.id));if(!sold.length)fail('Ikan tidak ada');
out.sum=sold.reduce((t,f)=>t+Math.round(FISH.find(x=>x[0]===f.t)[3]*f.kg/100)*100,0);s.money+=out.sum;s.fish=s.fish.filter(f=>!ids.has(f.id))}
else if(q.action==='buyc'){const p=CLOTHES[q.id];if(!p)fail('Barang tidak dijual');s.clothes=s.clothes||[];if(s.clothes.includes(q.id))fail('Sudah dimiliki');if(s.money<p)fail('Uang kurang');s.money-=p;s.clothes.push(q.id)}
else if(q.action==='outfit'){const c=q.c;if(!Array.isArray(c)||(c.length!==15&&c.length!==16))fail('Data karakter salah');const own=s.clothes||[];for(let i=0;i<c.length;i++){const v=c[i];if(!Number.isInteger(v)||v<0)fail('Data karakter salah');if(!(v<OPTN[i]||(COLORI.includes(i)&&v>=CUSTOMC&&v<2*CUSTOMC)))fail('Data karakter salah');if(CLOTHES[i+':'+v]&&!own.includes(i+':'+v))fail('Ada pakaian yang belum dibeli')}s.char=c}
else if(q.action!=='init')fail('Aksi tidak dikenal');return out}
const W={async fetch(req,env){if(req.method==='OPTIONS')return new Response(null,{headers:CORS});
try{if(req.method!=='POST')fail('Server aktif',405);
const uid=await user((req.headers.get('Authorization')||'').slice(7)),q=await req.json(),H={Authorization:'Bearer '+await access(env)};
const url=`https://firestore.googleapis.com/v1/projects/${PID}/databases/(default)/documents/players/${uid}`;
const g=await fetch(url,{headers:H});if(!g.ok&&g.status!==404)fail('Gagal baca database',500);
const doc=g.ok?await g.json():null,raw=doc&&doc.fields&&doc.fields.s;
const s=raw?JSON.parse(raw.stringValue):{money:10000,rods:[],rod:'',fish:[],bite:0,clothes:[],char:null};
const out=act(s,q);
if(q.action!=='init'||!raw){const pre=doc?'currentDocument.updateTime='+encodeURIComponent(doc.updateTime):'currentDocument.exists=false';
const w=await fetch(url+'?'+pre,{method:'PATCH',headers:H,body:JSON.stringify({fields:{s:{stringValue:JSON.stringify(s)}}})});if(!w.ok)fail('Sedang sibuk, coba lagi',409)}
return Response.json({state:s,...out},{headers:CORS})}
catch(e){return Response.json({error:e.message},{status:e.c||500,headers:CORS})}}};
export default req=>W.fetch(req,process.env);
  
