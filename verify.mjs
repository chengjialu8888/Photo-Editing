import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { plan } from './skills/photo-grade/scripts/plan.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const source = join(root, 'skills')
const names = readdirSync(source).filter(n => n.startsWith('photo-'))
assert.equal(names.length, 11)
assert(names.includes('photo-master-color'))
assert(names.includes('photo-perspective'))
assert(names.includes('photo-light'))
const read = f => readFileSync(f, 'utf8')

function checkSkill(dir, name) {
  const main = read(join(dir, 'SKILL.md'))
  assert(main.startsWith('---\nname: '+name+'\ndescription: '), name)
  const meta = read(join(dir,'agents/openai.yaml'))
  assert(meta.includes('$'+name) && !/^dependencies:/m.test(meta), name)
  for (const f of readdirSync(dir,{recursive:true})) {
    const path = resolve(dir,f)
    const stat = lstatSync(path)
    assert(!stat.isSymbolicLink(), f)
    if (stat.isDirectory()) continue
    assert(/\.(md|yaml)$/.test(f) || (name==='photo-master-color' && f===join('scripts','compare.mjs')) || (name==='photo-perspective' && ['lines.html','lines.js'].some(n=>f===join('scripts',n))) || (name==='photo-grade' && ['plan.mjs','audit.js','review.html'].some(n=>f===join('scripts',n))), f)
    const s = read(path)
    assert(!/feishu\.cn|larkoffice|lark-cli|feishu-cli|~[\\/]|\/Users\/|\/home\/|[A-Z]:\\|Photo-Editing-private|DSC\d{4}|\bP93A\d|\bTODO\b/i.test(s), path)
    for(const m of s.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
      const target = resolve(dirname(path),m[1])
      assert(!relative(dir,target).startsWith('..'+sep) && target.startsWith(dir+sep), m[1])
      assert(existsSync(target) && lstatSync(target).isFile(), m[1])
    }
  }
}
const temp = mkdtempSync(join(tmpdir(),'photo-tools-'))
try {
  for (const name of names) {
    // Give each skill a separate parent with no sibling skills.
    const dir = join(temp,'独立安装 '+name,name)
    cpSync(join(source,name), dir, {recursive:true})
    checkSkill(dir,name)
  }
  console.log(names.length + ' standalone skills: references, metadata and privacy checks passed')
  if (!process.argv.includes('--docs')) {
    const home = join(temp,'empty home')
    mkdirSync(home)
    const dir = join(temp,'独立安装 photo-grade','photo-grade')
    const run = (folder,...args) => JSON.parse(execFileSync(process.execPath,
      [join(folder,'scripts','plan.mjs'),...args],
      {cwd:home,env:{HOME:home,USERPROFILE:home,PATH:''},encoding:'utf8'}))
    const {createRequire}=await import('node:module')
    const linesDir=join(temp,'独立安装 photo-perspective','photo-perspective','scripts')
    const {measure,review}=createRequire(import.meta.url)(join(linesDir,'lines.js'))
    const level=measure('h',[0,0],[900,1])
    const tilted=measure('h',[0,0],[900,18])
    const vertical=measure('v',[30,900],[48,0])
    const depth=measure('depth',[0,0],[500,180])
    assert.equal(tilted.roll,vertical.roll)
    assert.equal(tilted.roll,measure('h',[900,18],[0,0]).roll)
    assert.equal(review([tilted,depth]).state,'few')
    assert.equal(review([level,measure('v',[3,10],[5,920])]).state,'level')
    assert.equal(review([tilted,vertical,depth]).rotate,-tilted.roll)
    const opposite=measure('v',[60,900],[42,0])
    assert.equal(review([vertical,opposite]).state,'mixed')
    assert.equal(review([opposite,measure('h',[0,18],[900,0])]).rotate,tilted.roll)
    assert.throws(()=>measure('h',[3,3],[3,3]))
    assert.throws(()=>measure('v',[1,0],[99,0]))
    assert.throws(()=>measure('v',[1,0],[1,100],-1))
    assert(read(join(linesDir,'lines.html')).includes('src="lines.js"'))
    console.log('Line checks passed for roll, perspective conflicts, depth and endpoint uncertainty')
    const audit=createRequire(import.meta.url)(join(dir,'scripts','audit.js'))
    const mock=(fn)=>({width:121,height:121,read:()=>fn})
    const before=mock((x,y)=>y<60?[170,170,170]:[55,55,55])
    const split=mock((x,y)=>y<60?[190,180,130]:[40,60,110])
    const boxes={light:[.2,.2,.4,.3],shade:[.2,.7,.4,.8],smooth:[.2,.4,.8,.4]}
    // A background can gain broad modeling while losing fine contrast.
    const room=(swing,texture,shirt)=>mock((x,y)=>{
      if(x<40)return shirt
      return Array(3).fill(130+(y<60?swing:-swing)+(x%2?texture:-texture))
    })
    const scene={focus:[.1,.2,.25,.4],near:[.55,.2,.8,.4],backLight:[.55,.2,.8,.4],backShade:[.55,.6,.8,.8]}
    const cloud=room(6,12,[136,136,136])
    const red=room(6,12,[184,23,27])
    const sourceOnly=audit.analyze(cloud,null,scene)
    assert.equal(sourceOnly.mode,'original')
    assert(sourceOnly.readings.every(r=>r.sampleMin<=r.from && r.from<=r.sampleMax && !('delta' in r)))
    assert.equal(sourceOnly.regions.focus.length,1)
    assert(!('bands' in sourceOnly))
    const reading=(data,key)=>data.readings.find(r=>r.label.startsWith(key))
    assert(reading(audit.analyze(red,null,scene),'落点与邻景').from>reading(sourceOnly,'落点与邻景').from)
    const shaped=audit.analyze(cloud,room(18,4,[136,136,136]),scene)
    assert.equal(reading(shaped,'邻景内部').direction,'减少')
    assert.equal(reading(shaped,'背景亮面减暗面').direction,'增加')
    assert.equal(reading(shaped,'落点内部').direction,'持平')
    assert(!reading(audit.analyze(cloud,null,{near:scene.near}),'背景亮面'))
    console.log('Original-only review and independent background contrast checks passed')
    const skinPair={skin:[.2,.2,.4,.3],skinCheck:[.2,.7,.4,.8]}
    const skinView=(rgb)=>mock((x,y)=>y<60?[170,132,112]:rgb)
    const blotch=skinView([186,117,137]), matched=skinView([170,132,112])
    const trial=audit.analyze(blotch,matched,skinPair)
    assert(reading(trial,'待查减参照 · 红绿').from>0)
    assert(reading(trial,'待查减参照 · 黄蓝').from<0)
    assert.equal(reading(trial,'两处肤色').to,0)
    assert.equal(reading(trial,'两处肤色').direction,'减少')
    assert.equal(reading(audit.analyze(before,null,skinPair),'两处肤色').from,0)
    assert(reading(audit.analyze(before,null,skinPair),'待查减参照 · 明度').from<0)
    assert(!reading(audit.analyze(blotch,null,{skin:skinPair.skin}),'两处肤色'))
    console.log('Paired skin checks passed for red, blue, neutral, brightness and missing reference areas')
    const masterPath=join(temp,'独立安装 photo-master-color','photo-master-color','scripts','compare.mjs')
    const {compare}=await import(pathToFileURL(masterPath).href)
    // The two frames differ in size, orientation and subject position.
    const side={width:203,height:91,read:()=>x=>x>125?[175,122,92]:[83,82,81]}
    const flipped={focus:[.78,.15,.92,.3],near:[.12,.45,.32,.6]}
    const ref=audit.analyze(side,null,flipped)
    const [pair]=compare(ref,shaped)
    assert(pair.reference.L>0 && pair.reference.a>0 && pair.reference.b>0)
    assert.equal(pair.original.L,reading(shaped,'落点减邻景').from)
    assert(!('trial' in compare(ref,sourceOnly)[0]))
    assert.throws(()=>compare(ref,trial))
    assert.throws(()=>compare(shaped,ref))
    assert.throws(()=>compare(ref,{...shaped,regions:{...shaped.regions,near:[]}}))
    const paths=[ref,shaped].map((record,i)=>{
      const file=join(temp,'取样 '+i+'.json')
      writeFileSync(file,JSON.stringify(record))
      return file
    })
    const output=execFileSync(process.execPath,[masterPath,...paths],{cwd:home,env:{HOME:home,PATH:''},encoding:'utf8'})
    assert.deepEqual(JSON.parse(output),[pair])
    console.log('Reference transfer checks passed for independent crops, optional trials and missing pairs')
    const stable=audit.analyze(before,before,boxes)
    assert(stable.readings.length && stable.readings.every(r=>r.delta===0))
    assert.deepEqual(stable.flags,[])
    const cast=audit.analyze(before,split,boxes)
    assert(cast.flags.length && cast.regions.light[1].b>0 && cast.regions.shade[1].b<0)
    const ridge=mock(x=>Array(3).fill(Math.abs(x-60)<10?190:80))
    const flat=audit.analyze(ridge,before,{smooth:boxes.smooth,bone:boxes.smooth})
    assert(flat.regions.smooth[0].turn>10 && flat.regions.smooth[1].turn===0 && flat.flags.length)
    assert(audit.analyze(before,split,{bone:[.2,.3,.21,.3]}).skip.bone)
    assert.throws(()=>audit.analyze(before,{...before,height:122},boxes))
    assert.throws(()=>audit.analyze(before,before,{light:[-1,0,1,1]}))
    const overview=fn=>Array.from({length:1200},(_,i)=>[...fn(i),255]).flat()
    before.overview=overview(i=>Array(3).fill(i<600?70:195))
    split.overview=overview(i=>i<600?[55,70,105]:[190,185,135])
    assert(audit.analyze(before,split,{}).bands.every(t=>t.low.db<0&&t.high.db>0))
    assert(audit.analyze(before,before,{}).bands.every(t=>t.split===0))
    const html=read(join(dir,'scripts','review.html'))
    assert(html.includes('src="audit.js"') && !html.includes('https://'))
    console.log('Local audit verified with unchanged, split-tone, flattened and invalid inputs')
    assert.deepEqual(run(dir,'backlit','--skin'),plan('backlit',['--skin']))
    if (process.platform!=='win32') {
      const link=join(temp,'shortcut')
      symlinkSync(dir,link,'dir')
      assert.deepEqual(run(link,'hard','--bright'),plan('hard',['--bright']))
    }
    assert.deepEqual(readdirSync(home),[])
    console.log('Planner launched from an unrelated folder with empty home and PATH')
  }
} finally {
  rmSync(temp,{recursive:true,force:true})
}
if(process.argv.includes('--docs'))process.exit()
const cases=new Set()
for(const scene of ['white','backlit','hard','foliage','warm','brightColor','amber','glare','ice','gold']){
  for(let i=0;i<16;i++){
    const args=['--bright','--dark','--vivid','--skin'].filter((_,j)=>i&(1<<j))
    const p=plan(scene,args)
    if(i&8 && ['ice','gold'].includes(scene)){
      assert(p.stop && p.steps.length===0)
      continue
    }
    assert(names.includes(p.skill))
    p.cases.forEach(c=>cases.add(c))
    // A dark, already vivid image may need no numeric edit.
    const skip=['warm','ice'].includes(scene) && (i&7)===6
    assert.equal(p.steps.length===0,skip)
    assert(p.review.length>0)
    for(const {target,maskRequired,featherRequired,optional,options:o} of p.steps){
      assert.equal(optional,true)
      assert.equal(maskRequired,target!=='global')
      assert.equal(featherRequired,maskRequired)
      assert(!Object.hasOwn(o,'featherRequired'))
      for(const key of ['vibrance','saturation','channelSaturation','channelTarget'])assert(!Object.hasOwn(o,key))
      if(i&4)assert(!(o.contrast>0))
      if(i&2)assert(!(o.darks<0))
      if(i&1 && !maskRequired)assert(o.highlights<=-15)
      assert(Object.keys(o).length && Object.values(o).every(Number.isFinite))
      if (scene==='backlit' && i&8 && maskRequired)assert(target.includes('excluding clothing'))
    }
  }
}
assert.equal(cases.size,17)
assert.throws(()=>plan('unknown'))
assert.throws(()=>plan('hard',['--bad']))
console.log('10 scenes × 16 flag combinations passed, 17 case IDs covered')
