const test=require('node:test');
const assert=require('node:assert/strict');
const {createInMemoryRateLimiter}=require('../backend/middleware/inMemoryRateLimit');
test('allows requests within the configured limit and returns 429 after it',()=>{
 let now=1000,next=0;
 const middleware=createInMemoryRateLimiter({windowMs:60000,max:2,now:()=>now});
 const run=()=>{
  const headers={};
  const res={setHeader(k,v){headers[k]=v;return this;},status(code){this.statusCode=code;return this;},json(body){this.body=body;return this;}};
  middleware({ip:'203.0.113.5'},res,()=>{next++;});
  return res;
 };
 assert.equal(run().statusCode,undefined);
 assert.equal(run().statusCode,undefined);
 const limited=run();
 assert.equal(limited.statusCode,429);
 assert.equal(limited.headers,undefined);
 assert.equal(next,2);
 now+=60001;
 assert.equal(run().statusCode,undefined);
});
test('isolates limits by client IP',()=>{
 let now=1000;
 const middleware=createInMemoryRateLimiter({windowMs:60000,max:1,now:()=>now});
 const invoke=ip=>{const res={setHeader(){},status(code){this.code=code;return this;},json(){return this;}};middleware({ip},res,()=>{});return res.code;};
 assert.equal(invoke('192.0.2.1'),undefined);
 assert.equal(invoke('192.0.2.1'),429);
 assert.equal(invoke('192.0.2.2'),undefined);
});
