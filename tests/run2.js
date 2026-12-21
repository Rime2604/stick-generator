const E=require('../engine.js'),fs=require('fs');
const [raw,w,h,mpp,colors,out,o]=process.argv.slice(2);
const an=E.analyze({width:+w,height:+h,data:new Uint8ClampedArray(fs.readFileSync(raw))},{colors:+colors,mmPerPx:+mpp,minArea:0.8});
const opt=JSON.parse(o||'{}');
const d=E.generate(an,opt);
const c=E.compose([{design:d,x:-20,y:0,rot:0},{design:d,x:30,y:10,rot:30,mirror:true}],'T');
console.log(d.count,d.trims,d.layerOrder,'compose',c.count,c.colors,c.widthMM.toFixed(1),c.heightMM.toFixed(1));
fs.writeFileSync(out+'.pes',E.writePES(c));fs.writeFileSync(out+'.dst',E.writeDST(c));
