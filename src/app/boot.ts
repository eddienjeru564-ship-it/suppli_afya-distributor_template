/*
 * What shows before the page's scripts are ready, and what happens when they don't arrive.
 * All of it is inline in the HTML, so it works even when nothing else has downloaded yet.
 *
 *  - A thin bar along the top, like Google's, from 0.4 s until the page can be used. A quick load
 *    never shows it. It doesn't move for people who've asked for reduced motion.
 *  - After 12 s still not ready: a small "Still loading" note with "Try again", which reloads.
 *  - A page script that fails to download before the page is ready reloads the page once, so a
 *    dropped connection doesn't leave dead buttons. Once per tab, so it can never loop.
 *
 * The page sets data-ready on <html> once it is usable (see MotionProvider), and clears the
 * once-only flag so a later visit can retry again.
 */

export const BOOT_STYLE = `
#boot{position:fixed;inset:0 0 auto;z-index:100;height:3px;overflow:hidden;pointer-events:none;opacity:0;animation:boot-in 0s .4s forwards}
#boot>span{display:block;height:100%;width:40%;border-radius:0 3px 3px 0;background:var(--accent,#4b3a8c);animation:boot-run 1.3s cubic-bezier(.45,0,.25,1) infinite}
@keyframes boot-in{to{opacity:1}}
@keyframes boot-run{from{transform:translateX(-100%)}to{transform:translateX(260%)}}
#boot-slow{display:none}
html[data-slow]:not([data-ready]) #boot-slow{display:flex;position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom));z-index:100;transform:translateX(-50%);align-items:center;gap:12px;white-space:nowrap;border-radius:999px;background:#1c1a17;color:#f5f3ee;padding:10px 16px;font:500 14px/1.3 system-ui,sans-serif;box-shadow:0 10px 30px -12px rgb(0 0 0/.5)}
#boot-slow a{color:#fff;font-weight:700;text-decoration:underline;text-underline-offset:3px}
html[data-ready] #boot{display:none}
@media (prefers-reduced-motion:reduce){#boot>span{width:100%;opacity:.45;animation:none}}
`.replace(/\n/g, "");

export const BOOT_SCRIPT = `(function(){var d=document.documentElement,k="sa-reloaded";
setTimeout(function(){if(!d.hasAttribute("data-ready"))d.setAttribute("data-slow","")},12000);
function retry(){if(d.hasAttribute("data-ready"))return;try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,"1")}catch(e){return}location.reload()}
addEventListener("click",function(e){var t=e.target;if(t&&t.id==="boot-retry"){e.preventDefault();location.reload()}});
addEventListener("error",function(e){var t=e.target;if(t&&t.tagName==="SCRIPT"&&/\\/_next\\/static\\//.test(t.src||""))retry()},true);
addEventListener("unhandledrejection",function(e){var r=e.reason,m=r?String(r.name)+" "+String(r.message):"";if(/ChunkLoad|Loading chunk|fetching the script|dynamically imported module/i.test(m))retry()});
})();`;

/** Called once the page is usable. */
export function markReady() {
  document.documentElement.setAttribute("data-ready", "");
  try {
    sessionStorage.removeItem("sa-reloaded");
  } catch {
    /* private mode */
  }
}
