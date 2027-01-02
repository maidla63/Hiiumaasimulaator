// Repeatable local fares with real road distances and the existing taxi economy.
const realTaxiStart={name:"Kärdla taksopeatus",point:[-29.58,-6.34]};
const realTaxiStops=[
  {name:"Kärdla Põhikool · parkla",point:[264,-90]},
  {name:"Kärdla sadama kai",point:[267,-1385]},
  {name:"Selver · parkla",point:[945.43,931.28]},
];

function savedRealTaxi(data){
  if(!data||![0,1,2].includes(data.destination)||!Number.isFinite(data.metres)||
    data.metres<=0||data.metres>6000||!Number.isFinite(data.limit)||data.limit<=0||data.limit>900||
    !Number.isFinite(data.left)||data.left<=0||data.left>data.limit)return null;
  const care=Number.isFinite(data.care)?Math.min(100,Math.max(0,data.care)):100;
  return {destination:data.destination,metres:data.metres,limit:data.limit,left:data.left,care,driving:data.driving===true};
}

function realTaxiTip(fare,task){
  return Math.round(fare*.5*Math.min(1,2*task.left/task.limit)*task.care/100);
}
