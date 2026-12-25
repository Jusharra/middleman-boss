// Browser storage can be blocked, so never let it break the page.
const wrap = (kind) => ({
  get: (k) => { try { return window[kind].getItem(k) } catch { return null } },
  set: (k, v) => { try { window[kind].setItem(k, v) } catch { /* blocked */ } },
  del: (k) => { try { window[kind].removeItem(k) } catch { /* blocked */ } },
})
export const local = wrap('localStorage')
export const session = wrap('sessionStorage')
