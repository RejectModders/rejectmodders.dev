// Kept apart from prefs.ts so the root layout can import it on the server.
import { STORAGE } from "./storage"

/**
 * Runs in <head> before the first paint: sets the theme, motion and
 * wallpaper attributes, and decides whether the boot screen shows. It only
 * ever shows when "/" is the page being loaded: once per browser session, on
 * every visit, or never, as chosen in Settings. Any key or click ends it.
 * Reduced motion gets the same screen, held still.
 */
export const headScript = `(function(){var d=document.documentElement,K=${JSON.stringify(STORAGE)};try{var s=localStorage,t=s.getItem(K.theme),m=s.getItem(K.motion),w=s.getItem(K.wallpaper);t=t==="light"||t==="dark"?t:"system";var dark=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);d.dataset.theme=dark?"dark":"light";d.dataset.themePref=t;d.dataset.motion=m==="reduce"?"reduce":"system";d.dataset.wallpaper=w==="plain"?"plain":"signal";var b=s.getItem(K.boot),q=sessionStorage;if(location.pathname==="/"&&b!=="off"&&(b==="always"||!q.getItem(K.booted))){q.setItem(K.booted,"1");d.dataset.boot="1";var end=function(){delete d.dataset.boot;removeEventListener("keydown",end,true);removeEventListener("click",end,true)};addEventListener("keydown",end,true);addEventListener("click",end,true);setTimeout(end,1700)}}catch(e){}})()`
