const {test}=require('node:test');const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..','frontend',p),'utf8');
test('mobile chat has a fixed dynamic viewport, internal message scroll and always reachable composer',()=>{
 const css=read('css/chat-mobile.css');
 assert.match(read('chat.html'),/chat-mobile.css\?v=3/);
 assert.match(css,/height:100dvh/);
 assert.match(css,/\.chat-page \.room-body\s*\{[\s\S]*?overflow-y:auto/);
 assert.match(css,/\.chat-page \.room-input\s*\{[\s\S]*?flex:0 0 auto/);
 assert.match(css,/\.input-box input\[type=text\][\s\S]*?font-size:16px/);
});
test('mobile chat switches between full contact list and conversation without hiding contact details',()=>{
 const css=read('css/chat-mobile.css'),html=read('chat.html'),js=read('js/chat.js');
 assert.match(css,/\.chat-page:not\(\.is-room-open\) \.chat-room\{display:none\}/);
 assert.match(css,/\.chat-page\.is-room-open \.chat-list-card\{display:none\}/);
 assert.match(css,/\.chat-item \.pv\{display:block/);
 assert.match(css,/\.chat-item \.avatar\{display:flex/);
 assert.match(html,/id="chatBack"/);
 assert.match(js,/function showChatList\(\)/);
 assert.match(html,/id="chatProfile"/);
});
