// Plays the real page at high speed with drawing off: scripted wins, then random moves until every kind of result has been animated.
// usage: playthrough.js <win-cell|win-clot|random-cell|random-clot|every-cell|every-clot>   (prints no solutions)
const {chromium}=require('playwright');(async()=>{const job=process.argv[2],ch=job.split('-')[1];const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:900,height:640}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()==='error'&&!/ERR_|fonts/.test(m.text())&&errs.push(m.text()));
await p.addInitScript(()=>{window.quick=()=>{game.stage.skip=true;const f=()=>{for(let i=0;i<14;i++)game.stage.frame(.05);setTimeout(f,0)};f()}});
await p.goto('http://127.0.0.1:8123/index.html');await p.waitForSelector('#go-cell');await p.evaluate(()=>quick());await p.click('#go-'+ch);
const play=()=>p.waitForFunction(()=>!game.busy,null,{timeout:20000});
if(job.startsWith('win')){const {wins}=await p.evaluate(async()=>{const r=await import('./js/rules.js');return{wins:r.solve(game.g.s).wins.slice(0,1)}});
 for(const m of wins[0]){const [i,s]=m.split('>');await p.evaluate(([i,s])=>{game.move(i,s)},[i,s]);await play()}
 await p.waitForSelector('#card:not([hidden])');console.log(job,'| end card:',await p.innerText('#card h1'),'|',await p.innerText('#card p:last-of-type'));}
else if(job.startsWith('every')){const out=await p.evaluate(async ch=>{const r=await import('./js/rules.js'),routes={},seen=new Set();let layer=[[game.g.s,[]]];
  for(let d=0;d<6&&layer.length&&seen.size<6000;d++){const next=[];for(const [s,path] of layer)if(!s.done)for(const i of Object.keys(r.ITEMS[ch]))for(const k of r.spots(s)){if(!r.count(s,i))continue;const o=r.act(s,i,k),key=JSON.stringify(o.state),pp=[...path,[i,k]];routes[o.fx]??=pp;if(!seen.has(key)){seen.add(key);next.push([o.state,pp])}}layer=next}
  const start=structuredClone(game.g.s);let n=0;for(const path of Object.values(routes)){game.begin(ch,{ch,s:structuredClone(start),log:[],hints:0,level:-1,base:'',secs:0});for(const [i,k] of path){await game.move(i,k);n++}}return{kinds:Object.keys(routes).sort(),n}},ch);console.log(job,'| played',out.kinds.length,'kinds of result in',out.n,'moves:',out.kinds.join(' '))}
else{const seen=await p.evaluate(async ch=>{const r=await import('./js/rules.js'),seen={},st=game.stage,play=st.play.bind(st);st.play=(fx,...a)=>{seen[fx]=(seen[fx]||0)+1;return play(fx,...a)};const t0=performance.now();let dead=0;
  while(performance.now()-t0<24000){if(game.g.s.done||!document.getElementById('card').hidden)game.begin(ch);const s=game.g.s,o=[];for(const i of Object.keys(r.ITEMS[ch]))for(const k of r.spots(s))if(r.count(s,i)){const fx=r.act(s,i,k).fx;o.push([i,k,seen[fx]||0])}
   o.sort((a,b)=>a[2]-b[2]+(Math.random()-.5)*1.5);await game.move(o[0][0],o[0][1]);if(document.getElementById('again').classList.contains('call')){dead++;document.getElementById('again').click()}
   const S=st.S;for(const k in S)if(!Number.isFinite(S[k].x))throw Error('broken spring '+k)}
  return{seen,dead}},ch);
 const src=require('fs').readFileSync(__dirname+'/../js/rules.js','utf8'),part=ch==='cell'?src.slice(src.indexOf('function cell('),src.indexOf('function clot(')):src.slice(src.indexOf('function clot('),src.indexOf('export function solve'));
 const all=new Set([...part.matchAll(/(?:out|win)\((?:[^'()]*(?:\([^)]*\))?[^'()]*\?\s*)?'(\w+)'/g)].map(m=>m[1]).filter(x=>x!=='plug'&&!/ /.test(x)));const miss=[...all].filter(f=>!seen.seen[f]);
 console.log(job,'|',Object.values(seen.seen).reduce((a,b)=>a+b,0),'moves |',Object.keys(seen.seen).length,'kinds of result | dead ends caught',seen.dead,'| not reached:',miss.join(',')||'none');}
console.log(job,'errors:',errs.length?[...new Set(errs)]:'none');await b.close();if(errs.length)process.exit(1)})().catch(e=>{console.log('FAIL',process.argv[2],e.message.slice(0,500));process.exit(1)})
