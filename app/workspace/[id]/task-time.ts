export function localMinute(date:Date):string {
  const two=(n:number)=>String(n).padStart(2,"0");
  return `${date.getFullYear()}-${two(date.getMonth()+1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
}
export function dueTimeFromLocal(local:string):{valid:boolean;utc:string} {
  if (!local) return {valid:true,utc:""};
  const date=new Date(local);
  if (Number.isNaN(date.getTime()) || localMinute(date)!==local) return {valid:false,utc:""};
  return {valid:true,utc:date.toISOString()};
}
