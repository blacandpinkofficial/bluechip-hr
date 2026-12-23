export const rounds=['Technical Interview','HR Round','Other']
export const schedule=['Attended','No Response','Rescheduled','Interview Cancelled','Others']
export const results=['Awaiting Feedback','Selected','Rejected','Hold','Others']
export const joining=['Offered','Accepted','Joined','Declined','No Show']
export const reasons=['Skills mismatch','Salary mismatch','Availability','Location','Other']
export const outcomes=['pending','selected','rejected','on-hold','other']
export function profile(c={}){return {mobile:c.phone||'',company:c.company||'',city:c.location||'',current:c.currentCtc??'',expected:c.expectedCtc??''}}
export function increase(a,b){return Number(a)>0&&b!==''&&b!=null?((Number(b)-Number(a))*100/Number(a)).toFixed(1)+'%':'—'}
export function readFlow(raw){
 const x={}
 for(const k of ['mobile','company','city','current','expected','roundType','roundText','scheduledStatus','scheduleText','decision','decisionText','reason','remarks']){
 const t=String(raw[k]??'').trim()
 if(t.length>300)throw Error('Use at most 300 characters per field.')
 x[k]=t
 }
 if(x.mobile&&!/^[6-9]\d{9}$/.test(x.mobile))throw Error('Enter a 10-digit mobile number.')
 for(const k of ['current','expected'])if(x[k]&&!/^\d{1,9}$/.test(x[k]))throw Error('Enter a monthly salary in whole rupees.')
 for(const [k,opts,detail] of [['roundType',rounds,'roundText'],['scheduledStatus',schedule,'scheduleText'],['decision',results,'decisionText'],['reason',reasons,null]]){
 if(x[k]&&!opts.includes(x[k]))throw Error('Choose a valid option.')
 if(detail){if(/^Others?$/.test(x[k])){if(!x[detail])throw Error('Please specify the other option.')}else x[detail]=''}
 }
 if(x.decision!=='Rejected'){x.reason='';x.remarks=''}
 if(x.reason==='Other'&&!x.remarks)throw Error('Enter a rejection reason.')
 return x
}
export function statusData(x){
 return {attended:x.scheduledStatus==='Attended'?true:['No Response','Interview Cancelled'].includes(x.scheduledStatus)?false:null,outcome:outcomes[results.indexOf(x.decision)]||'pending'}
}
export function initial(i){
 return {...profile(i.candidate),scheduledStatus:i.attended===true?'Attended':'',decision:results[outcomes.indexOf(i.outcome)]||'',...i.flow?.fields}
}
