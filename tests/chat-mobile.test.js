const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('mobile chat has a fixed dynamic viewport, internal message scroll and always reachable composer',()=>{
 const css=read('css/chat-mobile.css');
 assert.match(read('chat.html'),/chat-mobile.css\?v=1/);
 assert.match(css,/height:100dvh/);
 assert.match(css,/\.chat-page \.room-body\s*\{[\s\S]*?overflow-y:auto/);
 assert.match(css,/\.chat-page \.room-input\s*\{[\s\S]*?flex:0 0 auto/);
 assert.match(css,/\.input-box input\[type=text\][\s\S]*?font-size:16px/);
});