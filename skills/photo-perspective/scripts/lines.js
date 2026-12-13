// Source-image coordinates, x right and y down. Positive roll is clockwise.
const lineReview = (() => {
  const angle = (cross, run) => Math.atan2(cross, run) * 180 / Math.PI
  function measure(kind, a, b, error = 2) {
    if (!['h','v','depth'].includes(kind) || !Number.isFinite(error) || error < 0 ||
        ![a,b].every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)))
      throw new TypeError('请检查线段和定位误差')
    const x = b[0]-a[0], y = b[1]-a[1]
    if (x === 0 && y === 0) throw new RangeError('请分开点选两个端点')
    if (kind === 'depth') return {kind,a,b}
    const run = Math.abs(kind === 'h' ? x : y)
    const cross = kind === 'h' ? y*Math.sign(x) : -x*Math.sign(y)
    if (run <= Math.abs(cross)) throw new RangeError('请核对横竖方向，纵深线请选保留')
    return {kind,a,b,roll:angle(cross,run),lo:angle(cross-2*error,run),hi:angle(cross+2*error,run)}
  }
  function review(lines) {
    const refs = lines.filter(l => l.kind !== 'depth')
    if (refs.length < 2) return {state:'few'}
    const lo = Math.max(...refs.map(l => l.lo)), hi = Math.min(...refs.map(l => l.hi))
    if (lo > hi) return {state:'mixed'}
    if (lo <= 0 && hi >= 0) return {state:'level'}
    // Use the median observed tilt constrained to the shared uncertainty range.
    const sorted = refs.map(l=>l.roll).sort((a,b)=>a-b)
    const mid = Math.floor(sorted.length/2)
    const median = (sorted[mid] + sorted[sorted.length-1-mid])/2
    return {state:'trial', rotate:-Math.max(lo,Math.min(hi,median))}
  }
  return {measure,review}
})()
if (typeof module !== 'undefined') module.exports = lineReview
