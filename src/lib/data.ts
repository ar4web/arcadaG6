import { workingDaysBetween } from './ksa.ts';
export type Role = 'Admin' | 'Manager' | 'Viewer' | 'Finance' | 'Employee' | 'Vendor';
export type Page = 'dashboard' | 'employees' | 'leave' | 'recruitment' | 'analytics' | 'performance' | 'compliance' | 'lifecycle' | 'reports' | 'templates' | 'ai' | 'payroll' | 'expenses' | 'invoicing' | 'attendance' | 'settings' | 'help';
import { CLOSED_STATUSES } from './status.ts';
export { CLOSED_STATUSES };

export type Employee = { id: string; name: string; email: string; department: string; title: string; location: string; status: 'Active' | 'On leave' | 'Exited' | 'Runaway'; startDate: string; engagement: number; performance: number; leaveBalance: number; nationality: 'Saudi' | 'Expat'; salary: number; allowances: number; exitDate?: string; exitReason?: string; bankIban?: string; personalId?: string };
export type EmployeeDocument = { id: string; employeeId: string; type: string; number: string; issueDate: string; expiryDate: string; qiwaAuthenticated: boolean };
export type TransferRequest = { id: string; employeeId: string; fromDepartment: string; toDepartment: string; fromTitle: string; toTitle: string; effectiveDate: string; reason: string; status: 'Pending' | 'Approved' | 'Declined'; applied?: boolean };
export type OnboardingProgress = Record<string, string[]>;
export type LeaveRequest = { id: string; employeeId: string; type: string; start: string; end: string; days: number; status: 'Pending' | 'Approved' | 'Declined' };
export type Candidate = { id: string; name: string; title: string; stage: 'Applied' | 'Screening' | 'Interview' | 'Offer' | 'Hired'; source: string };
export type AuditEvent = { id: string; action: string; date: string; user: string };
export const departments = ['Engineering', 'Product', 'Sales', 'Marketing', 'Operations', 'Human Resources', 'Finance'];
export const departmentColors = ['#7c3aed', '#a78bfa', '#3d4a5c', '#b9bec7', '#d4d7dc', '#c4b5fd', '#8b929d'];
const counts = [92, 54, 42, 32, 12, 8, 8];
const first = ['Emma','Jonas','Sofia','Liam','Lena','Noah','Clara','Felix','Anna','Lucas','Nina','David','Priya','Omar','Yuki','Freya','Max','Mila','Chen','Laura','Erik','Zara','Paul','Aylin','Hugo','Marie','Finn','Hannah','Tom','Ida'];
const last = ['Weber','Schmidt','Fischer','Müller','Wagner','Becker','Hoffmann','Koch','Bauer','Richter','Lindqvist','Novak','Silva','Khan','Nielsen','Klein','Braun','Moreau','Wolf','Meyer'];
const titles: Record<string,string[]> = { Engineering:['Software Engineer','Frontend Engineer','Engineering Manager'], Product:['Product Designer','Product Manager','UX Researcher'], Sales:['Account Executive','Sales Manager'], Marketing:['Growth Marketer','Content Strategist'], Operations:['Operations Manager','Office Manager'], 'Human Resources':['People Partner','Talent Specialist'], Finance:['Financial Analyst','Accountant'] };
export const seedEmployees: Employee[] = departments.flatMap((department,d) => Array.from({ length: counts[d] },(_,j) => {
 const i = counts.slice(0,d).reduce((a,b)=>a+b,0)+j;
 const name = `${first[i % first.length]} ${last[(Math.floor(i / first.length) * 3 + i) % last.length]}`;
 const isNew = (i*37)%248 < 38;
 return { id:`EMP-${1001+i}`, name, email:`${name.toLowerCase().replaceAll(' ','.')}@arcada.example`, department, title:titles[department][j%titles[department].length], location:['Riyadh','Jeddah','Dammam','Remote'][i%4], status:i%21===0?'On leave':'Active', startDate:isNew?`2026-${String((i%10)+1).padStart(2,'0')}-${String((i%15)+1).padStart(2,'0')}`:`202${2+i%4}-03-15`, engagement: 7 + (i%23)/10, performance: 65+i%34, leaveBalance: 8+i%19, nationality:(i*7)%10<6?'Saudi':'Expat', salary:8000+(i*137)%14000, allowances:0 };
}));
const seedEmployeeById = new Map<string, Employee>();

