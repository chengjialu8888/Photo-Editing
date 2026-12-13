// Parameter planning only. No image bytes or API credentials are read here.
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const presets = {
  white: ['daylight', ['01'], {contrast: 7, highlights: -10}, ['shaded face', {exposure: 0.16}]],
  backlit: ['daylight', ['11','13'], {highlights: -16, shadows: 6}, ['shaded subject', {exposure: 0.22, shadows: 9}]],
  hard: ['daylight', ['08','12'], {highlights: -9, shadows: 5}, ['sunlit fabric with clipped-looking folds', {highlights: -6}]],
  foliage: ['rich-color', ['04','09','14'], {}, ['distracting foliage away from the face', {highlights: -8, darks: -4}]],
  warm: ['rich-color', ['06','07'], {contrast: 5}, ['warm background', {darks: -7}]],
  brightColor: ['rich-color', ['10','16'], {}, ['distracting background reflections', {highlights: -6}]],
  amber: ['muted', ['02','17'], {}, ['yellow textile glare excluding sunlit skin', {highlights:-5}]],
  glare: ['muted', ['15'], {highlights: -22, contrast: -4}, ['bright background', {brightness: -8}]],
  ice: ['selective', ['05'], {contrast: 6}, ['deep water', {darks:-6}]],
  gold: ['selective', ['03'], {contrast: 7, highlights:-9}, ['gold surface', {darks:-6}]]
}
export function plan(scene, flags = []) {
  if (!Object.hasOwn(presets,scene) || flags.some(f=>!['--bright','--dark','--skin','--vivid'].includes(f))) throw Error('Unknown scene or flag')
  const [skill, cases, main, [target, optional]] = presets[scene]
  const has = f=>flags.includes('--'+f)
  if (has('skin') && skill === 'selective') return {stop:'Isolate background first. For a portrait choose daylight, rich-color or muted.',steps:[]}
  function step(name, src) {
    const o={...src}
    if (has('vivid') && o.contrast>0) delete o.contrast
    if (has('dark')) {
      if (o.darks<0) delete o.darks
      if (o.contrast>0) o.contrast=Math.round(o.contrast/2)
    }
    if (has('bright') && name==='global') o.highlights=Math.min(o.highlights??0,-15)
    if (has('bright') && o.exposure>0) o.exposure=Math.min(o.exposure,.12)
    return {target:name, maskRequired:name!=='global', featherRequired:name!=='global', optional:true, options:o}
  }
  return {skill:'photo-'+skill,cases, status:'unrendered proposal', review:['Compare with a tone-only version. Check yellow highlights and blue shadows together before keeping any tint.', 'Distinguish a color on a material from sunlight across surfaces. Preserve the light source.'],steps:[step('global',main),step(scene==='backlit' && has('skin')?'shaded face excluding clothing':target,optional)].filter(s=>Object.keys(s.options).length)}
}
if (process.argv[1] && fileURLToPath(import.meta.url)===realpathSync(process.argv[1])) {
  const [scene,...flags]=process.argv.slice(2)
  console.log(scene?JSON.stringify(plan(scene,flags),null,2):Object.keys(presets).join(' '))
}
