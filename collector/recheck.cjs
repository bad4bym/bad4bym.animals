const fs=require('node:fs'),path=require('node:path');
const decode=require('./vendor/jpeg-js/decoder.js');
const {createSubjectFilter}=require('./subject.cjs');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'gallery'),previews=path.join(dir,'previews');
const file=path.join(dir,'index.json');
const unwanted=/\b(museum|skins?|pelts?|taxiderm\w*|art|artwork|painting\w*|drawing\w*|illustration\w*|statue|sculpture|kalam|pintura|distant|far away|specimen\w*|dead|carcass|skull|skeleton|habitat only)\b/i;
async function run(){
 let items=JSON.parse(fs.readFileSync(file,'utf8')),kept=[],removed=[],filter=await createSubjectFilter();
 try{
  for(let i=0;i<items.length;i++){
   let x=items[i],name=decodeURIComponent(x.link).replace(/_/g,' '),p=path.resolve(root,x.thumb);
   if(!p.startsWith(previews+path.sep))throw Error('Unexpected preview path');
   let valid=!unwanted.test(name)&&await filter.check(decode(fs.readFileSync(p)),x.group);
   (valid?kept:removed).push(x);
   if((i+1)%50===0)console.log('Checked',i+1,'of',items.length)
  }
 }finally{filter.dispose()}
 if(process.argv.includes('--apply')){
  fs.writeFileSync(file,JSON.stringify(kept,null,1)+'\n');
 for(let x of removed){let p=path.resolve(root,x.thumb);if(p.startsWith(previews+path.sep)&&fs.existsSync(p))fs.unlinkSync(p)}
 }
 console.log(JSON.stringify({kept:kept.length,removed:removed.length,applied:process.argv.includes('--apply')}))
}
run().catch(e=>{console.error(e);process.exitCode=1});
