export const time = (s) => {
  const t = Math.round(s * 100)
  return (
    Math.floor(t / 6000) +
    ':' +
    String(Math.floor(t / 100) % 60).padStart(2, '0') +
    '.' +
    String(t % 100).padStart(2, '0')
  )
}
const compareIcon =
  '<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65"><rect x="1.5" y="3" width="17" height="14" rx="2.3"/><path d="M10 3v14"/></svg>'
export const compareButton = (label, k, i, ref) =>
  `<button type="button" data-kl-compare="${k},${i},${ref}">${compareIcon}${label}</button>`
export const jumpButton = (text, k, index, label) =>
  `<button type="button" data-kl-jump="${k},${index}" aria-label="回看第 ${k + 1} 圈${label}，${text.replace(/<[^>]*>/g, '')}">${text}</button>`
