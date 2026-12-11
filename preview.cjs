const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.md':'text/plain; charset=utf-8','.mp4':'video/mp4','.webp':'image/webp','.pdf':'application/pdf','.jpg':'image/jpeg','.woff2':'font/woff2','.svg':'image/svg+xml','.txt':'text/plain; charset=utf-8','.mp3':'audio/mpeg'};
http.createServer((req,res)=>{
  let pathname;
  try { pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname); } catch {res.writeHead(400).end();return}
  const file=path.resolve(__dirname,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
  if (!file.startsWith(__dirname+path.sep)){res.writeHead(403).end();return}
  fs.stat(file,(err,stat)=>{
    if(err || !stat.isFile()){res.writeHead(404).end();return}
    let start=0,end=stat.size-1,status=200;
    const headers={'Content-Type':types[path.extname(file)]||'application/octet-stream','Accept-Ranges':'bytes'};
    if(req.headers.range){
      const m=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
      if(!m || +m[1]>end || (m[2] && +m[2]<+m[1])){res.writeHead(416,{'Content-Range':'bytes */'+stat.size}).end();return}
      start=+m[1];end=m[2]?Math.min(+m[2],end):end;status=206;headers['Content-Range']=`bytes ${start}-${end}/${stat.size}`;
    }
    headers['Content-Length']=end-start+1;res.writeHead(status,headers);
    if(req.method==='HEAD')res.end();else{const stream=fs.createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res)}
  });
}).listen(Number(process.argv[2]||4790),'127.0.0.1',()=>console.log('Lattice preview ready'));