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
// ===== TARUHAN UNO: uang dititip di bets/{mid}, cair kalau mayoritas pemain sepakat siapa pemenangnya =====
const STAKES=[100000,500000,1000000],DOCS=`projects/${PID}/databases/(default)/documents`,FS='https://firestore.googleapis.com/v1/';
async function bet(uid,q,H){
if(!/^[0-9a-f-]{36}$/.test(q.mid||''))fail('Taruhan tidak sah');
for(let tryNo=0;tryNo<6;tryNo++){
const docs={},read=async path=>{const r=await fetch(FS+DOCS+'/'+path,{headers:H});if(!r.ok&&r.status!==404)fail('Gagal baca database',500);const d=r.ok?await r.json():null,raw=d&&d.fields&&d.fields.s;return docs[path]={d,v:raw?JSON.parse(raw.stringValue):null,dirty:false}};
const me=await read('players/'+uid);if(!me.v)fail('Data pemain belum ada');
const pot=await read('bets/'+q.mid);let b=pot.v;const out={left:0};
const give=async(id,n)=>{const x=docs['players/'+id]||await read('players/'+id);if(x.v){x.v.money+=n;x.dirty=true}};
const finish=async(ids,winner)=>{const share=Math.floor(b.amt*Object.keys(b.p).length/ids.length);for(const id of ids)await give(id,share);b.done=1;b.w=winner||''};
const alive=()=>Object.keys(b.p).filter(id=>!b.q[id]);
const settle=async()=>{const a=alive(),all=Object.keys(b.p);
if(!a.length)return finish(all);
if(a.length===1&&all.length>1)return finish(a,a[0]);
const n={};for(const id of a)if(b.v[id])n[b.v[id]]=(n[b.v[id]]||0)+1;
const top=Object.keys(n).find(g=>n[g]>a.length/2);
if(top){const w=a.find(id=>b.p[id]===top);return finish(w?[w]:a,w)}
const voted=a.filter(id=>b.v[id]).length;
if(voted===a.length)return finish(a);
out.left=a.length-voted};
if(q.action==='bet'){
if(!STAKES.includes(q.amt)||typeof q.gid!=='string'||!q.gid||q.gid.length>64)fail('Taruhan tidak sah');
if(!b)b={amt:q.amt,at:Date.now(),p:{},v:{},q:{},done:0};
if(!b.p[uid]){if(b.done||b.amt!==q.amt||Object.keys(b.p).length>=4||Object.values(b.p).includes(q.gid))fail('Taruhan tidak bisa dipasang');
if(me.v.money<q.amt)fail('Uang kurang');me.v.money-=q.amt;me.dirty=true;b.p[uid]=q.gid;pot.dirty=true}}
else if(b&&b.p[uid]&&!b.done){
if(q.action==='betquit'){b.q[uid]=1;delete b.v[uid];pot.dirty=true;await settle()}
else if(q.action==='betwin'){if(!b.q[uid]){b.v[uid]=String(q.wid).slice(0,64);pot.dirty=true;await settle()}}
else if(Date.now()-b.at>18e5){const a=alive(),c=[...new Set(a.map(id=>b.v[id]).filter(Boolean))],w=c.length===1&&a.find(id=>b.p[id]===c[0]);
await finish(w?[w]:a.length?a:Object.keys(b.p),w);pot.dirty=true}}
if(pot.dirty)pot.v=b;
out.won=!!(b&&b.done&&b.w===uid);
const writes=Object.entries(docs).filter(([,x])=>x.dirty).map(([path,x])=>({update:{name:DOCS+'/'+path,fields:{s:{stringValue:JSON.stringify(x.v)}}},currentDocument:x.d?{updateTime:x.d.updateTime}:{exists:false}}));
if(writes.length){const w=await fetch(FS+DOCS+':commit',{method:'POST',headers:H,body:JSON.stringify({writes})});if(!w.ok){await new Promise(r=>setTimeout(r,150+Math.random()*350));continue}}
return{state:me.v,...out}}
fail('Sedang sibuk, coba lagi',409)}
const W={async fetch(req,env){if(req.method==='OPTIONS')return new Response(null,{headers:CORS});
try{if(req.method!=='POST')fail('Server aktif',405);
const uid=await user((req.headers.get('Authorization')||'').slice(7)),q=await req.json(),H={Authorization:'Bearer '+await access(env)};
if(['bet','betwin','betquit','betback'].includes(q.action))return Response.json(await bet(uid,q,H),{headers:CORS});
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
