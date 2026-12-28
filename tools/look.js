// usage: look.js <name> <w> <h> <chamber> <moves "item>spot,..."> ; screenshots after the listed moves
const {chromium}=require('playwright');(async()=>{const [,,name,w,h,ch,moves='',extra='']=process.argv;
const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const p=await b.newPage({viewport:{width:+w,height:+h}});p.setDefaultTimeout(90000);
p.on('pageerror',e=>console.log('PAGEERROR',e.message));p.on('console',m=>['error','warning'].includes(m.type())&&!/GPU stall|swiftshader|fonts|ERR_/i.test(m.text())&&console.log(m.type(),m.text().slice(0,400)));
await p.goto('http://127.0.0.1:8123/index.html');await p.waitForSelector('#go-cell');if(ch==='home'){await p.waitForTimeout(2500);await p.screenshot({path:`${process.env.OUT||"."}/${name}.png`});return b.close()}
const pic=async n=>{await p.evaluate(()=>{const s=game.stage;s.freeze=true;s.skip=false;const f=s.comp.render.bind(s.comp);window.shots=0;s.comp.render=d=>{f(d);window.shots++}});await p.waitForFunction(()=>window.shots>1);await p.screenshot({path:`${process.env.OUT||"."}/${n}.png`})};
await p.evaluate(()=>{game.stage.skip=true});await p.click('#go-'+ch);await p.waitForTimeout(500);
for(const m of moves.split(',').filter(Boolean)){let [i,s]=m.split('>');s=await p.evaluate(s=>{const g=game.g.s;return s==='ROOT'?g.root:s==='SUPPLY'?Object.keys(g.role).find(k=>g.role[k]==='supply'):s==='NOTROOT'?['top','ur','lr','bot','left'].find(k=>k!==g.root):s},s);
 if(await p.getAttribute('#it-'+i,'aria-pressed')!=='true')await p.click('#it-'+i);await p.evaluate(s=>document.getElementById('sp-'+s).click(),s);
 if(extra.startsWith('mid')&&m===moves.split(',').at(-1)){await p.waitForTimeout(+extra.slice(3));break}
 await p.waitForFunction(()=>!game.busy);console.log(m,'|',await p.innerText('#effect').catch(()=>'(card)'),'|',await p.innerText('#spent').catch(()=>''))}
if(extra==='ship')await p.click('#open');if(!extra.startsWith('mid'))await p.waitForTimeout(1200);await pic(name);await b.close()})().catch(e=>{console.log('FAIL',e.message);process.exit(1)})
