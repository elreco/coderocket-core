// Run before first paint. Static builds load this same source as a local script
// so the sandbox can keep its strict script policy and zero network connections.
export const firstPaint = `(function(){
  var root=document.documentElement, mode='system';
  try {
    var saved=localStorage.getItem('theme');
    if(saved==='light'||saved==='dark')mode=saved;
  } catch {}
  root.dataset.appearance=mode;
  root.dataset.theme=mode==='system' ? (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light') : mode;
})();`
