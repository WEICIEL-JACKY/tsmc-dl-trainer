// 參考實作：依 dataset.json 的 mathTemplates.dynamicRules 產生可變化數學題（後續網站可直接重用或改寫）
// 用法：const {generate} = require('./math_engine_reference.js'); generate(rule, seed)
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function nfmt(n){return Number(n).toLocaleString('en-US')}
function clock(total){
  total=Math.round(total);
  const day=Math.floor(total/1440), m=((total%1440)+1440)%1440;
  const h=Math.floor(m/60), mi=m%60;
  let period = h<6?'凌晨':h<12?'上午':h===12?'中午':h<18?'下午':'晚上';
  let h12 = h%12===0?12:h%12;
  if(h===12) h12=12;
  const dp = day===0?'':day===1?'隔天':day===-1?'前一天':(day>0?`第${day}天後的`:`${-day}天前的`);
  return `${dp}${period} ${h12}:${String(mi).padStart(2,'0')}`;
}
const FMT={n:nfmt, clock, p:v=>Math.round(v*100)+'%'};
function evalIn(expr,scope){const names=Object.keys(scope);return new Function(...names,`return (${expr});`)(...names.map(k=>scope[k]));}
function fillTemplate(t,scope){
  return t.replace(/\{([^{}]+)\}/g,(_,body)=>{
    let expr=body,fmt=null; const m=body.match(/^(.*):(n|clock|p)$/);
    if(m){expr=m[1];fmt=m[2];}
    const v=evalIn(expr,scope);
    return fmt?FMT[fmt](v):String(v);
  });
}
function fmtAnswer(v,ans){
  if(ans.format==='clock') return clock(v);
  if(ans.format==='text') return String(v);
  const s=(ans.thousands||Math.abs(v)>=1000)?nfmt(v):String(v);
  return s+(ans.unit||'');
}
function generate(rule,seed){
  const rnd=mulberry32(seed>>>0);
  for(let tries=0;tries<500;tries++){
    const scope={};
    for(const [k,p] of Object.entries(rule.params)){
      if(p.type==='int'){const n=Math.floor((p.max-p.min)/p.step)+1;scope[k]=p.min+p.step*Math.floor(rnd()*n);}
      else scope[k]=p.values[Math.floor(rnd()*p.values.length)];
    }
    try{
      for(const [k,e] of rule.derived||[]) scope[k]=evalIn(e,scope);
      if(!evalIn(rule.constraint,scope)) continue;
      const ansV=evalIn(rule.answer.expr,scope);
      if(typeof ansV==='number' && (!isFinite(ansV)||ansV<=0&&rule.answer.format!=='clock'&&rule.answer.format!=='text')) continue;
      const ansS=fmtAnswer(ansV,rule.answer);
      const set=new Set([ansS]); const wrong=[];
      for(const d of rule.distractors){
        let v; try{v=evalIn(d,scope);}catch(e){continue}
        if(typeof v==='number'&&(!isFinite(v)||v<=0&&rule.answer.format!=='clock')) continue;
        if(typeof v==='number'&&rule.answer.format!=='clock'&&!Number.isInteger(v)) v=Math.round(v*10)/10;
        const s=fmtAnswer(v,rule.answer); if(!set.has(s)){set.add(s);wrong.push(s);}
      }
      let nudge=1;
      while(wrong.length<3&&typeof ansV==='number'&&rule.answer.format!=='text'){
        const step=rule.answer.format==='clock'?10*nudge:nudge*(Math.abs(ansV)>=100?10:1);
        const s=fmtAnswer(ansV+step*(nudge%2?1:-1),rule.answer); nudge++;
        if(!set.has(s)&&(!/^-/.test(s))){set.add(s);wrong.push(s);} if(nudge>20)break;
      }
      if(wrong.length<3) continue;
      const opts=[ansS,...wrong.slice(0,3)];
      for(let i=opts.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[opts[i],opts[j]]=[opts[j],opts[i]];}
      const out={ruleId:rule.id,subtype:rule.subtype,question:fillTemplate(rule.template,scope),options:opts,answerIndex:opts.indexOf(ansS),explanation:fillTemplate(rule.explanation,scope),difficulty:rule.difficulty,sourceType:'simulated'};
      if(rule.chart){out.chartData={type:rule.chart.type,labels:rule.chart.labels,values:rule.chart.values.map(e=>evalIn(e,scope)),unit:rule.chart.unit};}
      return out;
    }catch(e){continue}
  }
  throw new Error('cannot generate '+rule.id);
}
module.exports={generate,clock,mulberry32};
