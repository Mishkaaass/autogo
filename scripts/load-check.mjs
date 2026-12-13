// Bounded, read-only local performance check. No writes or credentials.
import {performance} from 'node:perf_hooks';
const port=Number(process.env.AUTOGO_PORT||8080);if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid local port');
const base=`http://127.0.0.1:${port}/api`,workers=8,count=20,results=[];let errors=0;
await Promise.all(Array.from({length:workers},async(_,i)=>{for(let n=0;n<count;n++){const start=performance.now();try{const r=await fetch(base+((n+i)%2===0?'/health':'/services'),{signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('bad status');await r.arrayBuffer();results.push(performance.now()-start);}catch{errors++;}}}));
results.sort((a,b)=>a-b);const p95=results[Math.max(0,Math.ceil(results.length*.95)-1)]??Infinity;
console.log(JSON.stringify({requests:workers*count,successful:results.length,errors,p95_ms:Number.isFinite(p95)?Math.round(p95):null,concurrency:workers}));if(errors||p95>1500)process.exitCode=1;
