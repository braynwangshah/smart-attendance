export function haversineMeters(lat1:number,lon1:number,lat2:number,lon2:number):number {
  const toRad=(n:number)=>n*Math.PI/180;
  const dLat=toRad(lat2-lat1),dLon=toRad(lon2-lon1);
  const a=Math.sin(dLat/2)**2+Math.cos(toRad(lat1))*Math.cos(toRad(lat2))*Math.sin(dLon/2)**2;
  return 6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
}
export function attendanceStatus(actualTime:string,shiftTime:string,toleranceMinutes:number):"on_time"|"late" {
  const parse=(s:string)=>{const [h,m]=s.split(":").map(Number);return h*60+m;};
  return parse(actualTime)>parse(shiftTime)+toleranceMinutes?"late":"on_time";
}
export function isValidCoordinates(latitude:number,longitude:number){return Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180;}
