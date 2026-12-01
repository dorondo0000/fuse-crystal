// 로직만 떼어 봇 vs 봇으로 돌려 보는 헤드리스 검사: 예외·불변식·결정성·연출 시간.  실행: node test/logic.test.js
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const src=html.split('/*LOGIC-BEGIN*/')[1].split('/*LOGIC-END*/')[0];
const L=new Function(src+';return{CFG,Match,Bot,findMatches,TILE,CRYS,EMPTY,multOf}')();
if(process.env.CFG)Object.assign(L.CFG,JSON.parse(process.env.CFG)); // 수치 실험: CFG='{"G_LIMIT":20}' node test/logic.test.js

function run(seed,lv,maxT=60*300){
  const m=new L.Match(seed,{sd:true}),bots=[new L.Bot(0,lv),new L.Bot(1,lv)];
  const lock=[],startT=[-1,-1];let free=0,garbBurst=0;
  while(m.winner<0&&m.tick<maxT){
    for(const b of bots)b.think(m);
    // 무작위로 1칸 덩어리 자유 이동도 섞어서 시험
    if(m.tick%97===0)for(const b of m.boards)if(b.canAct()){for(let i=0;i<80;i++)if(b.cells[i].k===L.CRYS&&b.movable(i)){const j=i%8<7?i+1:i-1;if(b.trySwap(i,j)){free++;break}}}
    const before=m.boards.map(b=>b.state);
    m.step();
    m.boards.forEach((b,p)=>{
      if(b.state==='BURN'&&before[p]==='IDLE'){startT[p]=m.tick;garbBurst+=b.held.garb}
      if(b.state==='IDLE'&&before[p]!=='IDLE'&&startT[p]>=0){lock.push(m.tick-startT[p]);startT[p]=-1}
      if(b.state==='IDLE'&&!b.dead){
        if(L.findMatches(b.cells).size)throw new Error('IDLE board has unresolved match, seed '+seed);
        if(b.cells.some(x=>!x||x.k===L.EMPTY))throw new Error('hole in board');
      }
      b.events.length=0;
    });
  }
  return{m,lock,free,garbBurst};
}
let all=[],len=[];const res=[];
for(const lv of [0,1,2])for(const seed of [1,42,777,12345,99999]){
  const{m,lock,free,garbBurst}=run(seed,lv);all=all.concat(lock);len.push(m.tick/60);
  const s=b=>`sent ${b.stats.sent} best ${b.stats.best} off ${b.stats.offset} garb ${b.garbageCount()}`;
  res.push(`lv${lv} seed${seed}: winner=${m.winner} t=${(m.tick/60).toFixed(0)}s | P1 ${s(m.boards[0])} | P2 ${s(m.boards[1])} | freeSwaps ${free} garbBurst ${garbBurst}`);
}
console.log(res.join('\n'));
all.sort((a,b)=>a-b);len.sort((a,b)=>a-b);
console.log(`ignite→idle lock (s): min ${(all[0]/60).toFixed(2)} med ${(all[all.length>>1]/60).toFixed(2)} max ${(all[all.length-1]/60).toFixed(2)} (n=${all.length})`);
console.log(`match length (s): med ${len[len.length>>1].toFixed(0)}`);
const h1=run(4242,1).m.hash(),h2=run(4242,1).m.hash();
console.log('determinism',h1===h2?'OK':'FAIL',h1,h2);
if(h1!==h2)process.exit(1);
// 스코어 어택: 2분 뒤 끝나고 점수가 쌓이는지, 봇이 1칸 덩어리를 실제로 옮기는지
{const m=new L.Match(20261201,{score:true}),bot=new L.Bot(0,2);let free=0;const orig=bot.send.bind(bot);
 bot.send=(mm,a)=>{if(a.t==='swap'){const c=mm.boards[0].cells;if(c[a.a].k===L.CRYS||c[a.b].k===L.CRYS)free++}orig(mm,a)};
 while(m.winner<0&&m.tick<60*200){bot.think(m);m.step();for(const b of m.boards)b.events.length=0}
 const b=m.boards[0];console.log(`score attack: ended tick ${m.tick} (${(m.tick/60).toFixed(0)}s) timeUp ${m.timeUp} winner ${m.winner} score ${b.stats.score} best ${b.stats.best} botFreeMoves ${free}`);
 if(!(m.timeUp||m.winner===1)||b.stats.score<=0){console.log('SCORE FAIL');process.exit(1)}}
