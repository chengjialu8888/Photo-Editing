import { plan } from './skills/jialu-grade/scripts/plan.mjs'
import {readFileSync, readdirSync,existsSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import assert from 'node:assert/strict'
const files=readdirSync('skills',{recursive:true})
const skills=files.filter(x=>x.endsWith('SKILL.md'))
assert.equal(skills.length,9)
assert(skills.includes('jialu-light/SKILL.md'))
for(const f of files){
  assert(!/\.(tiff?|jpg|png|ps[db]|dng|arw|xmp|cube|env)$/i.test(f))
  if(!/\.(md|yaml|mjs)$/.test(f)) continue
  const path=resolve('skills',f)
  const s=readFileSync(path,'utf8')
  assert(!/feishu\.cn|\/Users\/|DSC\d{4}|\bP93A\d|\bTODO\b/i.test(s))
  for(const m of s.matchAll(/\]\(([^)]+\.md)\)/g)) assert(existsSync(resolve(dirname(path),m[1])),m[1])
  if (f.endsWith('SKILL.md')) {
    assert(s.startsWith('---\nname: '+dirname(f)+'\ndescription: '))
    assert(readFileSync(resolve(dirname(path),'agents/openai.yaml'),'utf8').includes('$'+dirname(f)))
  }
}
console.log(skills.length,'skills, references and privacy checks passed')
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
    assert(skills.includes(p.skill+'/SKILL.md'))
    p.cases.forEach(c=>cases.add(c))
    assert(p.steps.length>0)
    for(const {target,maskRequired,optional,options:o} of p.steps){
      assert.equal(optional,true)
      assert.equal(maskRequired,target!=='global')
      if(i&4)assert(!o.vibrance && !(o.channelSaturation>0))
      if(i&2)assert(!(o.darks<0))
      if(i&1 && !maskRequired)assert(o.highlights<=-15)
      assert.equal(!!o.channelTarget,'channelSaturation' in o)
      if (scene==='backlit' && i&8 && maskRequired)assert(target.includes('excluding clothing'))
    }
  }
}
assert.equal(cases.size,17)
assert.throws(()=>plan('unknown'))
assert.throws(()=>plan('hard',['--bad']))
console.log('10 scenes × 16 flag combinations passed, 17 case IDs covered')
import { mkdtempSync, symlinkSync, unlinkSync, rmdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
const temp=mkdtempSync(resolve(tmpdir(),'photo-plan-'))
const link=resolve(temp,'jialu-grade')
try {
  symlinkSync(resolve('skills/jialu-grade'),link,'dir')
  const actual=execFileSync(process.execPath,[resolve(link,'scripts/plan.mjs'),'backlit','--skin'])
  assert.deepEqual(JSON.parse(actual),plan('backlit',['--skin']))
  console.log('Installed skill CLI passed')
} finally {
  if(existsSync(link)) unlinkSync(link)
  rmdirSync(temp)
}
