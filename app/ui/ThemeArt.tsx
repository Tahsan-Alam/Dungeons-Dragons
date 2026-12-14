import type {WorldTheme} from '../../game/world-theme';

// Local paintings for the two board views. Ground is tile-local. Each prop
// stands at (0,0), so it can share a depth anchor with its painted equivalent.
type PropKind='tree'|'wall'|'rock'|'chest'|'flower'|'gateway';
type GroundKind='ground'|'path'|'water';
type Swatch={theme:WorldTheme;variant:number};
const ink='#211c30',cream='#fff5e2',mint='#6fdbbc',berry='#df3d66';
const outline={stroke:ink,strokeWidth:1.6,strokeLinejoin:'round' as const};
const shadow=(rx:number,ry=5)=><ellipse cx="2" cy="3" rx={rx} ry={ry} fill={ink} opacity=".34"/>;
const star='M0-8 2-3 8-2 4 2 5 8 0 5-5 8-4 2-8-2-2-3Z';

/** A pulled-sugar spiral, also used as a smaller medallion on the exit. */
function Lollipop({color}:{color:string}){
 return <>
  <circle r="21" fill={color} {...outline}/>
  <path d="M0 0c-2 1-4-3-1-5 6-4 12 4 8 10-5 9-20 5-20-6 0-14 20-20 28-6 6 10 0 24-13 25" fill="none" stroke={cream} strokeWidth="4.3" strokeLinecap="round"/>
  <path d="M-17 10A20 20 0 0 0 16-12Q20 3 9 11T-17 10" fill={ink} opacity=".22"/>
  <path d="M-15-7Q-12-14-5-16" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" opacity=".76"/>
 </>;
}

function SweetTree({theme,variant}:Swatch){
 if(variant%4===3){
  const crook='M-10 0V-52A13 13 0 0 1 16-52V-47';
  return <g transform="rotate(1)" fill="none">
   <path d={crook} stroke={ink} strokeWidth="15" strokeLinecap="round"/>
   <path d={crook} stroke={cream} strokeWidth="12" strokeLinecap="round"/>
   <path d={crook} stroke={berry} strokeWidth="12" strokeDasharray="6 6"/>
   <path d="M-13-4V-52Q-13-61-6-65" stroke={cream} opacity=".5" strokeWidth="2.6" strokeLinecap="round"/>
   <path d="M-10-28Q3-45 8-37Q13-29-10-28Q-24-40-23-33Q-23-24-10-28L-2-11 1-16 7-17Z" fill={mint} {...outline}/>
   <circle cx="-10" cy="-28" r="4.5" fill={theme.accent} {...outline}/>
  </g>;
 }
 const cloud=variant%3===1,color=variant%3===2?mint:variant%2?theme.accent:berry;
 return <g transform={`rotate(${[4,-5,-3,5][variant%4]})`}>
  <rect x="-4" y="-45" width="8" height="47" rx="2" fill={cream} {...outline}/>
  <path d="M-3-30l6-4m-6 13 6-4m-6 13 6-4M-3-3l6-4" stroke={color} strokeWidth="4"/>
  <path d="M1-37H3V1H1Z" fill={ink} opacity=".2"/>
  {cloud?<g transform="translate(0 -47)">
   <path d="M-14 13Q-27 9-19-4Q-21-14-11-17C-9-29 10-29 12-17Q23-13 18-3Q26 9 14 14Q10 22 0 19Q-11 23-14 13" fill={color} {...outline}/>
   <path d="M-15 10Q-10 14-4 9Q7 15 10 4Q19 2 17-6Q16-1 20 1Q23 10 13 13Q9 21 0 18Q-10 22-15 10" fill={ink} opacity=".2"/>
   <path d="M-14-5Q-17-12-7-13Q-6-22 2-21M-8 4q2-5 7-3" fill="none" stroke={cream} strokeWidth="3" opacity=".75" strokeLinecap="round"/>
  </g>:<g transform={`translate(0 ${variant%2?-47:-54}) rotate(${variant*45})`}><Lollipop color={color}/></g>}
 </g>;
}

