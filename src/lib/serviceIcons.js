// Small line icons, picked from the words in a service's name.
const draw = (path) => `<svg class="icon" viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`
const icons = [
  [/emergency|storm|disaster|accident|backup|no hot/i, '<path d="M12 3 2.5 20h19Z"/><path d="M12 10v4M12 17.2v.1"/>'],
  [/inspect|locat|camera|assess|odor|sensor/i, '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>'],
  [/clean|wash|flush|jetting|sanit|drain|leak|water|sewer|pipe|line\b/i, '<path d="M12 3c4 5 6.5 8 6.5 11.5a6.5 6.5 0 0 1-13 0C5.500 11 8 8 12 3Z"/><path d="M9 15a3 3 0 0 0 3 3"/>'],
  [/tire|wheel|truck|tow|car\b|auto|trailer|vehicle|motorcycle|roadside|rv\b/i, '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.500"/><path d="M12 3v5.500M12 15.500V21M3 12h5.500M15.500 12H21"/>'],
  [/tree|stump|brush|land|farm|palm|lawn/i, '<path d="M12 21v-7M12 3l6 8h-3l4 5H5l4-5H6Z"/>'],
  [/event|wedding|party|festival/i, '<path d="M4 21 9 8l7 7Z"/><path d="M14 4v2M20 10h-2M18 4l-2 3"/>'],
  [/install|new\b|replace|custom|build/i, '<path d="M4 20V10l8-6 8 6v10Z"/><path d="M12 11v6M9 14h6"/>'],
  [/paint|finish|texture|coat|seal|stain|resurfac|skim/i, '<path d="M4 4h14v6H4Z"/><path d="M18 7h3v5h-9v3"/><path d="M10.500 15h3v6h-3Z"/>'],
  [/pest|ant\b|roach|bug|termite|spider|flea|wasp|mosquito|mouse|rat\b|rodent/i, '<ellipse cx="12" cy="14" rx="4.500" ry="6"/><circle cx="12" cy="6" r="2"/><path d="M7.500 12 4 10M7.500 15H3.500M8 18l-3 2M16.500 12 20 10M16.500 15h4M16 18l3 2"/>'],
  [/./, '<path d="M14.500 6.500a4 4 0 0 1 5-3.500l-2.500 2.500 1.500 2L21 5a4 4 0 0 1-5.500 5L7 18.500a2 2 0 0 1-3-3Z"/>'],
]
export const serviceIcon = (title) => draw(icons.find(([match]) => match.test(title || ' '))[1])
