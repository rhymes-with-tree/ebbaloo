/** Lets any page lock the app (the bird button's Lock). The app itself says how, once it's open. */
let how: (() => void) | null = null
export function onLockNow(f: () => void) { how = f; return () => { if (how === f) how = null } }
export const lockTheApp = () => how?.()