function Crystals({theme}:{theme:WorldTheme}){
 return <g transform="scale(.76 1)">
  {[[-9,.64,-19],[0,1,4],[9,.52,24]].map(([x,scale,angle])=><g key={x} transform={`translate(${x} 1) rotate(${angle}) scale(${scale})`}>
   <path d="M-8 0-12-48 0-67 12-48 8 0Z" fill={theme.accent} {...outline}/>
   <path d="M-11-48 0-65 11-48 1-42Z" fill={theme.highlight}/>
   <path d="M1-42 11-48 7 0 0 0Z" fill={ink} opacity=".34"/>
   <path d="M-10-46-6-44-3-4-7-9Z" fill={cream} opacity=".6"/>
  </g>)}
 </g>;
}

function Block({side,face}:{side:string;face:string}){
 return <>
  <path d="M-14-18-8-24H14V-5L8 1H-14Z" fill={side} {...outline}/>
  <path d="M-14-18-8-24H14L8-18Z" fill={cream} opacity=".45"/>
  <rect x="-14" y="-18" width="22" height="19" rx="2" fill={face} {...outline}/>
  <path d="M-11-14H5V-2H-11Z" fill="none" stroke={ink} opacity=".25"/>
 </>;
}

function Tree({theme,variant}:Swatch){
 const {motif,ground,accent,highlight,water}=theme;
 switch(motif){
  case 'candy':return <SweetTree theme={theme} variant={variant}/>;
  case 'crystal':return <Crystals theme={theme}/>;
  case 'reef':{
   const branch='M-1 0Q2-21-3-36T1-62M-3-34Q-19-36-18-49M-1-19Q18-22 16-39M15-29Q7-34 9-44M-1-11Q-16-12-16-24M-2-49Q12-51 14-60';
   return <g fill="none" strokeLinecap="round" transform={variant%2?'scale(-1 .88)':undefined}>
    <path d={branch} stroke={ink} strokeWidth="10"/>
    <path d={branch} stroke={accent} strokeWidth="7"/>
    <path d={branch} transform="translate(-1.5 -1)" stroke={cream} opacity=".47" strokeWidth="2"/>
    <g stroke={highlight}><circle cx="-12" cy="-58" r="3"/><circle cx="-17" cy="-68" r="1.6"/><circle cx="17" cy="-13" r="2"/></g>
   </g>;
  }
  case 'tech':return <g transform={variant%2?'scale(-1 .86)':undefined}>
   <path d="M-18 1V-27L-12-33V-58L-6-64H8L14-58V-27L19-22V1Z" fill={water} {...outline}/>
   <path d="M5 0V-62L13-57V-25L18-21V0Z" fill={ink} opacity=".55"/>
   <path d="M-8-64V-74M11-42H19V-57M-17-6H-8V-24L-3-29V-44" fill="none" stroke={accent} strokeWidth="2"/>
   <circle cx="-8" cy="-74" r="2.5" fill={highlight}/>
   <path d="M-10-56H5V-46H-10ZM7-22H16V-3H7Z" fill={ink}/>
   <path d="M-8-53H2M-8-49H-2M11-19V-6" stroke={variant%2?highlight:accent} strokeWidth="2"/>
   <path d="M0-20H5M0-15H5M0-10H5" stroke={highlight} strokeWidth="2"/>
  </g>;
  case 'haunted':return <g transform={variant%2?'scale(-1 .88)':undefined}>
   <path d="M-15 2-7-9-5-32-19-43-22-57-14-46-7-44-10-60-2-73-5-58 1-49 12-60 20-61 12-55 4-42 6-32 18-42 21-52 22-38 9-23 8-10 17 2 3-2-3 3Z" fill={ground} {...outline}/>
   <path d="M-14 1-6-8-4-32-17-43M-6-46-9-59-3-70" fill="none" stroke={highlight} strokeWidth="2" opacity=".5"/>
   <path d="M-3-25 1-22Q-3-18-3-25M7-25 3-22Q7-18 7-25" fill={accent}/>
   <path d="M13-59V-51" stroke={ink} strokeWidth="1.5"/>
   <path d="M10-50Q14-55 17-50L18-42Q13-39 9-42Z" fill={accent} {...outline}/>
   <path d="M13-49V-44" stroke={cream} strokeWidth="2"/>
  </g>;
  case 'toys':return variant%2?<g>
   <path d="M-3 2V-49H3V2Z" fill={highlight} {...outline}/>
   <g transform="translate(0 -48) rotate(18) scale(.92)">
    {[0,90,180,270].map(angle=><g key={angle} transform={`rotate(${angle})`}>
     <path d="M0 0Q-23-8-15-18L4-17Z" fill={angle%180?highlight:accent} {...outline}/>
     <path d="M0 0-15-18 4-17Z" fill={ink} opacity=".2"/>
    </g>)}
    <circle r="5" fill={cream} {...outline}/>
   </g>
   <path d="M-9-6H9V2H-9Z" fill={accent} {...outline}/>
  </g>:<>
   <Block side={water} face={accent}/>
   <circle cx="-3" cy="-8" r="4" fill={highlight}/>
   <g transform="translate(4 -22) rotate(6)"><Block side={ground} face={highlight}/><path d="M-8-4-3-13 2-4Z" fill={accent}/></g>
   <g transform="translate(-2 -43) rotate(-6)"><Block side={accent} face={water}/><path d={star} fill={highlight} transform="translate(-3 -8) scale(.65)"/></g>
  </>;
  case 'wild':return variant%2?<g>
   <path d="M-3 0Q11-27-7-51C-20-71 11-78 11-59Q10-51 1-55" stroke={ink} strokeWidth="10" fill="none"/>
   <path d="M-3 0Q11-27-7-51C-20-71 11-78 11-59Q10-51 1-55" stroke={accent} strokeWidth="6" fill="none"/>
   <path d="M2-16Q-19-12-22-35Q-6-34 2-16Q4-37 22-43Q23-22 2-16M-1-40Q-25-40-21-58Q-8-57-1-40" fill={highlight} {...outline}/>
   <path d="M-1-18-17-30M4-18 17-35M-4-42-17-53" stroke={accent} strokeWidth="2"/>
  </g>:<>
   <path d="M-11 2Q5-10-6-45H5Q13-16 3-2Z" fill={highlight} {...outline}/>
   <path d="M1-41Q10-25 1-4H-3Q4-20-5-43" fill={ink} opacity=".28"/>
   <path d="M-23-42Q-8-82 13-60Q24-46 21-40Q0-32-23-42" fill={accent} {...outline}/>
   <path d="M-21-43Q-5-50 20-41Q0-33-21-43" fill={highlight}/>
   <ellipse cx="-6" cy="-55" rx="5" ry="3" fill={cream} transform="rotate(-28 -6 -55)"/>
   <circle cx="8" cy="-51" r="3" fill={cream}/>
   <path d="M1-7Q8-27 20-22Q17-9 1-7" fill={water} {...outline}/>
  </>;
 }
}

