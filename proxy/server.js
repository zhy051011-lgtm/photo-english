const http = require('http');
const KEY = process.env.ZHIPU_API_KEY || '';
const CORS = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Content-Type':'application/json'};
function send(res,obj,status=200){res.writeHead(status,CORS);res.end(JSON.stringify(obj));}
async function callModel(model,image,prompt){
  const r = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+KEY},body:JSON.stringify({model,temperature:0.1,messages:[{role:'user',content:[{type:'image_url',image_url:{url:image}},{type:'text',text:prompt}]}]})});
  if(!r.ok) throw new Error('model '+r.status);
  const data = await r.json();
  const text = data?.choices?.[0]?.message?.content || '';
  const m = text.match(/\[[\s\S]*\]/);
  if(!m) throw new Error('no json');
  return JSON.parse(m[0]);
}
http.createServer(async (req,res)=>{
  if(req.method==='OPTIONS'){res.writeHead(204,CORS);res.end();return;}
  if(req.url==='/'||req.url==='/health') return send(res,{ok:true,service:'photo-english-proxy'});
  if(req.url!=='/recognize'||req.method!=='POST') return send(res,{error:'not found'},404);
  if(!KEY||KEY==='REPLACE_ME') return send(res,{error:'key not configured'},500);
  let raw=''; req.on('data',c=>{raw+=c; if(raw.length>3000000) req.destroy();});
  req.on('end',async ()=>{
    try{
      const body=JSON.parse(raw); const image=body.image||'';
      if(!image.startsWith('data:image/')) return send(res,{error:'bad image'},400);
      const prompt='Identify 6 to 10 concrete everyday objects in this photo for an English learner. For each object give its tight bounding box. Return ONLY a JSON array, each item: {"en":"english word","zh":"中文","phon":"/phonetic/","ex":"simple english example","exzh":"例句中文","bbox":[x_min,y_min,x_max,y_max]} where bbox coordinates are integers 0-1000 relative to image width and height, tight around the object itself. No markdown, no explanation.';
      let lastErr;
      for(const model of ['glm-4v-flash','glm-4.6v-flash']){
        try{
          const words=await callModel(model,image,prompt);
          if(Array.isArray(words)&&words.length) return send(res,{words,model});
        }catch(e){lastErr=e;}
      }
      return send(res,{error:'cloud recognize failed'},502);
    }catch(e){ return send(res,{error:'bad request'},400); }
  });
}).listen(3000);
