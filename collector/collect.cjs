const fs=require('node:fs');
const path=require('node:path');
const decode=require('./vendor/jpeg-js/decoder.js');
const encode=require('./vendor/jpeg-js/encoder.js');
const {createSubjectFilter}=require('./subject.cjs');

const root=path.resolve(__dirname,'..'), gallery=path.join(root,'gallery');
const previews=path.join(gallery,'previews'), indexFile=path.join(gallery,'index.json');
const stateFile=path.join(gallery,'state.json');
const species=require('./species.json');
const target=10000, perSpecies=55, maxBytes=80000;
const arg=(name,fallback)=>Number(process.argv.find(x=>x.startsWith('--'+name+'='))?.split('=')[1]||fallback);
const limit=arg('limit',250), requestLimit=arg('requests',160);
const agent='Bad4bymAnimals/1.0 (https://github.com/bad4bym/bad4bym.animals)';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const read=(file,fallback)=>{try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return fallback}};
const save=(file,value)=>fs.writeFileSync(file,JSON.stringify(value,null,1)+'\n');
const bad=/\b(dead|death|died|carcass|corpse|roadkill|killed|decompos\w*|skulls?|skeleton\w*|blood\w*|injur\w*|dissect\w*|necrops\w*|autopsy|wounds?|bleed\w*|gore|mutilat\w*|taxiderm\w*|specimen\w*|fossil\w*|anatom\w*|illustration\w*|drawing\w*|painting\w*|diagram\w*|maps?|footprints?|trackways?|scat|droppings?|empty shell|habitat only|spectrogram\w*|logo|stamp|poster|plush|toy|statue|figurine|skins?|pelts?|museum|art|artwork|sculpture|pintura|pinturas|kalam|dibujo|gravure|mounted|stuffed|replica|model|distant|far away|blister|banknotes?|currency|coins?|collage|montage|postcards?)\b/i;
function plain(v){return String(v||'').replace(/<[^>]*>/g,' ').replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Math.min(Number(n),0x10ffff))).replace(/&(amp|quot|apos|lt|gt|nbsp|#39);/g,(_,n)=>({amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ','#39':"'"}[n])).replace(/\s+/g,' ').trim()}
function license(meta){
 let label=plain(meta.LicenseShortName?.value), raw=plain(meta.LicenseUrl?.value).replace(/^http:/,'https:');
 if(/\b(NC|ND)\b|non.?commercial|no.?deriv/i.test(label))return null;
 let match=label.match(/^CC BY(-SA)?\s+(\d\.\d)/i);
 if(match){let slug=match[1]?'by-sa':'by';return {label:match[0],url:'https://creativecommons.org/licenses/'+slug+'/'+match[2]+'/'}}
 if(/^CC0\b/i.test(label))return {label:'CC0',url:'https://creativecommons.org/publicdomain/zero/1.0/'};
 if(/^(public domain|public domain mark)$/i.test(label))return {label:'Public domain',url:'https://creativecommons.org/publicdomain/mark/1.0/'};
 if(raw.startsWith('https://creativecommons.org/publicdomain/zero/'))return {label:'CC0',url:raw};
 return null
}
let nextRequest=0,requests=0,mediaRequests=0,subjectFilter;
async function api(params){
 if(requests>=requestLimit)throw Error('budget');
 let wait=nextRequest-Date.now();if(wait>0)await sleep(wait);
 nextRequest=Date.now()+1200;requests++;
 let q=new URLSearchParams({action:'query',format:'json',formatversion:'2',maxlag:'5',...params});
 let r=await fetch('https://commons.wikimedia.org/w/api.php?'+q,{headers:{'User-Agent':agent},signal:AbortSignal.timeout(45000)});
 if(!r.ok)throw Error('Commons '+r.status);
 let d=await r.json();if(d.error)throw Error('Commons '+d.error.code);return d
}
function resize(img,w,h){
 let out={width:w,height:h,data:Buffer.alloc(w*h*4)};
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let sx=Math.max(0,Math.min(img.width-1,(x+.5)*img.width/w-.5)),sy=Math.max(0,Math.min(img.height-1,(y+.5)*img.height/h-.5));
  let x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(x0+1,img.width-1),y1=Math.min(y0+1,img.height-1),dx=sx-x0,dy=sy-y0;
  for(let c=0;c<3;c++){
   let a=img.data[(y0*img.width+x0)*4+c]*(1-dx)+img.data[(y0*img.width+x1)*4+c]*dx;
   let b=img.data[(y1*img.width+x0)*4+c]*(1-dx)+img.data[(y1*img.width+x1)*4+c]*dx;
   out.data[(y*w+x)*4+c]=Math.round(a*(1-dy)+b*dy)
  }
  out.data[(y*w+x)*4+3]=255
 }
 return out
}
function gray(img,i){return .2126*img.data[i*4]+.7152*img.data[i*4+1]+.0722*img.data[i*4+2]}
function quality(img){
 let scale=Math.min(1,160/Math.max(img.width,img.height));
 let a=resize(img,Math.round(img.width*scale),Math.round(img.height*scale)),n=a.width*a.height;
 let sum=0,sq=0,color=0,lap=0,lapSq=0,count=0,g=new Float32Array(n);
 for(let i=0;i<n;i++){
  let v=gray(a,i);g[i]=v;sum+=v;sq+=v*v;
  let r=a.data[i*4],b=a.data[i*4+1],c=a.data[i*4+2];if(Math.max(r,b,c)-Math.min(r,b,c)>16)color++
 }
 for(let y=1;y<a.height-1;y++)for(let x=1;x<a.width-1;x++){
  let i=y*a.width+x,v=4*g[i]-g[i-1]-g[i+1]-g[i-a.width]-g[i+a.width];lap+=v;lapSq+=v*v;count++
 }
 if(!count)return false;
 let mean=sum/n,contrast=Math.sqrt(Math.max(0,sq/n-mean*mean)),sharp=lapSq/count-(lap/count)**2;
 return mean>=48&&mean<=225&&contrast>=17&&sharp>=45&&color/n>=.08
}
function hash(img){
 let small=resize(img,9,8),v=0n;
 for(let y=0;y<8;y++)for(let x=0;x<8;x++){v=(v<<1n)|(gray(small,y*9+x)>gray(small,y*9+x+1)?1n:0n)}
 return v.toString(16).padStart(16,'0')
}
function closeHash(a,b){
 if(!a||!b)return false;let n=BigInt('0x'+a)^BigInt('0x'+b),bits=0;
 while(n&&bits<=3){n&=n-1n;bits++}return bits<=3
}
async function candidate(page,taxon,records){
 let i=page.imageinfo?.[0],m=i?.extmetadata||{},lic=license(m);
 if(!i||i.mime!=='image/jpeg'||!i.thumburl||!i.url||!i.sha1||!lic||i.width<400||i.height<300)return null;
 let title=plain(page.title),description=plain(m.ImageDescription?.value).slice(0,1800);
 if(bad.test((title+' '+description).replace(/_/g,' ')))return null;
 let author=plain(m.Artist?.value).slice(0,240);
 if(!author&&lic.label.startsWith('CC BY'))return null;
 let id='commons'+page.pageid;
 if(records.some(x=>x.id===id||x.sha1===i.sha1))return null;
 if(mediaRequests>=600)throw Error('media budget');
 mediaRequests++;
 let r=await fetch(i.thumburl,{headers:{'User-Agent':agent},signal:AbortSignal.timeout(30000)});
 if(r.status===429||r.status===503)throw Error('media rate limited');
 if(!r.ok)return null;
 if(Number(r.headers.get('content-length')||0)>4000000)return null;
 let bytes=Buffer.from(await r.arrayBuffer());if(bytes.length>4000000)return null;
 let img;try{img=decode(bytes,{useTArray:true,maxResolutionInMP:8,maxMemoryUsageInMB:128})}catch{return null}
 if(img.width<180||img.height<140||!quality(img))return null;
 let dh=hash(img);if(records.some(x=>x.taxonId===taxon.id&&closeHash(x.dhash,dh)))return null;
 let scale=Math.min(1,640/Math.max(img.width,img.height));
 let small=resize(img,Math.round(img.width*scale),Math.round(img.height*scale));
 let testScale=Math.min(1,320/Math.max(small.width,small.height));
 let test=resize(small,Math.round(small.width*testScale),Math.round(small.height*testScale));
 if(!await subjectFilter.check(test,taxon.group))return null;
 let jpg;for(let q of [72,62,52]){jpg=Buffer.from(encode(small,q).data);if(jpg.length<=maxBytes)break}
 if(jpg.length>maxBytes)return null;
 let bucket=(Number(page.pageid)%16).toString(16).padStart(2,'0');
 let filename=page.pageid+'.jpg',bucketDir=path.join(previews,bucket);
 fs.mkdirSync(bucketDir,{recursive:true});fs.writeFileSync(path.join(bucketDir,filename),jpg);
 return {id,group:taxon.group,taxonId:taxon.id,name:taxon.common,description:taxon.name,
  img:i.url,thumb:'gallery/previews/'+bucket+'/'+filename,width:small.width,height:small.height,full:true,
  link:i.descriptionurl||'https://commons.wikimedia.org/wiki/'+encodeURIComponent(page.title),
  credit:author||'Wikimedia Commons',license:lic.label,licenseUrl:lic.url,sha1:i.sha1,dhash:dh}
}
function orderedSpecies(){
 let m=species.filter(x=>x.group==='Mammalia'),b=species.filter(x=>x.group==='Aves'),out=[];
 for(let i=0;i<Math.max(m.length,b.length);i++){if(m[i])out.push(m[i]);if(b[i])out.push(b[i])}return out
}
async function run(){
 fs.mkdirSync(previews,{recursive:true});
 let records=read(indexFile,[]),state=read(stateFile,{cursor:0,species:{}}),all=orderedSpecies();
 let added=0,visited=0,stopped='';
 if(records.length<target)subjectFilter=await createSubjectFilter();
 try{
  while(records.length<target&&added<limit&&visited<all.length&&requests<requestLimit){
   let taxon=all[state.cursor%all.length];state.cursor=(state.cursor+1)%all.length;visited++;
   let count=records.filter(x=>x.taxonId===taxon.id).length;if(count>=perSpecies)continue;
   let s=state.species[taxon.id];
   if(!s){
    let d=await api({list:'categorymembers',cmtitle:'Category:'+taxon.name,cmtype:'subcat',cmlimit:'100'});
    let subs=(d.query?.categorymembers||[]).map(x=>x.title).filter(t=>t.toLowerCase().includes(taxon.name.toLowerCase())&&!bad.test(t.replace(/_/g,' ')));
    subs.sort((a,b)=>a.localeCompare(b));
    s=state.species[taxon.id]={categories:['Category:'+taxon.name,...subs.slice(0,25)],at:0,cont:null}
   }
   if(s.at>=s.categories.length)continue;
   let params={generator:'categorymembers',gcmtitle:s.categories[s.at],gcmtype:'file',gcmlimit:'50',
    prop:'imageinfo',iiprop:'url|size|mime|sha1|extmetadata',iiurlwidth:'640',...(s.cont||{})};
   let d=await api(params),pages=d.query?.pages||[],accepted=0;
   const featured=p=>Number(/featured picture|quality image/i.test(p.title+' '+(p.imageinfo?.[0]?.extmetadata?.Categories?.value||'')));
   pages.sort((a,b)=>featured(b)-featured(a)||a.title.localeCompare(b.title));
   let offset=s.offset||0;
   for(;offset<pages.length;offset++){
    if(added>=limit||count>=perSpecies||accepted>=6||mediaRequests>=600)break;
    let item;try{item=await candidate(pages[offset],taxon,records)}catch(e){
     if(e.message==='media rate limited')throw e;
     console.log('Skipped image:',e.message);continue
    }
    if(item){records.push(item);added++;count++;accepted++;if(added%25===0)console.log('Added',added,'of',limit)}
   }
   s.offset=offset;
   if(offset>=pages.length){s.offset=0;if(d.continue)s.cont=d.continue;else{s.at++;s.cont=null}}
   if(mediaRequests>=600)break;
  }
 }catch(e){stopped=e.message;console.log('Paused:',stopped)}
 save(indexFile,records);save(stateFile,state);
 subjectFilter?.dispose();
 let remaining=all.filter(t=>records.filter(x=>x.taxonId===t.id).length<perSpecies&&(!state.species[t.id]||state.species[t.id].at<state.species[t.id].categories.length)).length;
 console.log(JSON.stringify({total:records.length,added,requests,mediaRequests,remaining,stopped}));
 if(stopped&&!['budget','media rate limited','Commons 429','Commons 503'].includes(stopped))process.exitCode=1
}
run().catch(e=>{console.error(e);process.exitCode=1});
