// Kept apart from prefs.ts so the root layout can import it on the server.
import { ATTRIBUTES, OPTIONS } from "./options"
import { PREFIX, STORAGE } from "./storage"

const allowed = Object.fromEntries(ATTRIBUTES.map((name) => [name, OPTIONS[name]]))

// Values written into the script are escaped so none can close the tag or break a line.
const literal = (value: unknown) => JSON.stringify(value).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)

/**
 * Runs in <head> before the first paint: sets the theme and the other
 * attributes the styles read, and decides whether the boot screen shows. It
 * only ever shows when "/" is the page being loaded: once per browser session,
 * on every visit, or never, as chosen in Settings. Any key or click ends it.
 * Reduced motion gets the same screen, held still.
 */
export const headScript = `(function(){var d=document.documentElement,K=${literal(STORAGE)},A=${literal(allowed)};try{var s=localStorage,t=s.getItem(K.theme);t=t==="light"||t==="dark"?t:"system";var dark=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);d.dataset.theme=dark?"dark":"light";d.dataset.themePref=t;for(var n in A){var v=s.getItem(${literal(PREFIX)}+n);d.dataset[n]=A[n].indexOf(v)<0?A[n][0]:v}var b=s.getItem(K.boot),q=sessionStorage;if(location.pathname==="/"&&b!=="off"&&(b==="always"||!q.getItem(K.booted))){q.setItem(K.booted,"1");d.dataset.boot="1";var end=function(){delete d.dataset.boot;removeEventListener("keydown",end,true);removeEventListener("click",end,true)};addEventListener("keydown",end,true);addEventListener("click",end,true);setTimeout(end,1700)}}catch(e){}})()`