function Wall({theme,variant}:Swatch){
 const {motif,accent,highlight,ground,water}=theme;
 const candy=motif==='candy';
 if(motif==='haunted')return <>
  <rect x="-25" y="-2" width="50" height="7" fill={ink}/>
  <path d="M-25-18H25M-25-8H25" stroke={water} strokeWidth="6"/>
  {[-18,-6,6,18].map(x=><g key={x} transform={`translate(${x} 0)`}>
   <path d="M-2 0V-23L-5-26 0-35 5-26 2-23V0Z" fill={ink}/>
   <path d="M-3-26 0-31 2-26Z" fill={highlight}/>
   <path d="M-1-21V-3" stroke={highlight} opacity=".5"/>
  </g>)}
 </>;
 return <>
  <rect x="-25" y="-28" width="50" height="33" fill={candy?'#713b35':ground} {...outline}/>
  <path d="M-25-28-20-35H20L25-28Z" fill={candy?'#b77550':accent} {...outline}/>
  {candy?<g>
   <path d="M-24-12H24M0-27V-12M-13-12V4M13-12V4" stroke="#482533" strokeWidth="3"/>
   <path d="M-22-14V-24H-4M3-15V-24H21M-10 2V-9H10M16 2V-9H24M-24-9H-17" stroke="#bb7451" strokeWidth="2.2" fill="none"/>
   <path d="M-25-28-20-35H20L25-28V-24Q20-27 18-21Q15-15 12-21Q9-27 5-24Q1-21-3-24Q-8-28-10-20V-16Q-14-11-16-18V-21Q-16-27-25-24Z" fill={[cream,'#f4aec4',cream,'#9ee5cb'][variant%4]} {...outline} transform={variant%2?'scale(-1 1)':undefined}/>
   <path d="M-17-30l4-2M2-32l4 2M15-30l3-2" stroke={berry} strokeWidth="2.3" strokeLinecap="round"/>
  </g>:<>
   <path d="M-24-25H24V-14H-24ZM-24-12H24V1H-24Z" fill={water}/>
   <path d="M-25-27H25M-25 3H25" stroke={accent} strokeWidth="3"/>
   {motif==='tech'?<path d="M-25-19H-6L0-8H12M4-19H25M-25-5H-15" fill="none" stroke={highlight} strokeWidth="2"/>
    :motif==='crystal'?<path d="M-22-13-10-26 1-13-10 1ZM3-13 14-26 24-13 14 1Z" fill={accent} stroke={highlight}/>
    :motif==='toys'?<>{[-15,0,15].map(x=><ellipse key={x} cx={x} cy="-32" rx="5" ry="3" fill={highlight} {...outline}/>)}<path d="M-24-24H24V-14H-24Z" fill={accent}/></>
    :motif==='reef'?<>{[-12,12].map(x=><g key={x} transform={`translate(${x} -4) scale(.75)`}><Shell theme={theme}/></g>)}</>
    :<><path d="M-24-20Q-15-27 0-14T24-8M-24-8Q-15-2 0-14T24-20" fill="none" stroke={accent} strokeWidth="5"/><path d="M-4-11Q-11-23 1-22Q3-16-4-11" fill={highlight} {...outline}/></>}
  </>}
 </>;
}

