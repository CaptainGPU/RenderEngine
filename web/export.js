export function gameHTML(scene, script) {
  // JSON must stay inside the inert data block even when imported from a file.
  const level = JSON.stringify(scene).replaceAll('<', '\\u003c')
  return `<!doctype html><html lang="uk"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ПРОМІНЬ · Гра</title>
<style>
body{margin:0;background:#10151d;color:white;font:14px system-ui}
canvas{display:block;width:100vw;height:100dvh}
button,output,div{position:fixed;top:12px;padding:9px 14px;border-radius:10px;background:#10151dd9;border:none;color:white}
button{cursor:pointer;right:12px}div{left:12px}b{color:#64ebbc}
output{top:auto;bottom:15px;left:50%;transform:translateX(-50%);text-align:center;pointer-events:none}
</style>
<canvas></canvas><div><b id="api"></b> <span id="fps"></span></div>
<button>Почати знову</button><output id="hint">WASD · Shift — біг · C — присісти · Пробіл — дія</output>
<script type="application/json" id="level">${level}</script>
<script>${script.replace(/<\/script/gi, '<\\/script')}</script></html>`
}
