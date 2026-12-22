// node core.js raw w h name breite [json] -> pes/dst + Statistik
const K=require('../core.js'),fs=require('fs');const [raw,w,h,name,mm,o]=process.argv.slice(2);
let t=Date.now();const r=K.segment({width:+w,height:+h,data:new Uint8ClampedArray(fs.readFileSync(raw))},Object.assign({widthMM:+mm},JSON.parse(o||'{}')));
const t1=Date.now()-t;const by={};r.shapes.forEach(s=>(by[s.rgb]=by[s.rgb]||[]).push(s));
const objs=[].concat(...Object.values(by).map(l=>K.sortNear(l.map(s=>({k:'area',rings:s.rings,thread:s.thread,hide:s.enclosed&&r.mode==='bw',st:{ang:45}})))));
t=Date.now();const d=K.build(objs,{name});const ty={};objs.forEach(x=>{const q=K.autoType(x.rings,K.STYLE);ty[q]=(ty[q]||0)+1});
console.log(name,r.mode,'Formen',objs.length,JSON.stringify(ty),'Farben',d.colors.join(),'Stiche',d.count,'Schnitte',d.trims,d.widthMM+'x'+d.heightMM,'seg',t1,'ms stick',Date.now()-t,'ms');
fs.writeFileSync(name+'.pes',K.E.writePES(d));fs.writeFileSync(name+'.dst',K.E.writeDST(d));fs.writeFileSync(name+'.json',JSON.stringify({st:d.stitches,rings:objs.map(o=>o.rings)}));