function Gumdrop({color}:{color:string}){
 return <>
  <path d="M-11 0-8-12C-6-22 7-22 9-12L12 0Q0 6-11 0" fill={color} {...outline}/>
  <path d="M4-17Q13 0-9-1Q-3 4 11 0L8-12Z" fill={ink} opacity=".22"/>
  <path d="M-6-9Q-5-15-1-15" stroke={cream} strokeWidth="2.4" strokeLinecap="round" fill="none"/>
  <path d="M-6-4h2M1-10h2M5-6h2" stroke={cream} strokeWidth="1.6"/>
 </>;
}

function Shell({theme:{accent,highlight}}:{theme:WorldTheme}){
 return <>
   <path d="M-6 2Q-22-10-13-14Q-12-20-6-18Q0-24 6-18Q12-20 13-14Q22-10 6 2Z" fill={accent} {...outline}/>
   <path d="M0 1-12-13M0 1-5-17M0 1 5-17M0 1 12-13" stroke={highlight} strokeWidth="2"/>
 </>;
}

function Stone({theme,variant}:Swatch){
 const {motif,accent,highlight,water}=theme;
 switch(motif){
  case 'candy':return <>
   <g transform="translate(7 -2)"><Gumdrop color={variant%2?mint:accent}/></g>
   <g transform="translate(-8 2) scale(.8)"><Gumdrop color={variant%2?berry:highlight}/></g>
  </>;
  case 'reef':return <Shell theme={theme}/>;
  case 'toys':return <g transform="scale(.9)"><Block side={accent} face={highlight}/><path d={star} fill={water} transform="translate(-3 -8) scale(.65)"/></g>;
  case 'tech':return <>
   <path d="M-16 1V-12L-10-18H10L16-12V1Z" fill={water} {...outline}/>
   <path d="M-13-10H13M-13-5H13" stroke={accent} strokeWidth="2.5"/>
  </>;
  case 'haunted':return <g transform="rotate(-9)">
   <path d="M-13 2V-3H-9V-12A9 9 0 0 1 9-12V-3H13V2Z" fill={water} {...outline}/>
   <path d="M0-16V-6M-4-13H4" stroke={highlight} strokeWidth="2"/>
  </g>;
  case 'wild':return <>
   <path d="M0-21Q27-8 7 2H-7Q-27-8 0-21" fill={accent} {...outline}/>
   <path d="M0-18Q-12-11-5 1M1-18Q12-11 5 1M0-18V1" fill="none" stroke={highlight} strokeWidth="2"/>
  </>;
  case 'crystal':return <g transform="scale(.9 .32)"><Crystals theme={theme}/></g>;
 }
}

