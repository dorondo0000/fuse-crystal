// P2P 락스텝 검사: 가짜 네트워크(지연·흔들림)로 두 피어를 돌려 상태 해시가 끝까지 같은지 본다.  실행: node test/net.test.js
const fs=require('fs'),path=require('path');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const src=html.split('/*LOGIC-BEGIN*/')[1].split('/*LOGIC-END*/')[0];
const L=new Function(src+';return{Match,Bot,Lockstep}')();
let rs=12345;const rnd=()=>((rs=(rs*1103515245+12345)>>>0)/4294967296);

function runPair(seed,frames,lat){
  const now={f:0},wires=[[],[]],lastAt=[0,0]; // wires[i]: i 로 가는 메시지 {at, m}. 신뢰·순서 보장 채널처럼 도착 순서 유지
  const mk=me=>{const m=new L.Match(seed,{sd:true});const ls=new L.Lockstep(m,me,8,msg=>{const to=1-me,at=lastAt[to]=Math.max(lastAt[to],now.f+lat+Math.floor(rnd()*lat));wires[to].push({at,m:JSON.parse(JSON.stringify(msg))})});
    const bot=new L.Bot(me,1+me);bot.out=(mm,a)=>ls.local(a);return{m,ls,bot,stalls:0}};
  const P=[mk(0),mk(1)];
  for(now.f=0;now.f<frames;now.f++){
    for(let i=0;i<2;i++){const w=wires[i];while(w.length&&w[0].at<=now.f)P[i].ls.onMsg(w.shift().m)} // 순서 보장(신뢰 채널)
    for(const s of P){const steps=rnd()<.1?0:rnd()<.1?2:1; // 프레임 흔들림
      for(let k=0;k<steps;k++){if(!s.ls.canStep()){s.stalls++;break}if(s.m.winner<0)s.bot.think(s.m);s.m.step();s.ls.afterStep();for(const b of s.m.boards)b.events.length=0}
      s.ls.flush()}
  }
  // 남은 메시지 전달 후 같은 tick 까지 맞춰 해시 비교
  for(let i=0;i<2;i++)for(const x of wires[i])P[i].ls.onMsg(x.m);
  const T=Math.min(P[0].m.tick,P[1].m.tick);
  return{T,winner:[P[0].m.winner,P[1].m.winner],same:P[0].m.tick===P[1].m.tick?P[0].m.hash()===P[1].m.hash():'tick차',checked:P.map(s=>s.ls.checked),desync:P.map(s=>s.ls.desync),stalls:P.map(s=>s.stalls)};
}
let ok=true;
for(const [seed,lat] of [[1,3],[42,8],[777,15],[2024,30]]){const r=runPair(seed,60*150,lat);
  console.log(`seed ${seed} latency ${lat}~${lat*2}f: ticks ${r.T} winner ${r.winner} sameHashAtEnd ${r.same} checked ${r.checked} desync ${r.desync} stalls ${r.stalls}`);
  if(r.desync.some(d=>d>=0)||r.checked[0]===0||r.winner[0]!==r.winner[1])ok=false}
console.log(ok?'NET OK':'NET FAIL');if(!ok)process.exit(1);
