export function formatLocalAttendanceDate(workDate:string,timeZone:string){
  const date=new Date(workDate+"T12:00:00.000Z");
  return new Intl.DateTimeFormat("id-ID",{timeZone,weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(date);
}

export function formatLocalClock(value:string|null|undefined,timeZone:string){
  if(!value)return "—";
  return new Intl.DateTimeFormat("id-ID",{timeZone,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",timeZoneName:"short"}).format(new Date(value));
}

export function formatLocalAttendanceTime(value:string|null|undefined,timeZone:string){
  if(!value)return "—";
  const date=new Date(value);
  const dayDate=new Intl.DateTimeFormat("id-ID",{timeZone,weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(date);
  return dayDate+" · "+formatLocalClock(value,timeZone);
}