function Flower({theme,variant}:Swatch){
 const {motif,accent,highlight}=theme;
 if(motif==='candy')return <g transform={`translate(0 -8) rotate(${variant%2?-15:15})`}>
  <path d="M-6 0-15-6-14 0-15 6ZM6 0 15-6 14 0 15 6Z" fill={mint} {...outline}/>
  <rect x="-8" y="-5.5" width="16" height="11" rx="5" fill={accent} {...outline}/>
  <path d="M-4 4-1-4M1 4 4-4" stroke={cream} strokeWidth="2.5"/>
 </g>;
 if(motif==='tech'||motif==='toys')return <path d={star} fill={highlight} {...outline} transform="translate(0 -9)"/>;
 return <>
  <path d="M0 1Q-13-5-13-12Q-4-11 0-2Q3-12 12-12Q9-3 0 1" fill={accent} {...outline}/>
  <path d="M0-4Q-8-16 0-21Q8-16 0-4" fill={highlight} {...outline}/>
 </>;
}

function Chest({theme,opened}:{theme:WorldTheme;opened:boolean}){
 const {motif,accent,highlight,water}=theme;
 const gift=motif==='candy'||motif==='toys';
 return <>
  <g transform={opened?'translate(0 -10)':undefined}>
   {motif==='reef'?<g transform="translate(0 -10) scale(1.14 .78)"><Shell theme={theme}/></g>:<>
    <path d="M-19-10V-20Q-19-24-15-24H15Q19-24 19-20V-10Z" fill={accent} {...outline}/>
    <path d="M-17-18V-22H15" stroke={cream} fill="none" strokeWidth="2" opacity=".65"/>
   </>}
   {!opened&&gift?<path d="M0-23C-23-23-12-42 0-25C12-42 23-23 0-23V-15" fill={highlight} {...outline}/>:null}
  </g>
  <path d="M-18-13H18V4H-18Z" fill={gift?accent:water} {...outline}/>
  <path d="M-17 1H12V-11H17V3H-17Z" fill={ink} opacity=".22"/>
  {gift?<path d="M-12-10V4M12-10V4" stroke={highlight} strokeWidth="3"/>:null}
  {opened?<path d="M-18-13-15-21H15L18-13Z" fill={ink} stroke={highlight} strokeWidth="2"/>
   :<path d="M-19-12H19M0-24V4" stroke={highlight} strokeWidth="5"/>}
  {motif==='candy'?<g transform="translate(0 -9) scale(.29)"><circle r="23" fill={ink}/><Lollipop color={berry}/></g>
   :motif==='reef'?<circle cy="-10" r="5" fill={cream} {...outline}/>
   :<><rect x="-4" y="-13" width="8" height="9" rx="1.5" fill={highlight} {...outline}/>
    <path d="M0-10V-7" stroke={ink} strokeWidth="2.5" strokeLinecap="round"/></>}
 </>;
}

