// Calls Wrapped – kleine Verbesserungen, die Seite funktioniert auch ohne JavaScript.
document.documentElement.classList.add('js')

document.addEventListener('DOMContentLoaded', () => {
  const header = document.querySelector('.site-header')
  const onScroll = () => header && header.classList.toggle('scrolled', window.scrollY > 8)
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })

  const items = document.querySelectorAll('.reveal')
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('in'))
    return
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('in')
          io.unobserve(e.target)
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  )
  items.forEach((el) => io.observe(el))
})
