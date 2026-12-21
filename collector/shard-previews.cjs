const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'gallery'),previews=path.join(dir,'previews');
const index=path.join(dir,'index.json'),items=JSON.parse(fs.readFileSync(index,'utf8'));
const expected=new Map();
for(let item of items){
 if(!/^commons\d+$/.test(item.id))throw Error('Unexpected image id '+item.id);
 let pageid=item.id.slice(7),bucket=(Number(pageid)%16).toString(16).padStart(2,'0');
 let name=pageid+'.jpg',destRel='gallery/previews/'+bucket+'/'+name;
 if(!item.thumb.includes('/'))throw Error('Unexpected thumbnail URL '+item.thumb);
 let old=path.resolve(root,item.thumb),dest=path.resolve(previews,bucket,name);
 if(!old.startsWith(previews+path.sep)||!dest.startsWith(previews+path.sep))throw Error('Preview is outside collection');
 expected.set(path.relative(previews,dest),true);
 fs.mkdirSync(path.dirname(dest),{recursive:true});
 if(path.resolve(old)!==dest){
  if(!fs.existsSync(old))throw Error('Missing preview '+old);
  if(fs.existsSync(dest))throw Error('Destination already exists '+dest);
  fs.renameSync(old,dest)
 }
 item.thumb=destRel
}
for(let entry of fs.readdirSync(previews,{withFileTypes:true})){
 let p=path.join(previews,entry.name);
 if(entry.isDirectory())for(let f of fs.readdirSync(p)){let rel=path.join(entry.name,f);if(!expected.has(rel))throw Error('Unexpected preview file '+rel)}
 else throw Error('Unexpected file in preview root '+entry.name)
}
fs.writeFileSync(index,JSON.stringify(items,null,1)+'\n');
console.log('Moved',items.length,'previews into 16 buckets')
