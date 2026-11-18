export const specialties = {
  all:'All specialties', 'primary-care':'Primary care', surgery:'Surgery', anesthesiology:'Anesthesiology',
  ophthalmology:'Ophthalmology', pain:'Pain medicine', dermatology:'Dermatology', pediatrics:'Pediatrics',
  obgyn:'OB/GYN', 'behavioral-health':'Behavioral health', emergency:'Emergency medicine',
  cardiology:'Cardiology', oncology:'Oncology', dentistry:'Dentistry'
};
export const categories = {scope:'Scope of practice',payment:'Payment',regulation:'Regulation',workforce:'Workforce',publichealth:'Public health'};
export const statuses = {active:'Active', 'passed-chamber':'Passed one chamber', proposed:'Proposed', rule:'Rule', enacted:'Enacted'};
export const urgencies = {high:'High priority',medium:'Medium priority',low:'Low priority',watch:'Monitor'};
export const types = ['bill','joint_resolution','ballot_measure','agency_rule','federal_bill','cms_rule','executive_action'];
export const actions = {call:'Call',email:'Email',find_legislator:'Find my legislators',witness_form:'Submit witness form',public_comment:'Submit public comment',attend_hearing:'Attend hearing',join_org:'Read advocacy guidance',read:'Read text',other:'Open resource'};
export const tabs = {all:'All items',mo:'Missouri',federal:'Federal',scope:'Scope of practice',enacted:'Enacted',watch:'Watch list'};
export const active = bill => !bill.closed && bill.status !== 'enacted';
export function centralDay(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
}
export function session(calendar, today = centralDay()) {
  const days = (from,to) => Math.round((Date.parse(to)-Date.parse(from))/86400000);
  if (calendar.start && today >= calendar.start && today <= calendar.passage) {
    return {label:'In session · Day '+(days(calendar.start,today)+1), daily:true, staleDays:7};
  }
  if (calendar.prefile && today >= calendar.prefile && today < calendar.start) {
    return {label:'Pre-filing',daily:true,staleDays:7};
  }
  const since = days(calendar.adjournment,today);
  return {label:'Interim',daily:since>=0 && since<=7,staleDays:30};
}
export function safeLink(value) {
  try {
    const url = new URL(value);
    if (['https:','mailto:','tel:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  return '';
}
export const resources = [
  ['Missouri advocacy','Missouri State Medical Association','Physician advocacy and legislative resources','https://www.msma.org/'],
  ['Missouri advocacy','MAOPS','Osteopathic physician advocacy','https://www.maops.org/'],
  ['Missouri government','Missouri House','Bills, committees and hearing notices','https://house.mo.gov/'],
  ['Missouri government','Missouri Senate','Bill actions and Senate hearings','https://www.senate.mo.gov/'],
  ['Missouri government','Missouri Register','Proposed and final state agency rules','https://www.sos.mo.gov/adrules/moreg/moreg'],
  ['Federal tools','Congress.gov','Federal legislation and committee activity','https://www.congress.gov/'],
  ['Federal tools','Regulations.gov','Federal dockets and public comments','https://www.regulations.gov/'],
  ['Federal tools','CMS','Medicare and Medicaid policy','https://www.cms.gov/'],
  ['National organizations','AMA','National physician advocacy','https://www.ama-assn.org/'],
  ['National organizations','ADA','National dental advocacy','https://www.ada.org/']
];
export const professions = ['APRNs','CRNAs','Optometrists','Pharmacists','Physician assistants','Naturopaths','Psychologists','Chiropractors','Expanded-function dental auxiliaries'];
