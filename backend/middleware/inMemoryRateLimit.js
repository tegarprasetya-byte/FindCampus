function createInMemoryRateLimiter({windowMs=15*60*1000,max=10,message='Terlalu banyak permintaan. Coba lagi nanti.',now=Date.now,maxEntries=10000}={}){
 if(!Number.isFinite(windowMs)||windowMs<1000||!Number.isInteger(max)||max<1)throw new TypeError('Konfigurasi rate limiter tidak valid.');
 const buckets=new Map();
 return function rateLimit(req,res,next){
  const current=now();
  const key=String(req.ip||req.socket?.remoteAddress||'unknown').slice(0,100);
  let entry=buckets.get(key);
  if(!entry||current-entry.startedAt>=windowMs)entry={startedAt:current,count:0};
  entry.count+=1;
  buckets.set(key,entry);
  if(buckets.size>maxEntries){
   for(const [id,value] of buckets){if(current-value.startedAt>=windowMs)buckets.delete(id);}
   while(buckets.size>maxEntries)buckets.delete(buckets.keys().next().value);
  }
  const remaining=Math.max(0,max-entry.count);
  res.setHeader?.('RateLimit-Limit',String(max));
  res.setHeader?.('RateLimit-Remaining',String(remaining));
  res.setHeader?.('RateLimit-Reset',String(Math.ceil((entry.startedAt+windowMs)/1000)));
  if(entry.count>max){
   res.setHeader?.('Retry-After',String(Math.max(1,Math.ceil((entry.startedAt+windowMs-current)/1000))));
   return res.status(429).json({success:false,message});
  }
  return next();
 };
}
module.exports={createInMemoryRateLimiter};
