const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
test('Findy anger uses the requested single hmph clip only on angry click',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../frontend/js/tutorial.js'),'utf8');
 assert.match(source,/function playAngryHmph\(\)/);
 assert.match(source,/new Audio\('img\/findy-angry-hmph\.mp3\?v=1'\)/);
 assert.match(source,/mascotTalk\(message,'angry'\);playAngryHmph\(\)/);
 assert.doesNotMatch(source.slice(source.indexOf('function startIdle()'),source.indexOf('function endDemo()')),/playAngryHmph\(/);
 assert.ok(fs.statSync(path.join(__dirname,'../frontend/img/findy-angry-hmph.mp3')).size>1000);
});