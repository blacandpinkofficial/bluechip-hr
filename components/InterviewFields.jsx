"use client";
import React from 'react'
import {rounds,schedule,results,reasons,increase,initial,readFlow} from '../lib/hrFlow.mjs'
export function InterviewFields({value:v,change,original='',compact=false}){
 const field=(k,label,opts,type='text')=>{
 const props={className:'input mt-1',value:v[k]??'',onChange:e=>change({...v,[k]:e.target.value})}
 return <label className="block text-sm text-slate-700">{label}{opts?<select {...props}><option value="">Choose…</option>{opts.map(o=><option key={o}>{o}</option>)}</select>:<input {...props} maxLength={300} type={type} min={type==='number'?0:undefined}/>}</label>}
 return <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 col-span-full">
 {!compact&&<>{field('mobile','Candidate mobile number',null,'tel')}{field('company','Current organisation / company')}{field('city','Current location')}{field('roundType','Interview round',rounds)}
 {v.roundType==='Other'&&field('roundText','Other round')}
 {field('current','Current take-home ₹ / month',null,'number')}{field('expected','Expected take-home ₹ / month',null,'number')}
 <div className="col-span-full text-sm bg-chip-50 text-chip-800 rounded px-3 py-2">Expected salary change <b>{increase(v.current,v.expected)}</b></div></>}
 {field('scheduledStatus','Scheduled status',schedule)}{field('decision','Interview status',results)}
 {v.scheduledStatus==='Others'&&field('scheduleText','Other scheduled status')}
 {v.scheduledStatus==='Rescheduled'&&original!=='Rescheduled'&&field('newTime','Revised date and time',null,'datetime-local')}
 {v.decision==='Others'&&field('decisionText','Other interview status')}
 {v.decision==='Rejected'&&<>{field('reason','Rejection reason',reasons)}{field('remarks','Remarks')}</>}
 </div>
}
export function InterviewEdit({i,save,canWrite}){
 const [v,set]=React.useState(()=>initial(i)),[err,error]=React.useState(''),[busy,wait]=React.useState(false)
 const old=initial(i)
 const history=i.flow?.history||[]
 return <div className="min-w-[14rem] text-sm">
 <div>{old.scheduledStatus|| (i.outcome==='no-show'?'No-show':'Scheduled')} · {old.decision||'Undecided'}</div>
 {old.decision==='Awaiting Feedback'&&new Date(i.scheduledAt)<=new Date()&&<div className="text-amber-800 font-medium">Follow up for feedback</div>}
 <details><summary className="cursor-pointer text-chip-700 py-2">{canWrite?'Edit interview':'View interview'} · History ({history.length})</summary>
 <fieldset disabled={!canWrite||busy} className="w-[min(30rem,78vw)]"><InterviewFields value={v} change={set} original={old.scheduledStatus}/>
 {err&&<p role="alert" className="text-red-700">{err}</p>}
 {canWrite&&<button type="button" className="btn-primary mt-3" onClick={async()=>{try{
 if(v.scheduledStatus==='Rescheduled'&&old.scheduledStatus!=='Rescheduled'&&!v.newTime)throw Error('Choose the new date and time.');const fields=readFlow(v); const at=fields.scheduledStatus==='Rescheduled'&&old.scheduledStatus!=='Rescheduled'?new Date(v.newTime).toISOString():null
 wait(true);await save(i.id,{fields,version:i.updatedAt,...(at?{scheduledAt:at}:{})},'Interview saved')
 }catch(e){error(e.message)}finally{wait(false)}}}>Save interview</button>}</fieldset>
 {history.slice().reverse().map((h,n)=><div key={n} className="mt-2 border-t pt-2">Round {h.round} · {new Date(h.at).toLocaleString('en-IN')} · {h.fields?.roundText||h.fields?.roundType} · {h.fields?.scheduledStatus||'Scheduled'} · {h.fields?.decision||h.outcome} {h.feedback}</div>)}</details></div>
}
