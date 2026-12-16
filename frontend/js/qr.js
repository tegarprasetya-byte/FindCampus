/* Fixed QR Version 3-L, byte mode, mask 0. Payload <=53 UTF-8 bytes. */
function qrMatrix(value){
 const bytes=Array.from(new TextEncoder().encode(value));if(bytes.length>53)throw Error('Kode terlalu panjang');
 const bits=[],push=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push((v>>>i)&1);};
 push(4,4);push(bytes.length,8);bytes.forEach(b=>push(b,8));push(0,Math.min(4,440-bits.length));while(bits.length%8)bits.push(0);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(bits.slice(i,i+8).reduce((n,b)=>n*2+b,0));for(let i=0;data.length<55;i++)data.push(i%2?17:236);
 const mul=(a,b)=>{let z=0;for(let i=7;i>=0;i--){z=(z<<1)^((z>>>7)*285);z^=((b>>>i)&1)*a;}return z;};
 const div=Array(15).fill(0);div[14]=1;let root=1;for(let i=0;i<15;i++){for(let j=0;j<15;j++){div[j]=mul(div[j],root);if(j+1<15)div[j]^=div[j+1];}root=mul(root,2);}
 const ecc=Array(15).fill(0);for(const b of data){const f=b^ecc.shift();ecc.push(0);for(let i=0;i<15;i++)ecc[i]^=mul(div[i],f);}
 const code=[...data,...ecc],n=29,m=Array.from({length:n},()=>Array(n).fill(null));
 const set=(x,y,v)=>{if(x>=0&&y>=0&&x<n&&y<n)m[y][x]=!!v;};
 for(const [cx,cy] of [[3,3],[25,3],[3,25]])for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const d=Math.max(Math.abs(x),Math.abs(y));set(cx+x,cy+y,d!==2&&d!==4);}
 for(let i=8;i<n-8;i++){set(6,i,i%2===0);set(i,6,i%2===0);}
 for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++)set(22+x,22+y,Math.max(Math.abs(x),Math.abs(y))!==1);
 const f=0x77c4,bit=i=>(f>>>i)&1;
 for(let i=0;i<=5;i++)set(8,i,bit(i));set(8,7,bit(6));set(8,8,bit(7));set(7,8,bit(8));for(let i=9;i<15;i++)set(14-i,8,bit(i));
 for(let i=0;i<8;i++)set(n-1-i,8,bit(i));for(let i=8;i<15;i++)set(8,n-15+i,bit(i));set(8,n-8,true);
 let k=0;for(let right=n-1;right>=1;right-=2){if(right===6)right=5;for(let v=0;v<n;v++){const y=((right+1)&2)===0?n-1-v:v;for(let j=0;j<2;j++){const x=right-j;if(m[y][x]!==null)continue;const b=k<code.length*8?(code[k>>>3]>>>(7-(k&7)))&1:0;k++;set(x,y,Boolean(b)^((x+y)%2===0));}}}
 return m;
}
function drawPickupQR(canvas,value){const m=qrMatrix(value),size=6;canvas.width=canvas.height=(m.length+8)*size;const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#000';m.forEach((r,y)=>r.forEach((b,x)=>{if(b)ctx.fillRect((x+4)*size,(y+4)*size,size,size);}));}
if(typeof module==='object'&&module.exports)module.exports={qrMatrix};