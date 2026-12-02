const test=require('node:test');
const assert=require('node:assert/strict');
const initPostgresCron=require('../backend/utils/postgresCron');

test('schedules PostgreSQL maintenance and reminders in Jakarta timezone',()=>{
 const scheduled=[];
 const cron={schedule:(expression,callback,options)=>{const job={expression,callback,options,stop(){}};scheduled.push(job);return job;}};
 const pool={query:async()=>({rows:[]}),connect:async()=>({})};
 const jobs=initPostgresCron(pool,cron,{log(){},error(){}});
 assert.equal(scheduled.length,2);
 assert.equal(scheduled[0].expression,'0 0 * * *');
 assert.equal(scheduled[1].expression,'*/10 * * * *');
 assert.deepEqual(scheduled.map(job=>job.options.timezone),['Asia/Jakarta','Asia/Jakarta']);
 assert.equal(jobs.archiver,scheduled[0]);
 assert.equal(jobs.reminders,scheduled[1]);
});
