const http = require('http');
const fs = require('fs');
const DS_KEY = process.env.DEEPSEEK_API_KEY || '';
const ZP_KEY = process.env.ZHIPU_API_KEY || '';
const BUDGET_YUAN = Number(process.env.BUDGET_YUAN || 5);
const STATE_FILE = '/tmp/photo-english-budget.json';
let spent = 0;
try { spent = Number(JSON.parse(fs.readFileSync(STATE_FILE,'utf8')).spent || 0); } catch(e) {}
function saveSpent(){ try{ fs.writeFileSync(STATE_FILE, JSON.stringify({spent})); }catch(e){} }
const CORS = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Content-Type':'application/json'};
function send(res,obj,status=200){res.writeHead(status,CORS);res.end(JSON.stringify(obj));}
const PROMPT='Identify 6 to 10 concrete everyday objects in this photo for an English learner. For each object give its tight bounding box. Return ONLY a JSON array, each item: {"en":"english word","zh":"中文","phon":"/phonetic/","ex":"simple english example","exzh":"例句中文","bbox":[x_min,y_min,x_max,y_max]} where bbox coordinates are integers 0-1000 relative to image width and height, tight around the object itself. No markdown, no explanation.';
async function call(url,key,model,image){
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify({model,temperature:0.1,messages:[{role:'user',content:[{type:'image_url',image_url:{url:image}},{type:'text',text:PROMPT}]}]})});
  if(!r.ok) throw new Error('model '+r.status);
  const data=await r.json();
  const text=data?.choices?.[0]?.message?.content||'';
  const m=text.match(/\[[\s\S]*\]/);
  if(!m) throw new Error('no json');
  return {words:JSON.parse(m[0]),usage:data.usage||{}};
}
http.createServer(async (req,res)=>{
  if(req.method==='OPTIONS'){res.writeHead(204,CORS);res.end();return;}
  if(req.url==='/'||req.url==='/health') return send(res,{ok:true,service:'photo-english-proxy',deepseek:!!DS_KEY,budget_yuan:BUDGET_YUAN,spent_yuan:Number(spent.toFixed(4))});
  if(req.url!=='/recognize'||req.method!=='POST') return send(res,{error:'not found'},404);
  let raw=''; req.on('data',c=>{raw+=c; if(raw.length>3000000) req.destroy();});
  req.on('end',async ()=>{
    try{
      const body=JSON.parse(raw); const image=body.image||'';
      if(!image.startsWith('data:image/')) return send(res,{error:'bad image'},400);
      if(DS_KEY && spent < BUDGET_YUAN){
        try{
          const {words,usage}=await call('https://api.deepseek.com/chat/completions',DS_KEY,'deepseek-flash',image);
          const cost=((usage.prompt_tokens||0)*2+(usage.completion_tokens||0)*8)/1000000;
          spent+=cost; saveSpent();
          if(Array.isArray(words)&&words.length) return send(res,{words,model:'deepseek-flash',spent_yuan:Number(spent.toFixed(4))});
        }catch(e){}
      }
      if(!ZP_KEY||ZP_KEY==='REPLACE_ME') return send(res,{error:'key not configured'},500);
      for(const model of ['glm-4v-flash','glm-4.6v-flash']){
        try{
          const {words}=await call('https://open.bigmodel.cn/api/paas/v4/chat/completions',ZP_KEY,model,image);
          if(Array.isArray(words)&&words.length) return send(res,{words,model});
        }catch(e){}
      }
      return send(res,{error:'cloud recognize failed'},502);
    }catch(e){ return send(res,{error:'bad request'},400); }
  });
}).listen(3000);
