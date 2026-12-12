'use strict';
function projectLink(calibration,profile,values) {
  const {groupA,groupB,perA,perB,window:seconds,uplink,usedTx,usedRx}=values;
  const source=calibration.find(row=>row.id===(profile&4)),target=calibration.find(row=>row.id===profile);
  const sessions=groupA*perA+groupB*perB;
  const side=(key,used)=>{
    const bytes=target[key]-source[key];
    const mbps=bytes*sessions*8/seconds/1e6;
    const points=100*mbps/uplink;
    return {bytes,mbps,points,used,total:points+used};
  };
  return {sessions,tx:side('tx',usedTx),rx:side('rx',usedRx)};
}
if(typeof module!=='undefined') module.exports={projectLink};
