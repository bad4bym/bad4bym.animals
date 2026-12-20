const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assets=path.resolve(__dirname,'../animal-assets');
const tf=require('../animal-assets/tf.min.js');
const mammalClasses=new Set(['cat','dog','horse','sheep','cow','elephant','bear','zebra','giraffe']);
async function createSubjectFilter(){
 let box={tf,console,fetch,URL,TextDecoder,TextEncoder,setTimeout,clearTimeout};
 vm.runInNewContext(fs.readFileSync(path.join(assets,'coco-ssd.min.js'),'utf8'),box);
 let graph=JSON.parse(fs.readFileSync(path.join(assets,'model.json'),'utf8'));
 let bytes=fs.readFileSync(path.join(assets,'weights.bin'));
 let weights=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 let handler={load:async()=>({modelTopology:graph.modelTopology,weightSpecs:graph.weightsManifest.flatMap(m=>m.weights),weightData:weights,format:graph.format,generatedBy:graph.generatedBy,convertedBy:graph.convertedBy,signature:graph.signature})};
 await tf.setBackend('cpu');await tf.ready();let model=await box.cocoSsd.load({modelUrl:handler});
 return {async check(img,group){
  let rgb=new Uint8Array(img.width*img.height*3);
  for(let p=0;p<img.width*img.height;p++)for(let c=0;c<3;c++)rgb[p*3+c]=img.data[p*4+c];
  let tensor=tf.tensor3d(rgb,[img.height,img.width,3],'int32');
  try{
   let boxes=await model.detect(tensor,12,.35);
   return boxes.some(b=>{
    if(group==='Aves'?b.class!=='bird':!mammalClasses.has(b.class))return false;
    let [,,w,h]=b.bbox;
    return b.score>=.35&&w*h/(img.width*img.height)>=.10&&w/img.width>=.18&&h/img.height>=.18
   })
  }finally{tensor.dispose()}
 },dispose:()=>model.dispose()}
}
module.exports={createSubjectFilter};