function Gateway({theme,opened}:{theme:WorldTheme;opened:boolean}){
 const {motif,accent,highlight,water}=theme,candy=motif==='candy';
 const arch='M-19 0V-30A19 19 0 0 1 19-30V0';
 return <>
  <path d={arch} stroke={ink} strokeWidth="12" fill={opened?highlight:ink} fillOpacity={opened?.26:.2}/>
  <path d={arch} stroke={candy?berry:accent} strokeWidth="9" fill="none"/>
  <path d={arch} stroke={candy?cream:highlight} strokeWidth="9" strokeDasharray={candy?'6 6':'2 14'} fill="none"/>
  {candy?<g transform="translate(0 -50) scale(.48)"><Lollipop color={accent}/></g>
   :<path d="M0-61 9-51 0-41-9-51Z" fill={opened?cream:highlight} {...outline}/>}
  <ellipse rx="22" ry="8" fill={opened?accent:water} {...outline}/>
  <path d="M-9 0H8L3-4M8 0 3 4" fill="none" stroke={cream} strokeWidth="2.5" strokeLinejoin="round"/>
  {opened?<path d="M0-37 5-28 0-19-5-28Z" fill={cream} stroke={ink} strokeWidth="1.2"/>:null}
 </>;
}

export function ThemeProp({theme,kind,variant,opened=false}:Swatch&{kind:PropKind;opened?:boolean}){
 const swatch={theme,variant};
 return <g pointerEvents="none">
  {shadow(kind==='flower'?10:kind==='tree'?14:kind==='wall'?23:19)}
  {kind==='tree'?<Tree {...swatch}/>:kind==='wall'?<Wall {...swatch}/>:kind==='rock'?<Stone {...swatch}/>
   :kind==='flower'?<Flower {...swatch}/>:kind==='gateway'?<Gateway theme={theme} opened={opened}/>:<Chest theme={theme} opened={opened}/>}
 </g>;
}

/** Keep the ground quieter than the figures, movement markers and lit props. */
export function ThemeGround({theme,variant,kind}:Swatch&{kind:GroundKind}){
 const {ground,water,accent,highlight,motif}=theme;
 if(kind==='water')return <>
  <rect width="50" height="50" fill={water}/>
  <path d="M0 17Q12 8 25 17T50 17V22Q38 31 25 22T0 22Z" fill={ink} opacity=".17"/>
  <path d={variant%2?'M2 12Q10 6 19 10M30 34Q37 40 45 35':'M4 31q7-6 16-2M28 13q6 5 12 4'} stroke={highlight} strokeWidth="2" fill="none" opacity=".6" strokeLinecap="round"/>
 </>;
 const path=kind==='path',detail=variant%4;
 return <>
  <rect width="50" height="50" fill={ground}/>
  {path?<><rect width="50" height="50" fill={accent} opacity=".095"/><rect x="1" y="1" width="48" height="48" rx={motif==='tech'?2:8} fill={highlight} opacity=".054"/></>:null}
  {motif==='candy'?<g transform={`rotate(${detail*90} 25 25)`} strokeWidth="2.3" strokeLinecap="round" opacity={path?.58:.46}>
   {path&&detail===3?<path d="M6 15Q5 6 15 6H20" stroke={highlight} fill="none" opacity=".38"/>:null}
   {detail===1||detail===2?<><path d="M12 31l3 4" stroke={accent}/><path d="M18 28l4-1" stroke={mint}/><path d="M32 11l-1 4" stroke={highlight}/></>:null}
  </g>:detail?<g transform={`rotate(${detail*90} 25 25)`} stroke={highlight} opacity=".25" strokeWidth="1.5" fill="none" strokeLinecap="round">
   {motif==='reef'?<><circle cx="12" cy="18" r="4"/><circle cx="17" cy="10" r="2"/></>
    :motif==='tech'?<path d="M3 26V12L12 3H32M8 22V15L15 8H21"/>
    :motif==='toys'?<path d="M5 26V5H26" strokeDasharray="3 5"/>
    :motif==='crystal'?<path d="M10 20l6-9 5 9-6 7ZM24 10l3-4 2 4-3 4Z"/>
    :motif==='haunted'?<path d="M10 4 18 11 15 20 21 26M16 17 25 14"/>
    :<path d="M10 19l-4-6M13 18l3-9M16 20l4-4"/>}
  </g>:null}
 </>;
}
