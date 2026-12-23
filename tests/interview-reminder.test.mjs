import test from "node:test";
import assert from "node:assert/strict";
import { interviewReminder } from "../lib/interviewReminder.mjs";

const interview = {
  candidate:{name:"Anu & Priya",phone:"+91 90000 00000"},
  requirement:{designation:"Sales",clientName:"A & B"},
  mode:"video", scheduledAt:"2030-01-01T19:30:00Z",
  flow:{fields:{company:"Wrong employer",mobile:"8000000000"}}
};
test("opens the interview mobile with the hiring company and correct IST day",()=>{
  const link=new URL(interviewReminder(interview,0).url);
  assert.equal(link.origin+link.pathname,"https://web.whatsapp.com/send");
  assert.equal(link.searchParams.get("phone"),"918000000000");
  const message=link.searchParams.get("text");
  for(const part of ["Anu & Priya","A & B","Sales","2 January 2030","1:00 AM IST","video","YES"]) assert.ok(message.includes(part),part);
  assert.ok(!message.includes("Wrong employer"));
});
test("invalid numbers, past slots and cancelled or completed interviews cannot open a draft",()=>{
  for (const extra of [{attended:true},{outcome:"selected"},{scheduledAt:"bad"},{flow:{fields:{scheduledStatus:"Interview Cancelled"}}},{flow:{fields:{mobile:"000"}}}])
    assert.ok(!interviewReminder({...interview,...extra},0)?.url);
  assert.equal(interviewReminder(interview,Date.parse(interview.scheduledAt)),null);
  assert.ok(interviewReminder({...interview,flow:null},0).url.includes("phone=919000000000"));
});
