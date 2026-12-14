// Compare the roles chosen by the photographer, never raw coordinates across frames.
import { readFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const roles = [
  ['focus','near','主体 − 邻景'], ['focus','rival','主体 − 干扰'],
  ['light','shade','受光 − 背光'], ['backLight','backShade','背景亮面 − 暗面'],
  ['accent','other','点睛色 − 邻色'], ['skin','near','肤色 − 邻景'],
  ['skinCheck','skin','待查肤色 − 参照']
]
const axes = ['L','a','b','C']

function readRegions(report, reference) {
  if (!report?.regions || !Array.isArray(report.readings) ||
      (reference && report.mode !== 'original')) {
    throw Error('参考图请单独导出。目标请用光色复核页导出原片或原片与试调的记录。')
  }
  const count = report.mode === 'original' ? 1 : 2
  for (const key of new Set(roles.flatMap(r => r.slice(0,2)))) {
    const samples = report.regions[key]
    if (samples === undefined) continue
    if (!Array.isArray(samples) || samples.length !== count ||
        samples.some(p => axes.some(a => !Number.isFinite(p?.[a])))) {
      throw Error('区域读数缺失，请重新导出 ' + key)
    }
  }
  return report.regions
}

export function compare(ref, target) {
  const a = readRegions(ref,true), b = readRegions(target,false)
  const rows = []
  for (const [left,right,label] of roles) {
    if (!a[left] || !a[right] || !b[left] || !b[right]) continue
    const gap = (img,t) => Object.fromEntries(axes.map(k =>
      [k, Number((img[left][t][k] - img[right][t][k]).toFixed(2))]))
    const row = {label, reference:gap(a,0), original:gap(b,0)}
    if (b[left].length === 2) row.trial = gap(b,1)
    rows.push(row)
  }
  if (!rows.length) throw Error('两图没有共同的配对区域。请各自标记同一组角色，如受光面与背光面。')
  return rows
}
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try {
    const files = process.argv.slice(2)
    if (files.length !== 2) throw Error('用法  node compare.mjs reference.json target.json')
    const rows = compare(...files.map(p => JSON.parse(readFileSync(p,'utf8'))))
    console.log(JSON.stringify(rows,null,2))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