/**
 * Upgrade employee rows saved before nationality and salary existed. Rows that match a seed
 * record take the seed values for missing fields. Other rows get conservative defaults
 * (Expat, 0 riyals), so they are never counted as Saudi and no salary is invented. Returns
 * undefined when nothing usable is stored, so the caller falls back to the seed data.
 */
export function migrateEmployees(raw: unknown): Employee[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const rows = raw.filter((r): r is Record<string, unknown> =>
    typeof r === 'object' && r !== null && typeof (r as Record<string, unknown>).id === 'string'
    && typeof (r as Record<string, unknown>).name === 'string' && typeof (r as Record<string, unknown>).department === 'string');
  if (rows.length === 0) return undefined;
  if (seedEmployeeById.size === 0) seedEmployees.forEach(e => seedEmployeeById.set(e.id, e));
  return rows.map(r => {
    const seed = seedEmployeeById.get(String(r.id));
    const nationality = r.nationality === 'Saudi' || r.nationality === 'Expat' ? r.nationality : (seed?.nationality ?? 'Expat');
    const salary = typeof r.salary === 'number' && Number.isFinite(r.salary) ? r.salary : (seed?.salary ?? 0);
    const allowances = typeof r.allowances === 'number' && Number.isFinite(r.allowances) && r.allowances >= 0 ? r.allowances : 0;
    return { ...(seed ?? {}), ...r, nationality, salary, allowances } as Employee;
  });
}
export const exitReasons = ['Career growth','Work–life balance','Relocation','Role alignment','Other'];
for(let i=0;i<13;i++) seedEmployees.push({ id:`EMP-${1300+i}`, name:`${first[(i+9)%30]} ${last[(i+4)%20]}`, email:`alumni${i}@arcada.example`, department:departments[i%7], title:'Team member', location:['Riyadh','Jeddah','Dammam','Remote'][i%4], status:'Exited', startDate:'2023-04-01', engagement:6.5, performance:75, leaveBalance:0, nationality:(i*5)%10<6?'Saudi':'Expat', salary:8000+(i*211)%12000, allowances:0, exitDate:`2026-${String(i%9+1).padStart(2,'0')}-12`, exitReason:exitReasons[i<5?0:i<8?1:i<10?2:i<12?3:4] });
/** Sample Iqama-style IDs for the seed records only; real IDs are entered by the employer. */
for (const e of seedEmployees) if (!e.personalId) e.personalId = '2' + e.id.replace(/\D/g, '').padStart(9, '0');
export const seedLeave: LeaveRequest[] = Array.from({length:9},(_,i)=>{
 const start=`2026-10-${19+i}`,end=`2026-10-${21+i}`;
 return {id:`LV-${201+i}`,employeeId:seedEmployees[[4,12,8,18,23,30,41,67,95][i]].id,type:i===2?'Personal leave':'Annual leave',start,end,days:workingDaysBetween(start,end),status:i<5?'Pending':'Approved'};
});
export const seedCandidates: Candidate[] = ['Aisha Bello','Marco Rossi','Sam Carter','Elena Petrova','Julia Kim','Omar Haddad','Nora Ali','Tom Becker','Ivy Chen','Sara Novak','Ben Koch','Ana Ruiz'].map((name,i)=>({id:`CAND-${200+i}`,name,title:['Frontend Engineer','Product Designer','Account Executive','People Partner'][i%4],stage:(['Applied','Screening','Interview','Offer'] as const)[Math.floor(i/3)],source:['Referral','LinkedIn','Careers page'][i%3]}));
export const seedDocuments: EmployeeDocument[] = seedEmployees.filter(e=>!CLOSED_STATUSES.includes(e.status)).flatMap((e,i)=>[
 {id:`DOC-${300+i*2}`,employeeId:e.id,type:e.nationality==='Saudi'?'National ID (Huwalla)':'Iqama / residency',number:`${e.nationality==='Saudi'?'1':'2'}${String(100000000+i)}`,issueDate:'2024-05-01',expiryDate:`2026-${String((i%12)+1).padStart(2,'0')}-${String((i%27)+1).padStart(2,'0')}`,qiwaAuthenticated:i%5!==0},
 {id:`DOC-${301+i*2}`,employeeId:e.id,type:'Work permit / GOSI certificate',number:`WP-${4000+i}`,issueDate:'2025-01-10',expiryDate:`2027-${String((i%12)+1).padStart(2,'0')}-${String((i%27)+1).padStart(2,'0')}`,qiwaAuthenticated:i%4!==0},
]);
export const seedTransfers: TransferRequest[] = [
 {id:'TR-501',employeeId:seedEmployees[6].id,fromDepartment:seedEmployees[6].department,toDepartment:'Product',fromTitle:seedEmployees[6].title,toTitle:'Product Manager',effectiveDate:'2026-11-01',reason:'Succession plan and broader product ownership',status:'Pending'},
 {id:'TR-502',employeeId:seedEmployees[21].id,fromDepartment:seedEmployees[21].department,toDepartment:'Sales',fromTitle:seedEmployees[21].title,toTitle:'Account Executive',effectiveDate:'2026-11-01',reason:'Regional coverage rebalance',status:'Pending'},
 {id:'TR-503',employeeId:seedEmployees[44].id,fromDepartment:seedEmployees[44].department,toDepartment:'Operations',fromTitle:seedEmployees[44].title,toTitle:'Operations Manager',effectiveDate:'2026-12-01',reason:'Cross-functional exposure before promotion',status:'Approved'},
];
export const onboardingTasks = ['Employment contract documented on Qiwa','GOSI registration completed','Muqeem / Iqama issuance','Payroll and bank account setup','IT account, device and access','HR induction and policy acknowledgement','Buddy / mentor assigned','Probation review scheduled'];
export const pageLabels: Record<Page,string> = {dashboard:'Dashboard',employees:'Employees',leave:'Leave & attendance',attendance:'Check in / Check out',recruitment:'Recruitment',analytics:'Analytics',performance:'Performance',compliance:'Compliance',lifecycle:'Lifecycle',reports:'Reports & insights',templates:'Document templates',ai:'AI connections',payroll:'Payroll',expenses:'Expenses',invoicing:'Invoicing',settings:'Settings',help:'Help & resources'};
export const permissions: Record<Role,Page[]> = { Employee:[], Admin:['dashboard','employees','leave','attendance','recruitment','analytics','performance','compliance','lifecycle','reports','templates','ai','payroll','expenses','invoicing','settings','help'], Manager:['dashboard','employees','leave','attendance','recruitment','analytics','performance','compliance','lifecycle','reports','templates','invoicing','help'], Viewer:['dashboard','employees','leave','analytics','help'], Finance:['payroll','expenses','invoicing','help'], Vendor:[] };
export const canAccess = (role:Role,page:Page) => permissions[role].includes(page);
export const canEditPeople = (role:Role) => role==='Admin'||role==='Manager';
export const initialAudit:AuditEvent[] = [{id:'initial',action:'Sample workspace initialized',date:'2026-10-17T09:00:00Z',user:'System'}];
export const initials = (name:string) => name.split(' ').map(n=>n[0]).slice(0,2).join('');
export const shortDate = (value:string) => new Date(`${value.slice(0,10)}T12:00:00`).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
export function exportCsv(filename:string, rows:(string|number)[][]) { const safe = rows.map(row=>row.map(cell=>`"${String(cell).replace(/^[=+@-]/,"'").replaceAll('"','""')}"`).join(',')).join('\r\n'); const url=URL.createObjectURL(new Blob(['\uFEFF'+safe],{type:'text/csv;charset=utf-8;'})); const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }

/** Collision-resistant record ID: a prefix plus 8 random hex characters (D-03). */
/** Monthly wage for statutory calculations: basic salary plus wage-forming allowances. */
export function totalWage(e: { salary?: number; allowances?: number }): number {
  return (Number(e.salary) || 0) + (Number(e.allowances) || 0);
}

export function newId(prefix: string): string {
  const hex = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 8)
    : Math.floor(Math.random() * 0x100000000).toString(16).padStart(8, '0');
  return `${prefix}-${hex.toUpperCase()}`;
}
