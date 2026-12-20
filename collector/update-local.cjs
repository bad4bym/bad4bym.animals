const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
function command(program,args,inherit=false){
 let r=spawnSync(program,args,{cwd:root,encoding:'utf8',stdio:inherit?'inherit':'pipe',maxBuffer:10*1024*1024});
 if(r.error||r.status!==0)throw Error(r.error?.message||r.stderr||program+' failed');
 return (r.stdout||'').trim()
}
function count(){return JSON.parse(fs.readFileSync(path.join(root,'gallery/index.json'),'utf8')).length}
try{
 if(!process.argv.includes('--publish'))throw Error('Use --publish to collect and publish');
 if(command('git',['branch','--show-current'])!=='main')throw Error('Expected main branch');
 if(command('git',['status','--porcelain']))throw Error('Working tree has changes; nothing published');
 let ahead=command('git',['rev-list','--count','origin/main..HEAD']);
 if(Number(ahead)>0){
  if(command('git',['log','-1','--format=%s'])!=='Add curated gallery previews')throw Error('Unpublished unrelated commits');
  command('git',['push','origin','main'],true)
 }
 if(count()>=10000){console.log('Gallery target reached');process.exit(0)}
 command(process.execPath,['collector/collect.cjs','--limit=250','--requests=160'],true);
 command(process.execPath,['collector/build-manifest.cjs'],true);
 if(!command('git',['status','--porcelain','--','gallery'])){console.log('No gallery changes');process.exit(0)}
 command('git',['add','--','gallery'],true);
 command('git',['-c','user.name=Codex','-c','user.email=codex@users.noreply.github.com','commit','--quiet','-m','Add curated gallery previews'],true);
 command('git',['push','origin','main'],true);
 console.log('Published gallery count:',count())
}catch(e){console.error(e.message);process.exitCode=1}
