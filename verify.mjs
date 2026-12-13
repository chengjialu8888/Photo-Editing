import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { plan } from './skills/photo-grade/scripts/plan.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const source = join(root, 'skills')
const names = readdirSync(source).filter(n => n.startsWith('photo-'))
assert.equal(names.length, 9)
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
    assert(/\.(md|yaml)$/.test(f) || (name==='photo-grade' && f===join('scripts','plan.mjs')), f)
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
  console.log('9 standalone skills: references, metadata and privacy checks passed')
  if (!process.argv.includes('--docs')) {
    const home = join(temp,'empty home')
    mkdirSync(home)
    const dir = join(temp,'独立安装 photo-grade','photo-grade')
    const run = (folder,...args) => JSON.parse(execFileSync(process.execPath,
      [join(folder,'scripts','plan.mjs'),...args],
      {cwd:home,env:{HOME:home,USERPROFILE:home,PATH:''},encoding:'utf8'}))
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
    for(const {target,maskRequired,optional,options:o} of p.steps){
      assert.equal(optional,true)
      assert.equal(maskRequired,target!=='global')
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
