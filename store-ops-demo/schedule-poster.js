"use strict";
// The exported PNG and on-screen poster are drawn from the same confirmed roster.
function drawShiftPoster(canvas, year, month, days, offset, namesForDay) {
  const ctx=canvas.getContext("2d");
  const navy="#202d49", cream="#fff9ed", gold="#dfb37e", red="#a94a4e";
  const sans='"Yu Gothic UI",Meiryo,sans-serif', serif='Georgia,"Yu Mincho",serif';
  function text(value,x,y,size,color,weight="500",font=sans,align="left") {
    ctx.fillStyle=color;
    ctx.font=weight+" "+size+"px "+font;
    ctx.textAlign=align;
    ctx.fillText(value,x,y);
  }
  function box(x,y,w,h,color) { ctx.fillStyle=color;ctx.fillRect(x,y,w,h); }
  function line(x,y,x2,y2,color,width=1) {
    ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;
    ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke();
  }
  function star(x,y,r) {
    ctx.fillStyle=gold;ctx.beginPath();ctx.moveTo(x,y-r);
    for(let i=1;i<8;i++){
      const a=i*Math.PI/4-Math.PI/2, radius=i%2?r/4:r;
      ctx.lineTo(x+Math.cos(a)*radius,y+Math.sin(a)*radius);
    }
    ctx.closePath();ctx.fill();
  }
  box(0,0,1080,1350,cream);
  box(0,0,1080,308,navy);
  text("CAFÉ  LUNE",46,55,28,gold,"600",serif);
  text("AKIHABARA",1030,55,18,"#ded3bd","600",sans,"right");
  line(46,77,1034,77,"#8e815f");
  const english=["January","February","March","April","May","June","July","August","September","October","November","December"];
  text(english[month-1],44,175,86,cream,"italic",serif);
  text(year+"年 "+month+"月　お給仕カレンダー",50,247,39,cream,"700");
  ctx.save();ctx.beginPath();ctx.rect(691,82,389,226);ctx.clip();
  ctx.strokeStyle="#65718b";ctx.lineWidth=1.6;ctx.beginPath();
  ctx.ellipse(932,195,200,59,-.32,0,2*Math.PI);ctx.stroke();
  ctx.fillStyle=gold;ctx.beginPath();ctx.arc(917,175,65,0,2*Math.PI);ctx.fill();
  ctx.fillStyle=navy;ctx.beginPath();ctx.arc(937,151,61,0,2*Math.PI);ctx.fill();
  star(799,150,18);star(991,216,13);star(864,263,9);star(1012,111,7);ctx.restore();
  const x0=36,width=1008,col=width/7,top=399,bottom=1166;
  const rows=Math.ceil((offset+days)/7), row=(bottom-top)/rows;
  ["日","月","火","水","木","金","土"].forEach((v,i)=>text(v,x0+col*(i+.5),369,26,i===0?red:navy,"700",sans,"center"));
  for(let n=0;n<rows*7;n++){
    const day=n-offset+1, column=n%7, x=x0+column*col,y=top+Math.floor(n/7)*row;
    const valid=day>0&&day<=days;
    if(!valid || column===0) box(x,y,col,row,valid?"#f9ede1":"#f2eee4");
    line(x,y,x+col,y,"#c9c2b4");line(x,y,x,y+row,"#d9d3c6");
    if(!valid) continue;
    text(day,x+9,y+32,31,column===0?red:navy,"600",serif);
    const entries=namesForDay(day);
    const step=Math.min(29,(row-40)/Math.max(1,entries.length));
    const font=Math.min(24,Math.floor(step*.94));
    for(let i=0;i<entries.length;i++){
      const label=entries[i], baseline=y+38+step*(i+.83);
      text(label.name,x+8,baseline,font,navy,"700");
      text(label.slot==="early"?"早":"遅",x+col-11,baseline,font-1,label.slot==="early"?"#98502a":"#635583","600",sans,"right");
    }
  }
  line(x0,top,x0+width,top,navy,2);
  line(x0,bottom,x0+width,bottom,navy,2);
  line(x0+width,top,x0+width,bottom,"#c9c2b4");
  text("早　18:00–22:00",46,1223,27,"#98502a","700");
  text("遅　22:00–翌02:00",376,1223,27,"#635583","700");
  text("空欄は未掲載",1031,1223,21,navy,"500",sans,"right");
  box(0,1266,1080,84,navy);
  text("喫茶リュヌ　秋葉原店",45,1318,31,cream,"600",serif);
  text("CAST SCHEDULE   /   "+String(month).padStart(2,"0"),1034,1315,20,gold,"600",serif,"right");
}
