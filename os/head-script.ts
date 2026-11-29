// Kept apart from prefs.ts so the root layout can import it on the server.
import { STORAGE } from "./storage"

/**
 * Runs in <head> before the first paint: sets the theme, motion and
 * wallpaper attributes, and decides whether the first visit boot screen
 * plays (only on "/", only once, never with reduced motion).
 */
export const headScript = `(function(){var d=document.documentElement,K=${JSON.stringify(STORAGE)};try{var s=localStorage,t=s.getItem(K.theme),m=s.getItem(K.motion),w=s.getItem(K.wallpaper);t=t==="light"||t==="dark"?t:"system";var dark=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);d.dataset.theme=dark?"dark":"light";d.dataset.themePref=t;d.dataset.motion=m==="reduce"?"reduce":"system";d.dataset.wallpaper=w==="plain"?"plain":"signal";var first=!s.getItem(K.booted);s.setItem(K.booted,"1");var still=m==="reduce"||matchMedia("(prefers-reduced-motion: reduce)").matches;if(first&&!still&&location.pathname==="/"){d.dataset.boot="1";var end=function(){delete d.dataset.boot;removeEventListener("keydown",end,true);removeEventListener("pointerdown",end,true)};addEventListener("keydown",end,true);addEventListener("pointerdown",end,true);setTimeout(end,1700)}}catch(e){}})()`
