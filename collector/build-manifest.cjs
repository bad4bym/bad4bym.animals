const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../gallery');
const items=JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8'));
let shards=[];
for(let i=0;i<items.length;i+=250){
 let file='index-'+String(i/250).padStart(3,'0')+'.json';
 let data=JSON.stringify(items.slice(i,i+250));
 let destination=path.join(dir,file);
 if(!fs.existsSync(destination)||fs.readFileSync(destination,'utf8')!==data)fs.writeFileSync(destination,data);
 shards.push(file)
}
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({count:items.length,shards}));
console.log('Manifest:',items.length,'photos in',shards.length,'shards');
