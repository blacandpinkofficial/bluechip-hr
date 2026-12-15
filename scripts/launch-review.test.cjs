const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const {transform}=require('next/dist/build/swc');

async function route(file,mocks) {
  const filename=path.resolve(__dirname,'..',file);
  const {code}=await transform(fs.readFileSync(filename,'utf8'),{filename,jsc:{parser:{syntax:'ecmascript'}},module:{type:'commonjs'}});
  const m=new Module(filename,module);
  m.require=n=>Object.hasOwn(mocks,n)?mocks[n]:require(n);
  m._compile(code,filename);
  return m.exports;
}

test('sign out clears the HR session and agency and only returns to a fixed app origin',async()=>{
  const destroyed=[];
  const api=await route('app/api/auth/logout/route.js',{
    'next/headers':{cookies:()=>({get:()=>({value:'synthetic'})})},
    '@/lib/auth':{COOKIE:'bc_session',destroySession:async token=>destroyed.push(token)},
    '@/lib/prisma':{AGENCY_COOKIE:'bc_agency'}
  });
  for (const url of ['?from=ungalpro','?from=other']) {
    const response=await api.GET(new Request('https://hr.ungalpro.com/api/auth/logout'+url));
    assert.equal(response.status,303);
    assert.equal(response.headers.get('location'),url==='?from=ungalpro'?'https://app.ungalpro.com/login?out=1':'/login');
    for(const name of ['bc_session','bc_agency']) assert.equal(response.cookies.get(name).value,'');
  }
  assert.equal((await api.POST()).headers.get('location'),'/login');
  assert.equal(destroyed.length,3);
});
test('partial agency outage preserves healthy public roles without exposing client details',async()=>{
  const api=await route('app/api/public/all-jobs/route.js',{
    '@/lib/prisma':{MAIN:'main',ensureAgencies:async()=>[],agencySlugs:()=>['main','other'],
      runAs:async(slug,fn)=>{if(slug==='other')throw Error('offline test');return fn()},
      prisma:{requirement:{findMany:async()=>[{id:'x',designation:'Driver',clientName:'private-customer'}]}}},
    '@/lib/settings':{getSettings:async()=>({careersEnabled:true,companyName:'Agency'})},
    '@/app/careers/format':{payLine:()=>null,expLine:()=>null,shiftLabel:()=>null}
  });
  const response=await api.GET();
  const data=await response.json();
  assert.equal(data.partial,true);
  assert.equal(data.jobs.length,1);
  assert.equal(data.jobs[0].title,'Driver');
  assert.ok(!JSON.stringify(data).includes('private-customer'));
});
