const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, {recursive:true});
const DB_FILE = path.join(DATA_DIR, 'data.json');
const SESSION_TTL = 1000 * 60 * 60 * 12; // 12h — page refresh keeps session, browser close loses it

// ── Password helpers ──
function hashPw(pw,salt){return crypto.scryptSync(pw,salt,64).toString('hex');}
function makePw(pw){const salt=crypto.randomBytes(16).toString('hex');return{salt,hash:hashPw(pw,salt)};}
function verifyPw(pw,rec){try{return crypto.timingSafeEqual(Buffer.from(hashPw(pw,rec.salt),'hex'),Buffer.from(rec.hash,'hex'));}catch{return false;}}

// ── cardNumbers → cards migration helper ──
function migrateCards(cardNumbers){
  return (cardNumbers||[]).map(n=>({number:String(n),status:'available'}));
}

// ── Equipment migration: add missing fields without overwriting ──
function migrateEquipment(e){
  const base = {eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],usableQty:null,cards:[],...e};
  // usableQty defaults to qty if missing or 0
  // Only fill in usableQty when it's genuinely absent (null/undefined) — 0 is a valid, intentional value
  if(base.usableQty===null||base.usableQty===undefined) base.usableQty=base.qty;
  // cards: build from cardNumbers if cards array is empty/missing
  if((!base.cards||base.cards.length===0)&&base.cardNumbers&&base.cardNumbers.length>0){
    base.cards=migrateCards(base.cardNumbers);
  }
  if(!Array.isArray(base.cards)) base.cards=[];
  if(!Array.isArray(base.cardNumbers)) base.cardNumbers=[];
  return base;
}

const DEFAULT_EQ = [
  {id:'e001',name:'SONY A7C II',type:'相機',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e002',name:'SONY A7 III',type:'相機',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e003',name:'SONY A7S II',type:'相機',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e004',name:'SONY A7S II（第二台）',type:'相機',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e005',name:'SONY A6400',type:'相機',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e006',name:'CANON EOS R5 Mark II',type:'相機',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e007',name:'CANON EOS R6 Mark II',type:'相機',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e008',name:'CANON EOS 5D Mark III',type:'相機',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e009',name:'CANON 700D',type:'相機',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e010',name:'CANON 70D',type:'相機',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e011',name:'攝影機 SONY HDR-CX900',type:'攝影機',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e012',name:'攝影機 SONY FDR-AX700',type:'攝影機',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e013',name:'攝影機 SONY PXW-X70',type:'攝影機',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e014',name:'導播機',type:'攝影機',qty:1,usableQty:1,allow:['task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e015',name:'鏡頭 SONY FE 16-35mm F2.8 GM II',type:'鏡頭',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e016',name:'鏡頭 SONY FE 55mm F1.8 ZA',type:'鏡頭',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e017',name:'鏡頭 SONY FE 24-70mm F2.8 GM',type:'鏡頭',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e018',name:'鏡頭 SONY FE 24-70mm F4 ZA OSS',type:'鏡頭',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e019',name:'鏡頭 SONY E 18-105mm F4 G OSS',type:'鏡頭',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e020',name:'鏡頭 SONY FE 70-200mm F4 G OSS',type:'鏡頭',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e021',name:'鏡頭 SONY FE 85mm F1.8',type:'鏡頭',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e022',name:'電影鏡 SAMYANG VDSLR 24mm T1.5',type:'鏡頭',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e023',name:'電影鏡 SAMYANG VDSLR 85mm T1.5',type:'鏡頭',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e024',name:'鏡頭 CANON RF 24-105mm F4 L IS USM',type:'鏡頭',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e025',name:'鏡頭 CANON RF 70-200mm F4 L IS USM',type:'鏡頭',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e026',name:'鏡頭 CANON EF 24-105mm F4 L',type:'鏡頭',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e027',name:'鏡頭 CANON EF 70-200mm F4 L（或F2.8L）',type:'鏡頭',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e028',name:'鏡頭 SIGMA 18-250mm F3.5-6.3',type:'鏡頭',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e029',name:'可調式ND減光鏡 67mm',type:'濾鏡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e030',name:'ND減光鏡 82mm',type:'濾鏡',qty:2,usableQty:2,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e031',name:'ND減光鏡 77mm',type:'濾鏡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e032',name:'UV保護鏡 49mm',type:'濾鏡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e033',name:'UV保護鏡 67mm',type:'濾鏡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e034',name:'UV保護鏡 72mm',type:'濾鏡',qty:2,usableQty:2,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e035',name:'UV保護鏡 77mm',type:'濾鏡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e036',name:'方型濾鏡系統套組',type:'濾鏡',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e037',name:'轉接環 CANON EF-EOS R',type:'配件',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e038',name:'圖傳 HOLLYLAND Pyros H',type:'配件',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e039',name:'無線麥克風 SONY URX-P1',type:'麥克風',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e040',name:'無線麥克風 SONY URX-P2',type:'麥克風',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e041',name:'無線麥克風 SONY URX-P40',type:'麥克風',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e042',name:'指向 3.5mm MIC',type:'麥克風',qty:5,usableQty:5,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e043',name:'指向 XLR MIC',type:'麥克風',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e044',name:'指向 MIC',type:'麥克風',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e045',name:'手持 MIC',type:'麥克風',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e046',name:'一對二領夾MIC Hollyland',type:'麥克風',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e047',name:'監聽耳機',type:'麥克風',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e048',name:'聚光燈 YONGNUO YNLUX100 Pro',type:'燈光',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e049',name:'聚光燈 COB 150W LED',type:'燈光',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e050',name:'閃光燈 GODOX QT400',type:'燈光',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e051',name:'板燈',type:'燈光',qty:6,usableQty:6,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e052',name:'燈棒 GODOX LC500',type:'燈光',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e053',name:'布幕腳架延伸桿',type:'燈光',qty:8,usableQty:8,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e054',name:'布幕腳架支架',type:'燈光',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e055',name:'活動式綠幕',type:'燈光',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e056',name:'背景布（深藍、淺藍）',type:'燈光',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e057',name:'燈架 W-806B',type:'燈光',qty:4,usableQty:4,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e058',name:'燈架（3/8螺絲）',type:'燈光',qty:4,usableQty:4,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e059',name:'反折燈架（1/4螺絲）',type:'燈光',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e060',name:'三腳燈架 EI-717AT',type:'燈光',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e061',name:'燈塔雲台三角架',type:'燈光',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e062',name:'伸縮桿（3/8螺絲）',type:'燈光',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e063',name:'相機穩定器 DJI RS 4 Mini',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e064',name:'穩定器 DJI RSC 2',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e065',name:'三腳架 NEST NT-04',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e066',name:'三腳架 LIBEC TH-650DV',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e067',name:'三腳架 LIBEC TH-950',type:'腳架',qty:5,usableQty:5,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e068',name:'三腳架 WEIFENG WF-718',type:'腳架',qty:3,usableQty:3,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e069',name:'三腳架 LIBEC TH-X',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e070',name:'三腳架 WEIFENG EI-525MV',type:'腳架',qty:2,usableQty:2,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e071',name:'反折三腳架 MILIBOO',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e072',name:'輕便三腳架 QZSD Q620',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e073',name:'輕便小腳架 WEIFENG WT-3560',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e074',name:'輕便小腳架 MANFROTTO MKC3-P01',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e075',name:'小腳架 SLIK SH-705E',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e076',name:'小腳架 SONY BCT-R640',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e077',name:'小腳架 SONY',type:'腳架',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e078',name:'油壓三腳架 SACHTLER Ace',type:'腳架',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e079',name:'搖臂組',type:'腳架',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e080',name:'滑軌 lx650',type:'腳架',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e081',name:'記憶卡 256G 170MB/s',type:'記憶卡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:['#7'],cards:[{number:'#7',status:'available'}]},
  {id:'e082',name:'記憶卡 128G 200MB/s',type:'記憶卡',qty:7,usableQty:7,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:['#5','#6','#9','#10','#14','#18','#21'],cards:[{number:'#5',status:'available'},{number:'#6',status:'available'},{number:'#9',status:'available'},{number:'#10',status:'available'},{number:'#14',status:'available'},{number:'#18',status:'available'},{number:'#21',status:'available'}]},
  {id:'e083',name:'記憶卡 128G 170MB/s（讀取失敗）',type:'記憶卡',qty:2,usableQty:2,allow:['task'],eqStatus:'repairing',location:'',ownership:'',note:'#8,#12 讀取偶爾失敗',cardNumbers:['#8','#12'],cards:[{number:'#8',status:'repair'},{number:'#12',status:'repair'}]},
  {id:'e084',name:'記憶卡 128G 95MB/s',type:'記憶卡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:['#11'],cards:[{number:'#11',status:'available'}]},
  {id:'e085',name:'記憶卡 64G 200MB/s',type:'記憶卡',qty:5,usableQty:5,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:['#17','#20','#22','#23','#24'],cards:[{number:'#17',status:'available'},{number:'#20',status:'available'},{number:'#22',status:'available'},{number:'#23',status:'available'},{number:'#24',status:'available'}]},
  {id:'e086',name:'記憶卡 64G 170MB/s',type:'記憶卡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:['#4'],cards:[{number:'#4',status:'available'}]},
  {id:'e087',name:'記憶卡 64G 95MB/s',type:'記憶卡',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:['#1'],cards:[{number:'#1',status:'available'}]},
  {id:'e088',name:'相機包（大）',type:'配件',qty:3,usableQty:3,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e089',name:'相機包（中）',type:'配件',qty:6,usableQty:6,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e090',name:'相機包（小）',type:'配件',qty:5,usableQty:5,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e091',name:'動力線',type:'配件',qty:5,usableQty:5,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e092',name:'DP線',type:'配件',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e093',name:'HDMI線',type:'配件',qty:7,usableQty:7,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e094',name:'Mini HDMI線',type:'配件',qty:3,usableQty:3,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e095',name:'HDMI線（橘）',type:'配件',qty:3,usableQty:3,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e096',name:'Micro HDMI-HDMI線（橘）',type:'配件',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e097',name:'HDMI L頭',type:'配件',qty:1,usableQty:1,allow:['personal','event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e098',name:'HDMI線 20m',type:'配件',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e099',name:'Canon-Canon 20m',type:'配件',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e100',name:'Canon-Canon 15m',type:'配件',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e101',name:'6.3-6.3（5m）',type:'配件',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e102',name:'6.3-6.3（20m）',type:'配件',qty:3,usableQty:3,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e103',name:'Canon-6.3（10m）',type:'配件',qty:2,usableQty:2,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e104',name:'RCA-RCA（15m）',type:'配件',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]},
  {id:'e105',name:'RCA-3.5（15m）',type:'配件',qty:1,usableQty:1,allow:['event','task'],eqStatus:'available',location:'',ownership:'',note:'',cardNumbers:[],cards:[]}
];

const DEFAULT_PH={name:'輸入姓名',dept:'例：行銷三乙',sid:'例：D1345026',phone:'0912345678',email:'abc@gmail.com',taskName:'例：115_08_23_什麼度冬東',note:'',collabName:'姓名',collabSid:'學號',eqSearch:'搜尋器材名稱...',vName:'輸入姓名',vSid:'輸入學號',vPhone:'輸入電話',redeemNotice:''};
const DEFAULT_EMAIL={serviceId:'',templateId:'',pubKey:'',adminEmail:'',subject:'【器材借用】您的申請已通過審核',body:'親愛的 {{to_name}} 同學您好，\n\n您的借用申請已通過審核！\n\n器材：{{borrow_items}}\n借出：{{borrow_start}}\n歸還：{{borrow_end}}\n\n如有問題請洽管理員。',notifySubject:'【器材借用通知】新的借用申請',notifyBody:'有新的借用申請需要審核。\n\n申請人：{{to_name}}\n系級：{{dept}}\n學號：{{sid}}\n電話：{{phone}}\n申請人Email：{{email}}\n\n任務名稱：{{taskName}}\n\n借用日期：{{borrow_start}}\n歸還日期：{{borrow_end}}\n\n申請器材：\n{{borrow_items}}\n\n請至管理員後台查看並審核。',notifyTemplateId:'',resetTemplateId:'',approveTemplateId:''};
const DEFAULT_LOCATIONS=['社辦A櫃','社辦B櫃','社辦C架','倉庫'];
//EQHELPER
const DEFAULT_CAT_ORDER=['相機','攝影機','鏡頭','濾鏡','麥克風','燈光','腳架','記憶卡','配件'];
// Borrow categories (personal/task/event etc.) — NOT to be confused with DEFAULT_CAT_ORDER
// above, which orders EQUIPMENT TYPES (相機/鏡頭/...). This is the admin-manageable list
// of borrow-purpose categories a record's `cat` field can be. The three built-ins are
// protected from deletion server-side (see DELETE /api/admin/categories/:id) because
// officer-permission logic and the task-count credit system are semantically tied to
// the literal ids 'personal' and 'task'.
const DEFAULT_CATEGORIES=[
  {id:'personal',name:'個人借用',color:'#ec4899',adminOnly:false,builtin:true},
  {id:'task',name:'社內任務',color:'#10b981',adminOnly:false,builtin:true},
  {id:'event',name:'成發拍攝',color:'#f59e0b',adminOnly:false,builtin:true}
];

// Fresh-install gate: creating a brand-new empty database is ONLY allowed when this
// is explicitly set. In a normal Railway deploy this stays unset/false, so a missing
// or unreadable data.json can NEVER be silently treated as "first run" — it fails
// closed instead, protecting existing production data from ever being replaced by
// initialDB() by accident (a bad Volume mount, a permissions glitch, disk hiccup, etc).
const ALLOW_INITIAL_DB = process.env.ALLOW_INITIAL_DB === 'true';


// 教學頁的顯示設定：只收白名單內的值，其他一律丟掉
const GUIDE_ACCENTS={blue:['#1d4ed8','#1e3a8a'],green:['#15803d','#14532d'],red:['#b91c1c','#7f1d1d'],purple:['#7e22ce','#581c87'],orange:['#c2410c','#7c2d12'],slate:['#334155','#0f172a']};
function cleanGuideDisplay(d){
  d=d||{};
  return {layout:d.layout==='grid'?'grid':'list',fontSize:['s','m','l'].includes(d.fontSize)?d.fontSize:'m',
    accent:GUIDE_ACCENTS[d.accent]?d.accent:'blue',showSummary:d.showSummary!==false,showTag:d.showTag!==false,
    showToc:!!d.showToc,expandAll:!!d.expandAll};
}
function defaultGuide(){
  const arts=[
 {
  "id": "g_start",
  "title": "新手入門：器材借用與使用總覽",
  "category": "入門",
  "summary": "第一次使用社內器材，請先看這一篇。包含借用流程、通用規則，以及各類器材的教學在哪裡。",
  "published": false,
  "order": -2,
  "updatedAt": null,
  "sections": [
   {
    "heading": "借用流程",
    "body": "![器材借用流程](/guide-img/borrow-flow.svg)\n1. **借用前**：先看對應器材的教學，確認自己會用；不確定的先問學長姊\n2. **領取時**：當面清點數量與配件，檢查外觀有沒有刮傷、裂痕\n3. **使用中**：照教學操作；發現異常（發燙、異味、異音、畫面異常）請先停手\n4. **歸還時**：清潔、清點、關機收好，並**如實回報**使用狀況\n> 損壞或遺失請先回報，不要自己拆開修理或偷偷放回去。"
   },
   {
    "heading": "通用規則",
    "body": "- **輕拿輕放**：器材掉地上、碰撞，即使外觀沒事，內部也可能損壞\n- **保持乾燥**：不要把飲料放在器材旁；下雨天要有防雨措施\n- **電池與記憶卡**：借出前充飽電、歸還時一併歸還；不要自己清空別人的檔案\n- **開機順序**：先接線、再開電源；關機時順序相反（直播場合請看〈直播／轉播現場流程〉）\n- **戶外使用**：腳架加沙袋，器材不要離人超過視線範圍\n- **不要私自改裝**：不要自己更換零件、貼紙或改機身設定後不還原"
   },
   {
    "heading": "想學什麼看哪一篇",
    "body": "- 拍照、錄影基本：**相機（微單／單眼）**、**攝影機**\n- 畫面穩定：**腳架**、**穩定器**\n- 光線：**燈光基本使用**\n- 聲音：**音訊與 EQ**\n- 現場多機位：**導播機與導播工作流程**、**直播／轉播現場流程**、**OBS 直播到 YouTube**\n- 連接與維護：**線材與接頭完整指南**（含公母頭、插拔與清潔）\n- 電池與記憶卡：**記憶卡與電池的使用與保養**\n- 出狀況了：**常見問題排除**\n- 看不懂的詞：**名詞小辭典**\n- 借出與歸還時的清單：**借出／歸還檢查表**"
   },
   {
    "heading": "拍攝前的基本心法",
    "body": "1. **先想畫面再開機**：這支影片要給誰看？需要哪些鏡頭？\n2. **聲音比畫面重要**：觀眾可以忍受一般畫質，但很難忍受聽不清楚的聲音\n3. **光線決定質感**：寧可多花 5 分鐘調整光線，也不要靠後製補救\n4. **多拍 10 秒**：每個鏡頭前後多錄一些，剪接時才好處理\n5. **現場先測試**：正式開拍前，先試錄一小段並回放確認畫面與聲音"
   }
  ]
 },
 {
  "id": "g_checklist",
  "title": "借出／歸還檢查表",
  "category": "入門",
  "summary": "借出與歸還時照著核對，可以避免少帶、少還或損壞沒人知道。",
  "published": false,
  "order": -1,
  "updatedAt": null,
  "sections": [
   {
    "heading": "通用檢查（所有器材）",
    "body": "**借出時**\n- 外觀有無刮傷、破損、鬆動\n- 配件是否齊全（電池、充電器、背帶、保護蓋、線材）\n- 開機是否正常，記憶卡有沒有放入\n- 若有舊的損傷，**拍照或記錄下來**\n**歸還時**\n- 外觀清潔，鏡頭／螢幕沒有指紋或灰塵\n- 配件齊全、數量與借出時相同\n- 電池電量與記憶卡一併歸還\n- 回報任何異常、損壞或使用上的問題"
   },
   {
    "heading": "相機／攝影機",
    "body": "- 機身、鏡頭（前後蓋）、鏡頭遮光罩\n- 電池 × ＿ 顆、充電器、記憶卡 × ＿ 張\n- 背帶、快拆板、相機包\n- 歸還前：取出電池與記憶卡、裝回機身蓋與鏡頭蓋、檔案**備份後**再清空（需經同意）"
   },
   {
    "heading": "腳架／穩定器",
    "body": "- 腳架：腳管（3 支）、雲台、快拆板、腳架袋\n- 穩定器：本體、握把／底座、轉接板、充電線、收納包\n- 歸還前：腳管縮回並鎖好；穩定器關機並鎖回軸臂"
   },
   {
    "heading": "燈光／線材",
    "body": "- 燈：燈頭、燈架、電源線／變壓器、柔光罩、沙袋\n- 線材：數量與種類（HDMI、SDI、XLR、電源延長線…）\n- 歸還前：**燈具降溫後再收**；線材整理好，每一條都要在"
   },
   {
    "heading": "導播／直播器材",
    "body": "- 導播機、**HDMI 擷取卡**、電源、網路線、推流電腦（已安裝 OBS）與其電源\n- 麥克風、混音器、耳機、對講機\n- 歸還前：導播機與混音器的音量推桿推到最低，並蓋上防塵蓋"
   },
   {
    "heading": "有問題怎麼回報",
    "body": "- 寫清楚：**哪個器材、什麼時候、發生什麼事、有沒有照片**\n- 不確定是不是故障也要說，**由負責人判斷**\n- 有人借用中發現的小問題，也請留言給下一位使用者"
   }
  ]
 },
 {
  "id": "g_cam",
  "title": "相機（微單／單眼）基本使用",
  "category": "相機",
  "summary": "拍照與錄影最常用的器材：從認識各部位、設定曝光，到構圖與保養。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "基本介紹",
    "body": "![相機各部位名稱](/guide-img/camera-parts.svg)\n## 認識相機\n- **機身**：負責感光與處理影像\n- **鏡頭**：決定視角與進光量。**不同接環（卡口）不能亂搭**，裝之前先確認\n- **記憶卡**：錄影請用速度夠快的卡，使用前先在**相機內格式化**\n- **電池**：外出前務必充飽，並多帶備用電池\n## 焦段是什麼\n- **廣角**（約 16–35mm）：看得廣，適合環境、空間\n- **標準**（約 35–70mm）：接近人眼，適合一般紀錄\n- **望遠**（約 85mm 以上）：拉近、背景壓縮，適合人像與遠距離"
   },
   {
    "heading": "曝光設定",
    "body": "![曝光三要素](/guide-img/exposure-triangle.svg)\n- **光圈**：進光量與景深。數字（f 值）越小，進光越多、背景越模糊\n- **快門**：曝光時間。拍照要注意手震，一般安全快門約為「焦段分之一」；**錄影通常設為影格率的兩倍分之一**（30fps → 1/60）\n- **ISO**：感光度，越高越亮但雜訊越多，盡量用低 ISO\n## 白平衡\n- 讓白色看起來是白的：晴天約 5600K、室內鎢絲燈約 3200K\n- 同一場景的**多台相機請設定相同白平衡**，剪接時顏色才一致"
   },
   {
    "heading": "對焦與影片設定",
    "body": "## 對焦\n- **單次對焦（AF-S）**：適合靜止的人、物\n- **連續對焦（AF-C）**：適合移動中的主體\n- **手動對焦（MF）**：需要精準控制時（可開啟峰值對焦輔助）\n## 影片設定（一般參考）\n- **解析度**：1080p（一般）或 4K（需更大的儲存空間與電量）\n- **影格率**：24fps 偏電影感、30fps 一般紀錄、60fps 以上可做慢動作\n- **同一專案所有機器的影格率要一致**\n- 錄影前先**試錄一小段並回放**，確認畫面與聲音"
   },
   {
    "heading": "拍攝步驟",
    "body": "1. 關機狀態下裝上鏡頭：對準記號、轉到「喀」一聲\n2. 放入電池與記憶卡，開機\n3. 設定畫質、影格率、白平衡\n4. 構圖：可以用**三分法**（把主體放在九宮格交叉點）、留出頭上與視線前方空間\n5. 先**對焦**、再按錄影／快門\n6. 拍攝後回放確認，必要時重拍\n> 不確定時先用自動模式，熟悉後再改手動。"
   },
   {
    "heading": "維護與保養",
    "body": "- 換鏡頭時機身朝下、動作要快，避免灰塵進入感光元件\n- 鏡頭只用**吹球與拭鏡布**清潔，不要用衛生紙或衣服擦\n- 使用後取出電池與記憶卡，裝回前後蓋\n- 淋雨或潮濕後要擦乾，放進防潮箱\n- 長時間不用請把電池取出，並定期通電\n- 避免從冷氣房直接拿到高溫潮濕處（鏡頭會起霧），先在包包裡適應一下\n- 鏡頭的詳細清潔方法與防潮，請看〈鏡頭保養與清潔〉"
   },
   {
    "heading": "常見問題與注意事項",
    "body": "- **畫面一片黑**：鏡頭蓋沒拿、光圈或快門設定錯誤、機器還在休眠\n- **對不到焦**：太暗、太近（小於最近對焦距離）、鏡頭切到手動對焦\n- **過熱停止錄影**：把機身放到陰涼處，關機休息一下\n- **記憶卡錯誤**：換卡、在相機內重新格式化（先備份）\n> 歸還前請確認：機身、鏡頭、電池、充電器、記憶卡、背帶是否齊全。"
   }
  ]
 },
 {
  "id": "g_cam2",
  "title": "攝影機（Camcorder）基本使用",
  "category": "攝影機",
  "summary": "專為錄影設計：更好的變焦、音訊接口與長時間錄影能力。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "基本介紹",
    "body": "![攝影機各部位名稱](/guide-img/camcorder-parts.svg)\n## 認識攝影機\n- **變焦環／變焦搖桿**：調整視角，操作要平順\n- **音訊輸入（XLR／3.5mm）**：外接麥克風用\n- **ND 濾鏡**：戶外太亮時減少進光量，讓快門與光圈維持理想設定\n- **雙卡槽**：可同時錄影當備份，或錄滿一張後接續另一張\n- **輔助功能**：斑馬紋（Zebra，提示過曝）、峰值對焦（Peaking，提示對焦）"
   },
   {
    "heading": "如何使用",
    "body": "1. 裝上電池、放入記憶卡，開機\n2. 設定錄影格式、解析度與影格率（**同一場所有機器一致**）\n3. **白平衡**：依光源設定，或用白卡手動校正\n4. **曝光**：看斑馬紋與直方圖，避免亮部過曝\n5. **對焦**：重要畫面建議手動對焦並放大輔助\n6. **聲音**：接上麥克風後戴耳機監聽，音量表峰值落在 **-12 ~ -6 dB**，不要爆（紅燈）\n7. 錄影前後各多錄幾秒，方便剪接"
   },
   {
    "heading": "變焦與運鏡技巧",
    "body": "- 變焦前先想好**起點與終點**，速度要平穩\n- 移動畫面時**起幅、落幅各停 3–5 秒**，剪接比較好用\n- 平搖（Pan）、俯仰（Tilt）要慢、要穩，最好搭配腳架\n- 避免一直來回變焦，觀眾會頭暈"
   },
   {
    "heading": "維護與保養",
    "body": "- 螢幕與鏡頭用拭鏡布輕擦\n- **風扇出風口保持通暢**，不要被遮住\n- 使用後關機再拔電池與記憶卡\n- 放回原本的箱子或包包，避免擠壓\n- 戶外沙塵、海邊使用後要特別清潔，並放置通風處"
   },
   {
    "heading": "注意事項",
    "body": "- 搬運時不要只提著螢幕或握把，要托住機身\n- 長時間錄影注意機身溫度與電量\n- 錄影備援：重要場合建議用**雙卡同步錄影**\n> 歸還前確認：機身、電池、充電器、記憶卡、遮光罩、背帶是否齊全。"
   }
  ]
 },
 {
  "id": "g_tripod",
  "title": "腳架（三腳架）基本使用",
  "category": "腳架",
  "summary": "穩定畫面的基本器材，正確架設與收納可以避免相機摔落。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "基本介紹",
    "body": "![三腳架各部位名稱](/guide-img/tripod-parts.svg)\n## 認識腳架\n- **雲台**：調整相機方向。錄影建議使用**油壓雲台**，轉動更平順\n- **快拆板**：先鎖在相機底部，再卡進雲台\n- **腳管與鎖扣**：決定高度，鬆開鎖扣才能伸縮\n- **水平泡**：用來確認腳架是否水平\n- **承重**：相機＋鏡頭＋配件的重量不要超過腳架的標示承重"
   },
   {
    "heading": "如何使用",
    "body": "1. 先打開三支腳並**分開到底**，再逐節拉出腳管、鎖緊\n2. 優先拉長「下面的腳管」，**中柱盡量不要升高**（越高越不穩）\n3. 調整腳管長度讓水平泡置中\n4. 把快拆板鎖在相機底部（用硬幣或螺絲確實鎖緊）\n5. 相機卡進雲台後，**確認卡榫鎖上**才能放手\n6. 搖桿與阻尼鎖定後，再微調構圖\n> 在斜坡或不平的地方，朝下坡方向的腳管要拉長一點。"
   },
   {
    "heading": "平衡與阻尼（油壓雲台）",
    "body": "- 調整相機在快拆板上的前後位置，讓相機**放手時不會自己往前或往後倒**\n- **阻尼**：數字越大，轉動越有阻力，畫面越平順；依運鏡調整\n- **鎖定**：不使用時要鎖上雲台，避免相機突然傾倒\n- 搖鏡時搖桿用**腰與肩的力量**慢慢帶，不要只動手腕"
   },
   {
    "heading": "戶外使用",
    "body": "- 有風時在中柱掛**沙袋或背包**增加穩定（不要掛太重造成腳架失衡）\n- 在水邊、沙地使用後，**擦乾再收**，腳管內有沙會損壞鎖扣\n- 人多的地方要有人看顧或圍起腳架範圍，避免被撞倒"
   },
   {
    "heading": "維護與保養",
    "body": "- 腳管與鎖扣沾到沙或水，用乾布擦乾淨再收\n- 海邊或潮濕環境使用後，擦拭並放置通風處晾乾\n- 鎖扣鬆動時用內六角扳手稍微鎖緊\n- 收納前所有腳管縮回、鎖扣鎖上，並套上腳架袋"
   },
   {
    "heading": "注意事項",
    "body": "> 相機上架後不要離開，尤其是戶外有風的地方。\n- 搬移腳架時，請先把相機取下\n- 不要用腳架的中柱承受重物\n- 熱天的金屬腳管會燙，雨天要防滑"
   }
  ]
 },
 {
  "id": "g_gimbal",
  "title": "穩定器（Gimbal）基本使用",
  "category": "穩定器",
  "summary": "讓手持拍攝的畫面更平穩，使用前的「平衡」是最重要的步驟。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "基本介紹",
    "body": "![穩定器的三軸](/guide-img/gimbal-axes.svg)\n## 認識穩定器\n- **三軸馬達**：Pan（水平）、Tilt（俯仰）、Roll（翻滾）三個方向自動補償抖動\n- **配重**：相機重量要在穩定器的承重範圍內，並用平衡調整\n## 常見模式\n- **跟隨模式**：畫面跟著你的手轉動方向（最常用）\n- **鎖定模式**：鏡頭方向固定不動\n- **全跟隨／FPV**：連翻滾軸也跟著動，做特殊運鏡用"
   },
   {
    "heading": "如何使用",
    "body": "1. **先裝相機、再開機**（機器沒開時馬達是鬆的，這是正常的）\n2. 平衡三個軸：放手後相機要能停在水平，不往任何方向倒（需要時調整前後、上下、左右的滑軌）\n3. 開機並依機型設定相機型號、模式；必要時做**校準**\n4. 拍攝時**膝蓋微彎、腳跟先落地**慢慢走，手臂放鬆\n5. 需要轉彎時用身體帶動，不要只轉手腕\n6. 拍完先關機，再取下相機"
   },
   {
    "heading": "運鏡練習",
    "body": "- **跟拍**：在人物前方或後方，保持穩定距離\n- **環繞**：繞著主體走一圈，保持主體在畫面中央\n- **推近／拉遠**：慢慢走近或後退，速度保持一致\n- 起步與停步動作要**輕**，起幅落幅各多拍幾秒"
   },
   {
    "heading": "維護與保養",
    "body": "- 馬達軸**不要用手硬扳**，會傷害馬達\n- 電池不要放電到完全沒電，長期不用請保持約 50% 電量\n- 滑軌與鎖扣用乾布擦拭，避免沙塵\n- 收納時按照原廠方式鎖回軸臂，放進原本的包裝"
   },
   {
    "heading": "常見問題與注意事項",
    "body": "- **馬達一直抖或發出聲音**：相機沒有平衡，或超過承重\n- **畫面偏一邊**：重新校準，確認水平\n- **無法連線**：重新開機，確認相機型號與連接線\n> 如果相機沒有平衡就開機，馬達會一直用力、容易發燙或報錯。\n- 風大時畫面仍可能晃動，可降低拍攝高度\n- 歸還前確認：穩定器、底座／握把、充電線、轉接板是否齊全"
   }
  ]
 },
 {
  "id": "g_light",
  "title": "燈光基本使用",
  "category": "燈光",
  "summary": "控制光線方向與品質，是影像好看的關鍵。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "基本介紹",
    "body": "![三點布光](/guide-img/three-point-lighting.svg)\n## 常見燈光\n- **主光**：最主要的光源，決定畫面基調\n- **補光**：減少陰影的對比\n- **輪廓光**：從後方打出邊緣光，讓主體與背景分離\n## 光的特性\n- **硬光**：影子明顯、對比強；**柔光**（加柔光罩、反光板、打牆壁）：影子柔和，人像比較好看\n- **距離**：燈越近越亮，距離拉遠光會很快變暗\n- **色溫**：暖光約 3200K、冷光約 5600K，同一場景盡量統一"
   },
   {
    "heading": "如何使用",
    "body": "1. 先架好燈架並確認腳架完全展開、**加上沙袋防倒**\n2. 裝上燈具，鎖緊後再通電\n3. 調整亮度、色溫與角度，必要時加柔光罩或布\n4. 先打主光，再補光，最後輪廓光\n5. 用相機確認畫面，避免臉上出現過亮的反光\n6. 收工時先關燈、等燈具降溫後再收"
   },
   {
    "heading": "常見打光問題",
    "body": "- **臉上陰影太重**：補光不足，或主光太硬\n- **眼鏡反光**：把燈位往上、往側面移，或請對方稍微低頭\n- **背景有明顯影子**：讓主體離背景遠一點，或背景另外打光\n- **畫面偏黃或偏藍**：多種不同色溫的光混在一起，統一色溫並調整白平衡"
   },
   {
    "heading": "用電與安全",
    "body": "- 注意插座與延長線的**總功率**，不要超載（燈具功率標示在機身上）\n- 電線用膠帶固定，避免絆倒\n- 熱燈（鎢絲、鹵素）非常燙，**不要靠近窗簾、紙張等易燃物**\n- 燈架關節定期檢查是否鬆動，高處的燈務必**加沙袋、有人看顧**"
   },
   {
    "heading": "維護與保養",
    "body": "- 燈具發熱，**未降溫前不要觸碰或包起來**\n- 清潔前先斷電\n- 收線時順著線的方向纏繞，不要硬折\n- LED 燈不要直視燈珠，避免眼睛不適\n> 歸還前確認：燈頭、燈架、電源線／變壓器、柔光罩、沙袋是否齊全。"
   }
  ]
 },
 {
  "id": "g_cable",
  "title": "線材與接頭完整指南",
  "category": "線材",
  "summary": "線材種類、公頭母頭怎麼分、插拔前要不要關機、收線，以及接頭髒了怎麼擦，一次講完。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "常見線材",
    "body": "![常見線材接頭](/guide-img/cables.svg)\n- **HDMI**：傳輸影像與聲音，注意長度與接頭規格（標準／Mini／Micro）\n- **SDI（BNC）**：專業影像線，傳輸距離長、接頭可鎖固\n- **XLR**：專業麥克風音訊線，平衡訊號，抗雜訊\n- **3.5mm／TRS 音源線**：一般音訊，常用於相機麥克風、耳機\n- **網路線（Cat5e／Cat6）**：直播與網路連線，建議使用有線\n- **電源延長線／變壓器**：注意總功率，不要超載"
   },
   {
    "heading": "公頭與母頭",
    "body": "![公頭與母頭怎麼分](/guide-img/connector-gender.svg)\n- **公頭**：有針或突出的一方（通常是線上的接頭）\n- **母頭**：有孔或凹槽的一方（通常是設備上的座）\n- 一般影像線（HDMI、SDI）兩端都是公頭，設備上是母座\n- **XLR 比較特別**：麥克風本體與混音器的輸出是公頭、輸入是母頭，所以麥克風線**一端公、一端母**"
   },
   {
    "heading": "使用原則",
    "body": "1. 先確認接頭規格是否符合（例：HDMI 大／小／Micro）\n2. **先接線、再開電源**；拆線時先關電源\n3. 長距離拉線要固定並避開走道，**貼膠帶或用線槽**\n4. 使用前先檢查接頭有沒有彎曲或鬆動\n5. **HDMI 過長（約 5–10 公尺以上）可能不穩定**，需要時改用 SDI 或訊號放大器\n6. 影像線與電源線盡量**不要纏在一起**，避免干擾"
   },
   {
    "heading": "插拔前要先關機嗎？",
    "body": "建議做法（越重要的場合越要照做）：\n- **電源線**：先接設備，最後才插牆壁；拔的時候相反\n- **HDMI／SDI 影像線**：規格上可以熱插拔，但不同電源之間的電位差可能損壞接口。**重要設備建議先關機再插拔**，至少要先接好電源、再接影像線\n- **XLR 麥克風線**：插拔前先把**混音器該聲道音量（Fader／Gain）降到最低或靜音**，尤其是有開 **48V 幻象電源**時，否則會發出很大的「啵」聲，甚至損壞喇叭\n- **USB**：多數可以直接插拔，但**儲存裝置（隨身碟、讀卡機）請先「安全退出」**\n> 不確定時：**先關機（或先靜音）再插拔**，最安全。"
   },
   {
    "heading": "怎麼插、怎麼拔",
    "body": "1. 對準方向（接頭多半有防呆缺口），**平直推入**，不要歪斜硬塞\n2. 有鎖扣的（XLR、SDI／BNC）要確實鎖上；拔的時候**先解鎖**再拔\n3. 拔線握住**接頭本體**，不要拉線身\n4. 不要在彎折的狀態下用力扭轉或長時間受力\n5. 接頭插不進去時，先確認規格是否對、方向有沒有反，**不要硬插**"
   },
   {
    "heading": "收線與標示",
    "body": "## 收線方法（過一過二）\n1. 一圈往上繞、下一圈翻面往下繞，交替進行\n2. 這樣不會打結，也不會讓線材內部受力\n3. 用魔鬼氈或束帶固定，**不要用膠帶直接黏在線上**\n## 標示\n- 用標籤或顏色膠帶標明**長度、種類、用途**\n- 壞掉的線要貼標示並回報，不要放回去"
   },
   {
    "heading": "接頭怎麼擦",
    "body": "## 擦拭前\n- **一定要先關機並拔掉電源**，不要在通電時清潔\n## 公頭（針腳）\n1. 先用吹球或氣壓罐吹掉灰塵\n2. 用**沾少量 90% 以上酒精（異丙醇）的無塵棉花棒或拭鏡布**輕輕擦拭金屬接點\n3. 靜置 **5–10 分鐘等完全乾燥**再使用\n## 母頭（孔／座）\n1. 先用吹球吹出灰塵（吹氣方向朝外）\n2. 使用**乾的**細棉花棒輕輕清潔內壁；有氧化或髒污時，可用**專用接點清潔劑**，並且確定乾了才通電\n3. **不要用牙籤、針或金屬工具刮**，會刮傷鍍金接點\n> 禁止：直接把液體噴進設備上的母座、用衛生紙或有棉絮的材質、用手指碰接點。"
   },
   {
    "heading": "維護與注意事項",
    "body": "- 插拔時握住**接頭**，不要拉線身\n- 接頭保持乾燥，避免進水或灰塵；不用時蓋上防塵蓋\n- 不要用力彎折或重壓（尤其是接頭根部）\n- 看到針腳彎曲、接頭鬆動、外皮破損的線，**貼上標示並回報**，不要放回去\n- 針腳歪了不要自己掰回來，請回報讓有經驗的人處理\n> 歸還前請清點線材數量，並整理好再放回箱子。"
   }
  ]
 },
 {
  "id": "g_media",
  "title": "記憶卡與電池的使用與保養",
  "category": "入門",
  "summary": "最常出問題的是「卡滿了」和「沒電了」，這篇教你怎麼避免。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "記憶卡",
    "body": "## 選擇與使用\n- 錄影請使用速度足夠的卡（卡面標示 **V30／U3** 以上較保險；4K 或高位元率建議更高）\n- **用相機格式化**，不要用電腦格式化（格式不同容易出錯）\n- 卡片滿了要**先備份再清空**，不要邊錄邊刪\n## 檔案安全\n- 錄完先**回放確認**，重要場合備份**兩份以上**\n- 不要在相機寫入中（指示燈閃爍）拔卡或關機\n- 卡片不用時放進收納盒，避免靜電與彎折"
   },
   {
    "heading": "電池",
    "body": "## 使用\n- 外出前**充飽**，並攜帶備用電池（至少 1–2 顆）\n- 低溫下電量會明顯下降，冬天戶外要把備用電池放在口袋保暖\n- 電池標示 **Wh** 為電池容量，搭機上飛機或運送時要注意相關規定\n## 保養\n- 不要完全放電到 0% 才充電；長期不用請保持約 **40–60%** 電量\n- 電池發燙、膨脹、漏液請**立刻停止使用並回報**\n- 使用原廠或相容認證的充電器，不要用來路不明的"
   },
   {
    "heading": "讀卡與備份流程",
    "body": "1. 拍攝結束 → 關機再取卡\n2. 用讀卡機插入電腦，**先複製到電腦或硬碟**\n3. 確認檔案能正常播放、數量正確\n4. 再備份到第二個位置（外接硬碟／雲端）\n5. 通知負責人同意後，**才可以格式化卡片**\n> 歸還前請不要自行刪除別人尚未備份的檔案。"
   }
  ]
 },
 {
  "id": "g_eq",
  "title": "音訊與 EQ（等化器）基本使用",
  "category": "音訊",
  "summary": "好聲音比好畫面更重要。從麥克風、音量到 EQ 調整，一次說清楚。（本篇的 EQ 指音訊等化器）",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "麥克風基本認識",
    "body": "## 類型\n- **動圈式**：耐用、不怕大聲，適合現場活動與舞台\n- **電容式**：細節多、靈敏，適合錄音室與安靜環境，通常需要 **48V 幻象電源**\n## 指向性\n- **心形（指向性）**：主要收前方，抗周圍噪音，最常用\n- **全指向**：四面八方都收，適合訪談桌上收環境\n## 收音距離\n- 人聲建議距離口部約 **10–20 公分**，太遠會聽到回音，太近會噴麥\n- 外接麥克風（槍型、領夾）要**對準說話者**"
   },
   {
    "heading": "音量設定（Gain Staging）",
    "body": "![音訊訊號流程](/guide-img/audio-chain.svg)\n1. **先調輸入音量（Gain）**：請對方正常說話，讓音量表峰值落在 **-12 ~ -6 dB**，不要出現紅燈\n2. **再調 EQ**\n3. **最後推推桿（Fader）**調整輸出音量\n> 輸入太小容易有底噪，太大會爆音（破音），錄下來就救不回來。"
   },
   {
    "heading": "EQ 調整",
    "body": "![EQ 頻段與用途](/guide-img/eq-curve.svg)\n## 為什麼要用 EQ\nEQ 可以把聲音分成低、中、高頻，分別增強或減弱。人聲常用做法：\n- **低切（Low Cut）80–100 Hz**：去掉風聲與底噪\n- 聲音悶：稍微**減少** 200–400 Hz\n- 咬字不清楚：稍微**加強** 3–5 kHz\n- 嘶嘶聲刺耳：稍微**減少** 6–8 kHz\n一次只調一個頻段，邊聽邊調。\n> 原則：**先減後加、幅度要小**（約 ±3 dB 內）。調太多聲音會變得不自然。"
   },
   {
    "heading": "常見問題",
    "body": "- **嘯叫（回授）**：麥克風太靠近喇叭。降低音量、讓麥克風遠離喇叭、使用指向性麥克風\n- **底噪很大**：Gain 太大、線材接觸不良、附近有電器干擾\n- **爆音**：輸入太大聲，降低 Gain\n- **沒聲音**：看靜音、推桿、麥克風電源（48V）與電池\n- **無線麥克風有雜音**：換頻道、拉近接收器、更換電池\n- 麥克風線與接頭的插拔、清潔：請看〈線材與接頭完整指南〉"
   },
   {
    "heading": "維護與注意事項",
    "body": "- 推桿與旋鈕不要大力扳動，不要把飲料放在混音器旁\n- 麥克風加上防風罩／海綿套，避免噴麥與風聲\n- 麥克風線收好、不要打死結\n- 使用後把所有音量推桿推到最低，再關機\n- 直播或錄影前，一定要**戴耳機監聽一次**\n- 電池式無線麥克風請先確認電量"
   }
  ]
 },
 {
  "id": "g_switcher",
  "title": "導播機與導播工作流程",
  "category": "導播機",
  "summary": "導播機怎麼操作、現場人員怎麼分工、常用口令與切換畫面的原則。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "基本介紹",
    "body": "![導播機的畫面流程](/guide-img/switcher-flow.svg)\n## 認識導播機\n- **輸入（Input）**：連接各台攝影機或電腦的畫面\n- **PGM（Program）**：目前正在輸出的畫面（觀眾看到的）\n- **PVW（Preview）**：下一個準備切出的畫面\n- **轉場**：CUT（直切）、MIX／DISSOLVE（溶接）、WIPE（劃接）\n- **Key／DSK**：疊加字幕、Logo 或綠幕去背\n- **Multiview**：在一個螢幕上同時看所有輸入與 PGM／PVW"
   },
   {
    "heading": "如何使用",
    "body": "1. 先接好所有輸入與輸出線，再開電源\n2. 確認每個輸入都有畫面、**解析度與影格率一致**\n3. 先把下一個畫面切到 PVW，再按 CUT 或 AUTO 送到 PGM\n4. 需要字幕或圖片時，使用 Key／DSK 疊加\n5. 注意**聲音**：確認音訊是由導播機嵌入或由混音器輸出，不要兩邊都開造成重複\n6. 結束時先停止輸出／錄影，再關機"
   },
   {
    "heading": "輸出設定",
    "body": "- **Program Out**：送給觀眾（直播或投影）\n- **Preview Out／Multiview**：給導播看的監看畫面\n- **錄影**：導播機可直接錄 PGM；建議各機位另外自己錄影備份\n- **推流**：由導播機直接推，或連接電腦／編碼器再推到平台"
   },
   {
    "heading": "現場角色與分工",
    "body": "## 現場有哪些角色\n- **導播**：決定切哪個畫面、什麼時候切\n- **攝影**：負責各機位構圖與對焦\n- **音控**：負責聲音\n- **字幕／圖像**：負責字幕、圖片與影片播放\n- **場務**：處理現場動線與器材\n導播和大家之間建議使用**對講機（Intercom）**或耳機溝通，避免現場喊話被收音。"
   },
   {
    "heading": "常用口令",
    "body": "口令要**短、固定、先預告再執行**：\n1. 「**Camera 2 準備**」→ 攝影 2 確認構圖\n2. 「**Camera 2 Take**」（或「切 2」）→ 畫面切到 Camera 2\n3. 「**字幕進**」／「**字幕出**」→ 字幕疊加與取消\n4. 「**Camera 3 推近**」→ 要求攝影調整構圖\n5. 「**待機**」→ 大家保持準備，等下一個指令\n> 攝影被導播叫到時回答「**收到**」；準備好時回「**Ready**」。"
   },
   {
    "heading": "切換畫面的原則",
    "body": "- 先用 **PVW** 準備下一個畫面，確認沒問題再切到 **PGM**\n- 不要切得太頻繁，**說話的人或重要動作**才需要切換\n- 全景、中景、特寫交替使用，畫面比較不單調\n- 同一個動作從不同角度切換時，注意「**180 度軸線**」，避免人物方向突然反過來\n- 轉場以**直切**為主，轉場效果（溶接、劃入）不要用太多"
   },
   {
    "heading": "事前準備",
    "body": "- 先拿到流程表（Cue Sheet）：每個環節的時間、要切哪個機位、有沒有字幕或影片\n- 每台攝影機貼上編號，大家對機位名稱要一致\n- 排練至少一次：口令、切換與字幕時機\n- 準備一份「備案」：某個機位掛掉時要切到哪裡"
   },
   {
    "heading": "維護與保養",
    "body": "- 按鍵與推桿不要大力敲擊\n- 線材插拔要握接頭，不要拉線\n- 灰塵多時用吹球清潔，勿用液體\n- 收納時蓋上防塵蓋，不要壓重物"
   },
   {
    "heading": "常見問題與注意事項",
    "body": "- **某個輸入黑畫面**：檢查線材、攝影機是否開機或進入休眠、輸出解析度是否一致\n- **畫面跳動／閃爍**：影格率不一致\n- **聲音與畫面不同步**：檢查延遲設定，或由混音器補償\n> 直播前務必先完整測試一次：畫面、聲音、網路、錄影備份。\n> 導播要保持冷靜，出狀況時語氣放慢，簡短清楚，不要責備攝影。\n- 開麥克風前確認別人聽不到不該播出的對話\n- 結束後和團隊一起檢討：哪裡順、哪裡可以改進"
   }
  ]
 },
 {
  "id": "g_obs",
  "title": "OBS 直播到 YouTube：設定與操作",
  "category": "直播轉播",
  "summary": "社內直播使用 OBS 推流到 YouTube。從 OBS 設定、場景與來源、聲音，到 YouTube 建立直播與結束，一步一步照做。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "基本介紹",
    "body": "![直播／轉播系統圖](/guide-img/live-system.svg)\n## OBS 是什麼\nOBS（OBS Studio）是免費的直播與錄影軟體，負責把**畫面與聲音組合起來，再推送到 YouTube**。攝影機的畫面透過 **HDMI 擷取卡（或 USB 攝影機）**進到電腦，OBS 把它當成「來源」。\n## 兩種常見架法\n- **架法 A（硬體導播機）**：攝影機 → 導播機 → 擷取卡 → OBS（OBS 只負責推流與錄影）\n- **架法 B（OBS 當導播）**：每台攝影機各接一張擷取卡 → OBS 用「場景」切換畫面\n## OBS 畫面認識\n- **場景（Scene）**：一個畫面的組合，例如「機位 1」「簡報」「片頭」\n- **來源（Source）**：場景裡的素材：攝影機、視窗擷取、圖片、文字、媒體\n- **混音器（Audio Mixer）**：控制每個聲音來源的音量\n- **控制項**：開始串流、開始錄製、工作室模式、設定\n> OBS 的**工作室模式**就等於導播機的 **PVW／PGM**：左邊預覽、右邊輸出。"
   },
   {
    "heading": "事前準備（YouTube 帳號與頻道）",
    "body": "1. 使用的 YouTube 頻道需**先驗證並啟用直播功能**；第一次啟用可能要等**最長 24 小時**，請提早處理\n2. 準備一個專用的帳號或頻道給社團使用，並**由負責人保管密碼**\n3. 確認頻道沒有直播限制（有違規警告時可能無法直播）\n4. 準備好標題、說明、縮圖，以及要使用的是**公開、不公開（測試用）或排程直播**\n> 串流金鑰等同直播間的密碼，**不要貼在群組或讓人截圖**；如果外流，請在 YouTube 後台重新產生。"
   },
   {
    "heading": "OBS 基本設定（第一次設定）",
    "body": "以下為常用參考值，**實際數字以 YouTube 官方「直播編碼器設定」頁面最新建議為準**：\n## 設定 → 影像\n- 基底（畫布）解析度：**1920×1080**\n- 輸出（縮放）解析度：**1920×1080**（網路不穩可改 1280×720）\n- 一般 FPS：**30**（與攝影機設定一致）\n## 設定 → 輸出（輸出模式選「進階」）\n- **串流分頁**：編碼器可選「x264」（用 CPU）或電腦有的**硬體編碼器**（NVENC、Apple VT 等）\n- **速率控制：CBR**（固定位元率）\n- **位元率**：依 YouTube 建議與你的上傳網速決定（見〈直播／轉播現場流程〉的規格參考）\n- **關鍵影格間隔：2 秒**（不要超過 4 秒）\n- **錄製分頁**：建議格式選 **MKV**（斷電也不容易整份壞掉），結束後在「檔案 → 重新封裝錄製影片」轉成 MP4\n## 設定 → 音訊\n- 取樣率：**44.1 kHz**（YouTube 立體聲建議值）\n- 聲道：立體聲\n## 設定 → 串流\n- 服務：**YouTube - RTMPS**\n- 串流金鑰：貼上 YouTube Studio 提供的金鑰（或「連結帳號」）"
   },
   {
    "heading": "加入來源與場景",
    "body": "## 常用來源\n- **視訊擷取裝置**：攝影機、擷取卡、USB 攝影機。右鍵 → 內容，把解析度設為「自訂」1920×1080、FPS 30，確認畫面正常\n- **視窗擷取／顯示器擷取**：簡報、網頁、影片\n- **音訊輸入擷取**：麥克風或混音器（USB／音效卡）\n- **媒體來源／圖片／文字**：片頭、Logo、字幕、倒數計時\n## 建議的場景\n1. **待機／倒數**：直播開始前播放，避免觀眾看到黑畫面\n2. **機位 1／機位 2／全景…**：每個機位一個場景\n3. **簡報／影片播放**\n4. **結尾**：感謝與下次預告\n## 切換與轉場\n- 預設轉場用**淡入淡出**（約 300 ms）或**切換（Cut）**，不要用太花俏的效果\n- 熟悉後可以替場景設定**快速鍵**，導播會更流暢\n- 擷取卡被其他程式佔用時，OBS 會顯示黑畫面，要先關掉其他程式"
   },
   {
    "heading": "聲音設定",
    "body": "1. 確認每個聲音來源在混音器都有跳動（麥克風、桌面音訊、影片聲音）\n2. 音量表峰值盡量落在**黃色區、不要碰到紅色**（紅色代表爆音）\n3. 同一個聲音**不要重複收**（例如混音器已經混好了，又開了攝影機的麥克風）\n4. 戴耳機監聽：在混音器的齒輪 → **進階音訊屬性** → 把音訊監聽設為「僅監聽」或「監聽與輸出」；有麥克風時小心**回授**\n5. 常用濾鏡（來源右鍵 → 濾鏡）：**噪音抑制**、**雜訊閘**、**壓縮器**、**限制器**\n6. 影像與聲音不同步：在「進階音訊屬性」調整**同步偏移（毫秒）**\n> 一般的 EQ 與麥克風概念，請看〈音訊與 EQ〉。"
   },
   {
    "heading": "YouTube 建立直播",
    "body": "1. 登入 YouTube，按右上角 **建立 → 開始直播**，進入 YouTube Studio\n2. 選擇**串流（使用編碼器）**\n3. 填寫標題、說明、縮圖；**可見度**可選「公開」、「不公開」（拿到連結才看得到）或「私人」；也可以用**排程**\n4. 設定「**是否為兒童打造**」（必選）\n5. 延遲選項：**一般**（畫質穩定）／**低**／**超低**（互動較即時但較不穩定），一般活動選「一般」或「低」即可\n6. 複製**串流金鑰**貼到 OBS（設定 → 串流）\n7. 在 OBS 按 **開始串流**，回到 YouTube Studio 等待預覽畫面出現、**串流狀況為良好**\n8. 確認畫面與聲音正常，再按 **開始直播（Go Live）**\n> 第一次或有新設定時，請先用「**不公開**」做一次完整測試。"
   },
   {
    "heading": "直播中的監控",
    "body": "- OBS 右下角狀態列看：**掉幀（Dropped frames）**、CPU 使用率、FPS、位元率\n- 檢視 → 停駐視窗 → **統計資料**，可以看更詳細的數字\n- YouTube Studio 的**串流狀況**要保持良好，聊天室有人留言時要有人回應\n- 掉幀超過約 1% 就要注意：降低位元率、改用有線網路、關閉電腦其他程式\n- 同時**開啟本機錄影**當作備援（開始錄製）"
   },
   {
    "heading": "結束直播與收工",
    "body": "1. 先在 YouTube Studio 按「**結束直播**」\n2. 再回 OBS 按**停止串流**、**停止錄製**\n3. 確認錄影檔有存在、可以播放（必要時用「重新封裝」轉成 MP4）\n4. 到 YouTube 檢查直播存檔（影片）是否正常\n5. 備份錄影檔，並關機、收拾器材\n> 想讓下次沿用同樣設定，可用「**設定檔 → 匯出**」與「**場景集合 → 匯出**」備份。"
   },
   {
    "heading": "網路與網域連線問題（場地網路最常見）",
    "body": "## 常見症狀\n- OBS 一直顯示「無法連線到伺服器」或不斷重新連線\n- 瀏覽器打不開 YouTube 或 YouTube Studio\n- 連上 Wi-Fi 後要先跳出**登入／同意頁面**才能上網\n- 網路看起來有連線，但上傳速度很慢或一直中斷\n## 可能原因\n- **場地或學校網路有防火牆**，封鎖直播使用的連接埠或特定網域\n- 網路需要**網頁認證**（Captive Portal），沒登入就無法對外連線\n- **DNS／網域解析失敗**（網域名稱找不到伺服器）\n- 公共 Wi-Fi 設定「裝置隔離」或限制上傳頻寬\n- 電腦的**日期與時間不正確**（會造成加密連線失敗）\n- 開了 **VPN／Proxy** 影響連線\n## 排查步驟（依序做）\n1. 先用瀏覽器確認電腦能不能打開 YouTube 與 YouTube Studio\n2. 若有登入頁，先完成網頁認證\n3. OBS 的串流服務選 **YouTube - RTMPS**（走 443 連接埠，通常比較不容易被擋）；以 YouTube Studio 顯示的串流網址為準\n4. 確認電腦日期、時間、時區正確；關閉 VPN／Proxy\n5. **改用手機熱點測試**：熱點可以、場地網路不行 → 就是場地網路限制\n6. 洽詢場地或學校**網管**，請他們開放 YouTube 直播（需要的網域與連接埠）、關閉限速或提供有線網路孔\n## 預防\n- **活動前就到現場測試一次**（不是活動當天才測）：網速、推流、登入頁\n- 優先申請**有線網路孔**與穩定的上傳頻寬\n- 準備**備援網路**：手機熱點或行動路由器，並事先確認流量；約 8 Mbps 的直播**每小時約用 3.6 GB**\n- 把網管與負責人的聯絡方式寫在流程表上"
   },
   {
    "heading": "常見問題",
    "body": "- **YouTube 顯示「沒有資料」**：串流金鑰貼錯、OBS 沒有按開始串流、網路被擋（請看上一段〈網路與網域連線問題〉）\n- **OBS 提示「編碼器過載」**：降低解析度或 FPS，或改用硬體編碼器\n- **掉幀很多**：網路不夠快或不穩，降低位元率、改網路線、關掉電腦其他上傳或下載\n- **擷取卡畫面全黑**：其他軟體占用、HDMI 訊號沒送出、OBS 來源選錯裝置、解析度／FPS 與攝影機不符\n- **聲音太小或有雜音**：先調輸入音量（Gain），再用噪音抑制／雜訊閘濾鏡\n- **聲音與畫面不同步**：調整音訊同步偏移\n- **直播被禁音或下架**：使用了有版權的音樂，請改用無版權音樂"
   }
  ]
 },
 {
  "id": "g_live",
  "title": "直播／轉播現場流程",
  "category": "直播轉播",
  "summary": "社內直播流程：攝影機 → OBS → YouTube。從事前準備、現場架設、直播中監控到收工。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "基本介紹",
    "body": "![直播／轉播系統圖](/guide-img/live-system.svg)\n## 直播在做什麼\n攝影機的畫面進入電腦的 **OBS**（可先經過導播機切換），聲音由混音器處理，OBS 再透過網路推送到 **YouTube**。同時要有**備援錄影**，萬一斷線還有檔案可以用。\n- **直播**：從現場把畫面即時送到網路\n- **轉播**：把活動現場畫面即時送給另一個地點或平台\n- 原則：**每個環節都要有人看或聽**（畫面、聲音、網路、錄影）\n> 相關教學：OBS 與 YouTube 的設定請看〈OBS 直播到 YouTube：設定與操作〉；畫面切換與口令請看〈導播機與導播工作流程〉；聲音請看〈音訊與 EQ〉；線材請看〈線材與接頭完整指南〉。"
   },
   {
    "heading": "事前準備",
    "body": "## 前一天\n- 清點器材：攝影機、電池（充飽＋備用）、記憶卡、線材（**多帶一條備用**）、腳架、導播機、電腦\n- 在 YouTube Studio 建立直播間（可排程），測試標題、封面、可見度；**頻道要先啟用直播功能（首次可能要等最長 24 小時）**\n- **串流金鑰（Stream Key）是機密**，不要貼在群組或截圖外流；OBS 與電腦要先設定好並測試\n## 當天提早到場\n- 網路：**優先用網路線**，不要只靠 Wi-Fi。上傳速度建議是直播碼率的 2 倍以上（1080p 約 4.5–9 Mbps → 上傳至少 15–20 Mbps）\n- 先用手機熱點當備援網路\n- 先完整測試一次：畫面、聲音、網路、錄影\n- 場地網路若有防火牆或需要登入，**提早聯絡網管**；詳細排查請看〈OBS 直播到 YouTube：設定與操作〉的「網路與網域連線問題」"
   },
   {
    "heading": "直播規格參考",
    "body": "- **解析度／影格率**：1080p／30fps（多數活動夠用）；網路不穩可降到 720p\n- **位元率模式**：CBR；**關鍵影格間隔 2 秒**（YouTube 建議，不要超過 4 秒）\n- **視訊位元率**：請依 YouTube 官方「直播編碼器設定」頁面的最新建議值（解析度與影格率越高，建議位元率越高）；網路上傳速度要**明顯高於**位元率（建議至少 2 倍）\n- **音訊**：AAC、立體聲、約 128 kbps\n- **延遲**：YouTube 直播有數秒到數十秒的延遲（依延遲設定），與現場互動（抽獎、連線）要預留時間\n> 實際設定步驟請看〈OBS 直播到 YouTube：設定與操作〉。"
   },
   {
    "heading": "現場架設順序",
    "body": "1. 架好腳架與攝影機，並把線材固定在地上（貼膠帶，避免絆倒）\n2. **先接好所有線**（攝影機 → 導播機 → 電腦、麥克風 → 混音器；插拔注意事項請看〈線材與接頭完整指南〉）\n3. 再開電源。建議順序：**攝影機／混音器 → 導播機 → 推流電腦 → 喇叭（最後開）**\n4. 確認每個輸入都有畫面、解析度與影格率一致\n5. 調好音量，戴耳機監聽\n6. 先在 OBS 按「開始串流」，等 YouTube Studio 顯示**串流狀況良好**、預覽畫面正常，再按「開始直播」\n> 喇叭**最後開、最先關**，可以避免開關機時的「啵」聲或爆音。"
   },
   {
    "heading": "直播中",
    "body": "- 固定分工：**導播**（切畫面）、**音控**（聲音）、**攝影**、**推流／網路監控**，有人看聊天室更好\n- 隨時看：畫面有沒有黑畫面、聲音有沒有爆音或消失、推流狀態有沒有掉幀\n## 突然出狀況怎麼辦\n- **畫面黑掉**：先看是哪一路輸入，檢查線材、攝影機電量與是否進入休眠\n- **沒聲音**：先看混音器是否被靜音、麥克風電量、線有沒有鬆\n- **網路斷線**：切換到備援網路（手機熱點），平台通常會自動重連\n> 發生狀況時，先切到安全畫面（例如全景或片頭畫面）爭取時間，再處理問題。"
   },
   {
    "heading": "收工",
    "body": "1. 先在 YouTube 按「**結束直播**」，再回 OBS **停止串流與錄製**（確認檔案有存好）\n2. 關機順序與開機**相反**：喇叭 → 電腦 → 導播機 → 攝影機／混音器\n3. 拆線時握住接頭，捲好後依類型收進箱子\n4. 清點器材與電池，有問題立刻回報\n5. 備份錄影檔案到安全的地方再清空記憶卡"
   },
   {
    "heading": "注意事項",
    "body": "> 播放音樂前請確認是否有版權問題，避免直播被下架或禁音。\n- 拍到觀眾或路人，請事先公告或告知\n- 不要在直播畫面中露出個資、密碼與串流金鑰"
   }
  ]
 },
 {
  "id": "g_trouble",
  "title": "常見問題排除",
  "category": "入門",
  "summary": "遇到狀況先照這裡檢查，大部分問題都能自己解決。解決不了再回報。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "沒有畫面",
    "body": "- 器材有沒有開機？電池有沒有電、記憶卡有沒有放好？\n- 鏡頭蓋有沒有取下？\n- 螢幕或觀景窗是否切換到錯誤的輸出（外接螢幕）\n- 線材是否插緊、有沒有插到「輸出」而不是「輸入」\n- 換一條線、換一個接口試試看（可判斷是線還是機器的問題）\n- 導播機：輸入的解析度、影格率是否一致\n- 接頭髒污或鬆動：請看〈線材與接頭完整指南〉的清潔與插拔方法"
   },
   {
    "heading": "沒有聲音或聲音不對",
    "body": "- 麥克風有沒有開、電池有沒有電、有沒有靜音？\n- 相機／攝影機的音量表有沒有跳動？\n- 混音器：Gain、Fader、靜音鍵、主輸出\n- 電容式麥克風是否需要 48V 幻象電源\n- 有雜音：換線、遠離電器與無線訊號、確認接頭接觸良好\n- 嘯叫：麥克風離喇叭遠一點，降低音量"
   },
   {
    "heading": "無法開機或充電",
    "body": "- 換一顆電池或換插座試試\n- 電池接點是否髒了？用乾布擦拭\n- 充電器指示燈有沒有亮？\n- 低溫下電池可能無法啟動，放在口袋裡暖一下\n- 機器發燙、有異味：**立刻關機、拔電**並回報"
   },
   {
    "heading": "記憶卡錯誤或檔案無法讀取",
    "body": "- 先關機，重新取出再放入\n- 換一張卡、在**相機內格式化**（先確認檔案已備份）\n- 檔案打不開：不要再對這張卡寫入，先回報，有機會用資料救援軟體處理\n- 預防：錄完回放確認、備份兩份"
   },
   {
    "heading": "直播卡頓或斷線",
    "body": "- 先看上傳網速是否足夠、是否有人同時在大量使用網路\n- 降低解析度或碼率（例如 1080p 改 720p）\n- 改用**網路線**，或切換備援網路（手機熱點）\n- 推流電腦 CPU 是否過高？關閉不必要的程式\n- 平台後台是否顯示「串流健康度」警告\n- OBS：看右下角**掉幀**與 **CPU 使用率**；出現「編碼器過載」就降低解析度或 FPS，或改用硬體編碼器\n- 詳細步驟請看〈OBS 直播到 YouTube：設定與操作〉\n- 連不上或一直重連：可能是場地網路封鎖，或需要登入頁；請看〈OBS 直播到 YouTube〉的「網路與網域連線問題」，並先用手機熱點測試"
   },
   {
    "heading": "其他",
    "body": "- 不確定怎麼處理：**先停手，拍照記錄，回報負責人**\n- 器材損壞：說明發生經過，不要自行拆機\n- 常用的小工具：吹球、拭鏡布、備用線材、膠帶、電池、記憶卡"
   }
  ]
 },
 {
  "id": "g_glossary",
  "title": "名詞小辭典",
  "category": "入門",
  "summary": "看不懂的詞在這裡查。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "拍攝與畫面",
    "body": "- **光圈（Aperture / f 值）**：鏡頭進光孔大小，數字越小進光越多\n- **快門（Shutter）**：感光時間，越慢越亮但容易糊\n- **ISO**：感光度，越高越亮但雜訊越多\n- **白平衡（WB）**：讓白色呈現正確顏色的設定\n- **影格率（fps）**：每秒幾張畫面，24 偏電影感、30 一般、60 以上可做慢動作\n- **解析度**：畫面細緻程度，1080p（Full HD）、4K\n- **景深**：畫面前後清楚的範圍，光圈越大景深越淺\n- **焦段（mm）**：決定視角，數字越小越廣角\n- **ND 濾鏡**：減光鏡，讓強光下也能開大光圈\n- **曝光**：畫面整體亮度"
   },
   {
    "heading": "聲音",
    "body": "- **Gain**：輸入音量\n- **Fader（推桿）**：輸出音量\n- **EQ（等化器）**：調整低、中、高頻\n- **XLR**：專業麥克風線接頭\n- **幻象電源（48V）**：供電給電容式麥克風\n- **嘯叫（回授）**：麥克風收到喇叭聲音又放大的尖銳聲\n- **dB（分貝）**：音量單位，錄影時峰值建議 -12 ~ -6 dB\n- **底噪**：背景持續的沙沙聲"
   },
   {
    "heading": "導播與直播",
    "body": "- **導播機（Switcher）**：切換多個攝影機畫面的設備\n- **PGM（Program）**：正在輸出的畫面\n- **PVW（Preview）**：預備要切出的畫面\n- **CUT / MIX / WIPE**：直切／溶接／劃接\n- **Key / DSK**：疊加字幕或 Logo\n- **Tally 燈**：攝影機上的紅燈，代表這台目前在 PGM\n- **Intercom（對講）**：導播與團隊通話系統\n- **推流（Streaming）**：把畫面送到網路平台\n- **串流金鑰（Stream Key）**：識別你的直播間的密碼，要保密\n- **碼率（Bitrate）**：每秒傳輸資料量，越高畫質越好但需要更多網速\n- **延遲（Latency）**：現場與觀眾看到畫面之間的時間差\n- **OBS**：免費的直播與錄影軟體\n- **場景／來源**：OBS 的畫面組合／素材\n- **擷取卡**：把攝影機的 HDMI 畫面送進電腦的裝置\n- **RTMP／RTMPS**：推流到平台使用的傳輸協定（RTMPS 有加密）\n- **編碼器**：把畫面壓縮成可傳輸格式的軟體或硬體（x264、NVENC 等）\n- **掉幀（Dropped frames）**：因網路或電腦負載而沒送出的畫面"
   },
   {
    "heading": "器材與線材",
    "body": "- **公頭／母頭**：有針的是公頭、有孔的是母頭\n- **HDMI／SDI**：影像傳輸規格\n- **快拆板**：鎖在相機底部、卡進雲台的零件\n- **雲台**：腳架上調整相機方向的零件\n- **阻尼**：雲台轉動的阻力\n- **三軸（Pan／Tilt／Roll）**：水平、俯仰、翻滾\n- **平衡（穩定器）**：讓相機重心在軸心上的調整\n- **色溫（K）**：光的冷暖，數字越高越偏冷（藍）\n- **熱靴**：機身上方用來裝麥克風、補光燈的接口\n- **接環（卡口）**：機身與鏡頭相接的規格"
   }
  ]
 },
 {
  "id": "g_lens",
  "title": "鏡頭保養與清潔",
  "category": "相機",
  "summary": "鏡頭怎麼擦、什麼不能做、起霧與霉斑怎麼辦，以及收納防潮。",
  "published": false,
  "order": 0,
  "updatedAt": null,
  "sections": [
   {
    "heading": "先記住幾個觀念",
    "body": "- 鏡頭表面有一層**鍍膜**，擦錯方法比不擦更傷\n- **能吹掉就不要擦，能乾擦就不要用液體**，清潔次數越少越好\n- 小灰塵、小髒點通常不會影響畫質，**不必每次都清**\n- 最好的保養是**預防**：蓋上鏡頭蓋、不用手碰鏡片"
   },
   {
    "heading": "日常預防",
    "body": "- 不用時蓋上**前蓋**；拿下來的鏡頭裝上**前後蓋**\n- 拍攝時裝**遮光罩**，同時能擋碰撞與雨滴\n- 拿鏡頭時握鏡身，**手指不要碰到鏡片**\n- 換鏡頭：**機身朝下、動作要快、避開風沙與水氣**，裝回後蓋\n- **不要讓鏡頭對著太陽**，陽光聚焦可能燒壞感光元件或快門簾\n- 不要放在日曬的車內或高溫處"
   },
   {
    "heading": "清潔步驟",
    "body": "![鏡頭清潔步驟](/guide-img/lens-clean.svg)\n1. **吹球吹灰**：鏡頭朝下，用吹球把灰塵吹掉。不要用嘴吹（口水會噴到鏡片）\n2. **軟毛刷輕掃**：用鏡頭專用的刷子輕掃，不要用力壓\n3. **乾擦**：拭鏡紙或拭鏡布，**從中心往外慢慢畫圈**；髒了就換乾淨的面\n4. **還有指紋、油污才用清潔液**：把清潔液滴在拭鏡紙或布上，**不要直接滴在鏡片上**（液體會從邊緣滲進去）\n> 一次只做到有效的那一步就好，不要每一步都做完。"
   },
   {
    "heading": "不要用這些擦",
    "body": "- 衣服、衛生紙、面紙、濕紙巾（有砂粒或纖維，會刮傷鍍膜）\n- 玻璃清潔劑、一般酒精、洗潔精（可能傷害鍍膜）\n- 用過、沾到油的布或刷子\n- 用力擦或畫「來回直線」，容易把沙粒拖出刮痕\n- 壓縮氣罐：傾斜或搖晃會噴出液體，請用吹球"
   },
   {
    "heading": "機身與感光元件",
    "body": "- 機身後方的**感光元件**很脆弱，**請不要自己擦**\n- 換鏡頭後照片上有固定位置的黑點，可能是感光元件有灰塵：先關機、機身朝下用**吹球**輕吹；還是有就**回報負責人**\n- 螢幕、觀景窗用**拭鏡布**輕擦就好"
   },
   {
    "heading": "常見狀況怎麼處理",
    "body": "- **指紋、油污**：照上面步驟 3、4\n- **水滴**：先用乾布輕輕**吸乾**，不要來回擦\n- **鏡頭起霧**（從冷氣房到室外，或相反）：**不要立刻擦**，放在包包裡讓溫度慢慢接近，約 20～30 分鐘會自然消失\n- **海邊、沙塵**：外殼用微濕的布擦，鏡片依步驟清；有沙進去（轉動卡卡、有沙沙聲）**不要硬轉，回報**\n- **內部有灰塵、霉斑、霧氣**：**不要自己拆**，霉斑會擴散到其他器材，請**回報並與其他器材分開放**"
   },
   {
    "heading": "濾鏡（UV／ND）",
    "body": "- 清潔方法與鏡頭相同\n- 轉下來之前先確認鏡頭蓋與手是乾淨的\n- 卡住轉不開**不要硬扭**（可能讓濾鏡破裂），請回報\n- 濾鏡刮傷或破裂要換，繼續使用會影響畫質並可能傷到鏡頭"
   },
   {
    "heading": "收納與防潮",
    "body": "- 放進**防潮箱**或附乾燥劑的箱子，濕度大約 **40～50%** 為佳\n- 乾燥劑要定期更換，防潮箱要確認有通電\n- 蓋好前後蓋再收；不要把鏡頭疊壓在其他器材下\n- 長時間沒用的鏡頭，**偶爾轉動變焦環與對焦環**，避免卡住\n- 淋雨或潮濕後**先擦乾外殼**，再放進防潮箱"
   },
   {
    "heading": "借出與歸還時檢查",
    "body": "- 前後蓋、遮光罩是否齊全\n- 鏡片有沒有**指紋、刮痕、霉斑、霧氣**\n- 變焦環、對焦環轉起來是否順、有沒有沙沙聲\n- AF／MF 開關、防手震開關是否正常\n- 濾鏡有沒有破裂\n- 發現異常**拍照並回報**，不確定算不算異常也要說"
   }
  ]
 }
];
  return {enabled:true,title:'器材教學',intro:'器材的基本介紹、使用方式與維護保養。',categories:['入門','相機','攝影機','腳架','穩定器','燈光','線材','音訊','導播機','直播轉播','其他'],articles:arts,seedRev:7,seedIds:arts.map(a=>a.id)};
}
const DEFAULT_FEEDBACK_SETTINGS={enabled:true,btnLabel:'意見回饋',title:'意見回饋',intro:'使用上遇到問題、或有想要的功能，都歡迎告訴我們，幫助系統越來越好用！',categories:['功能建議','發現問題','使用體驗','其他'],askContact:true};
function getFeedbackSettings(){return {...DEFAULT_FEEDBACK_SETTINGS,...(db.feedbackSettings||{})};}
// ── 借用端「使用說明」：後台可編輯；沒存過就用預設。只存在 db.siteHelp 這個獨立欄位，不影響其他資料 ──
const DEFAULT_SITE_HELP={enabled:true,showHint:true,tabLabel:'❓ 使用說明',title:'第一次使用？跟著做就對了',
  intro:'不用註冊帳號，填資料就能申請借器材。看不懂的地方，隨時可以回來看這一頁。',
  steps:[
    {id:'h1',icon:'🚀',title:'這個網站可以做什麼',hidden:false,body:'- **申請借用**：選好器材、時間後送出申請。\n- **查詢借用紀錄**：看自己的申請有沒有通過、現在借了什麼、什麼時候要還。\n- **查器材的借用時段**：想借的器材那天有沒有被別人借走。\n不用註冊或登入，只要資料填對就可以使用。'},
    {id:'h2',icon:'📝',title:'步驟 1｜填寫借用人資訊',hidden:false,body:'姓名、系級、學號、電話、Gmail **全部都要填**。\n- 系級範例：行銷三乙\n- Gmail 會用來收審核結果通知，請填你平常會看的信箱。\n- 之後查詢借用紀錄要用「姓名＋學號＋電話」驗證，請記得你填的內容。\n- 如果你是社員，輸入姓名時畫面會顯示你的身分與任務場次。'},
    {id:'h3',icon:'🗂',title:'步驟 2｜選擇借用類別',hidden:false,body:'依用途選一個類別：\n- **{personal}**：自己的作品或練習。\n- **{event}**：社團成果發表會等活動的拍攝。\n- **{task}**：社內交辦的任務，需要填「任務名稱」，也可以加共同拍攝成員。\n選到不同類別時，畫面會出現對應的欄位和提醒，照著填就可以。\n小提醒：完成 {redeem} 場{task}可兌換 1 次{personal}資格，場次會持續累積。'},
    {id:'h4',icon:'⏰',title:'步驟 3｜先填時間，再選器材',hidden:false,body:'**一定要先填借出和歸還的日期時間**，下面的器材清單才會顯示「那個時段」能不能借。\n- 綠點＝可借，其他顏色代表使用中、維修中等。\n- 點器材旁邊的 **📅時段**，可以看到那件器材已經被借走的時段。\n- 時段有衝突時還是可以送出，會由管理員決定要不要核准。'},
    {id:'h5',icon:'🎒',title:'步驟 4｜選擇器材',hidden:false,body:'- 用上方的搜尋欄或分類標籤快速找到器材。\n- 按 **＋ / －** 調整數量，選好的會出現在下方的「已選器材」。\n- **相機搭配鏡頭**：選了相機後，可以在「已選器材」裡指定要搭配哪支鏡頭，清單只會列出卡口相容的鏡頭。\n- **記憶卡**：可以指定要借哪一張卡號。\n- 有特別需求（要備用電池、想多借腳架）可以寫在備註。'},
    {id:'h6',icon:'✅',title:'步驟 5｜送出申請',hidden:false,body:'確認資料和器材都沒問題後，按畫面下方的 **「送出借用申請」**。\n- 送出後狀態是 **審核中**，管理員核准後會用 Email 通知你。\n- 送出成功會自動帶你到「查詢借用紀錄」。\n- 如果有欄位沒填完整，畫面會用紅字告訴你哪裡要補。'},
    {id:'h7',icon:'🔍',title:'查詢我的借用紀錄',hidden:false,body:'點上方的 **「查詢借用紀錄」**，輸入姓名、學號、電話驗證後就能看到你所有的申請。狀態的意思：\n- **審核中**：管理員還沒處理。\n- **尚未借出**：已通過，還沒到借出時間。\n- **借用中**：器材目前在你手上。\n- **部分歸還**：有些器材已經還了，還有沒還的。\n- **逾期未還**：超過預計歸還時間還沒還，請盡快處理。\n- **已歸還**：全部都還了。\n- **未通過**：這次申請沒有通過，有疑問請找管理員。'},
    {id:'h8',icon:'📅',title:'查詢器材被借的時段',hidden:false,body:'在「查詢借用紀錄」頁面往下看，有一個 **查詢器材借用時段** 的區塊，輸入器材名稱就能看到它哪些時段已經有人借了，方便你挑一個空檔再申請。'},
    {id:'h10',icon:'📱',title:'加到手機主畫面（像 App 一樣用）',hidden:false,body:'不用每次都去找網址，加到主畫面後點一下圖示就能開。\n- **Android（Chrome）**：點右上角選單 → 「安裝應用程式」或「加到主畫面」；也可以在這一頁按「📲 安裝到手機主畫面」（有出現才有）。\n- **iPhone（Safari）**：點下方的「分享」按鈕 → 「加入主畫面」。\n- 安裝後打開的畫面和網站一樣，資料也是即時的。'},
    {id:'h9',icon:'💬',title:'遇到問題怎麼辦',hidden:false,body:'- 畫面右下角的 **「意見回饋」** 可以告訴我們遇到的問題或想要的功能。\n- 申請相關的疑問（為什麼沒通過、要改時間等），請直接聯絡社團幹部或管理員。'}
  ]};
function cleanSiteHelp(b){
  b=b&&typeof b==='object'?b:{};
  const steps=(Array.isArray(b.steps)?b.steps:[]).slice(0,30).map((s,i)=>({
    id:String(s&&s.id||('h'+Date.now().toString(36)+i)).replace(/[^\w-]/g,'').slice(0,24)||('h'+i),
    icon:String(s&&s.icon||'').trim().slice(0,4),
    title:String(s&&s.title||'').trim().slice(0,40),
    body:String(s&&s.body||'').slice(0,2000),
    hidden:!!(s&&s.hidden)
  })).filter(s=>s.title||s.body);
  return{enabled:b.enabled!==false,showHint:b.showHint!==false,
    tabLabel:String(b.tabLabel||'').trim().slice(0,12)||DEFAULT_SITE_HELP.tabLabel,
    title:String(b.title||'').trim().slice(0,40)||DEFAULT_SITE_HELP.title,
    intro:String(b.intro||'').trim().slice(0,300),steps};
}

// ── 操作紀錄：管理員的每一次「變更」都記一筆（時間、做了什麼、IP、裝置）。因為共用同一個帳號，只能追到裝置，追不到人。──
const AUDIT_MAX=2000;
const AUDIT_STATE_LABEL={members:'社員資料',equipment:'器材資料',emailSettings:'Email 設定',placeholders:'表單提示文字',locations:'存放位置',catOrder:'器材分類順序',uiPrefs:'介面偏好'};
const AUDIT_RULES=[
  ['PUT',/^\/api\/admin\/state\/[^/]+$/,null],
  ['POST',/^\/api\/admin\/records\/[^/]+\/approve$/,'核准借用申請'],
  ['POST',/^\/api\/admin\/records\/[^/]+\/reject$/,'駁回借用申請'],
  ['POST',/^\/api\/admin\/records\/[^/]+\/return$/,'登記歸還'],
  ['POST',/^\/api\/admin\/records\/[^/]+\/return-item$/,'登記單項歸還'],
  ['PATCH',/^\/api\/admin\/records\/[^/]+\/cards$/,'指派記憶卡'],
  ['PATCH',/^\/api\/admin\/records\/[^/]+\/equipment$/,'修改借用紀錄的器材'],
  ['PUT',/^\/api\/admin\/records\/[^/]+$/,'編輯借用紀錄'],
  ['DELETE',/^\/api\/admin\/records\/[^/]+$/,'刪除借用紀錄'],
  ['POST',/^\/api\/admin\/records-order$/,'調整借用紀錄順序'],
  ['POST',/^\/api\/admin\/password$/,'修改管理員密碼'],
  ['POST',/^\/api\/admin\/locations\/rename$/,'重新命名存放位置'],
  ['POST',/^\/api\/admin\/locations\/delete$/,'刪除存放位置'],
  ['POST',/^\/api\/admin\/equipment-types(\/rename)?$/,'新增／重新命名器材分類'],
  ['DELETE',/^\/api\/admin\/equipment-types\//,'刪除器材分類'],
  ['POST',/^\/api\/admin\/categories(-order)?$/,'新增／排序借用類別'],
  ['PUT',/^\/api\/admin\/categories\//,'修改借用類別'],
  ['DELETE',/^\/api\/admin\/categories\//,'刪除借用類別'],
  ['POST',/^\/api\/admin\/members$/,'新增社員'],
  ['POST',/^\/api\/admin\/members\/import$/,'匯入社員'],
  ['PUT',/^\/api\/admin\/members\/[^/]+$/,'編輯社員'],
  ['DELETE',/^\/api\/admin\/members\/[^/]+$/,'刪除社員'],
  ['POST',/^\/api\/admin\/members\/[^/]+\/(semester|log-reason|officer|task-count|redeemed|redeem)$/,'修改社員狀態／場次'],
  ['POST',/^\/api\/admin\/(redeem-threshold|backfill-redeem|redeem-audit|quick-mark)$/,'兌換／場次相關操作'],
  ['POST',/^\/api\/admin\/semesters\//,'學期操作'],
  ['POST',/^\/api\/admin\/guide\//,'編輯器材教學'],
  ['DELETE',/^\/api\/admin\/guide\//,'刪除教學文章'],
  ['POST',/^\/api\/admin\/feedback\//,'處理回饋'],
  ['DELETE',/^\/api\/admin\/feedback\//,'刪除回饋'],
  ['PUT',/^\/api\/admin\/feedback-settings$/,'修改回饋設定'],
  ['PUT',/^\/api\/admin\/site-help$/,'修改借用端使用說明'],
  ['POST',/^\/api\/admin\/site-help\/reset$/,'還原借用端使用說明'],
  ['PUT',/^\/api\/admin\/bundles$/,'修改借用套組'],
  ['POST',/^\/api\/admin\/bundles\/restore$/,'還原借用套組到上次儲存前'],
  ['POST',/^\/api\/admin\/import-legacy$/,'匯入舊資料'],
];
function auditIp(req){return String(req.headers['x-forwarded-for']||(req.socket&&req.socket.remoteAddress)||'').split(',')[0].trim().slice(0,45);}
function auditDevice(req){
  const ua=String(req.headers['user-agent']||'');
  const os=/iPhone|iPad/.test(ua)?'iPhone/iPad':/Android/.test(ua)?'Android':/Windows/.test(ua)?'Windows':/Mac OS X|Macintosh/.test(ua)?'Mac':/Linux/.test(ua)?'Linux':'其他';
  const br=/Edg\//.test(ua)?'Edge':/Chrome\//.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':/Firefox\//.test(ua)?'Firefox':'瀏覽器';
  return os+' '+br;
}
function auditPush(req,label,detail){
  if(!Array.isArray(db.auditLog))db.auditLog=[];
  const e={id:'a'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),t:new Date().toISOString(),ip:auditIp(req),dev:auditDevice(req),label:String(label).slice(0,60),detail:String(detail||'').slice(0,300)};
  db.auditLog.push(e);
  if(db.auditLog.length>AUDIT_MAX)db.auditLog.splice(0,db.auditLog.length-AUDIT_MAX);
  return e;
}
// 在管理員「變更」請求執行前先記一筆（讓該請求自己的 writeDB 一併存檔）；若最後失敗（4xx/5xx）就移除。
function auditBegin(req,res,m,p){
  if(m==='GET'||!p.startsWith('/api/admin/'))return;
  if(p==='/api/admin/login'||p==='/api/admin/logout'||p==='/api/admin/check'||p.startsWith('/api/admin/forgot')||p.startsWith('/api/admin/verify-reset')||p.startsWith('/api/admin/reset-password'))return;
  if(!isAdmin(req))return;
  const rule=AUDIT_RULES.find(([mm,re])=>mm===m&&re.test(p));
  if(!rule)return;
  let label=rule[2],detail='';
  const seg=p.split('/');
  if(!label){const k=decodeURIComponent(seg[4]||'');if(k==='uiPrefs')return;label='修改'+(AUDIT_STATE_LABEL[k]||k);}
  if(/^\/api\/admin\/records\/[^/]+/.test(p)){
    const r=(db.records||[]).find(x=>x.id===seg[4]);
    if(r)detail=`${r.name||''}（${(r.equipment||[]).map(e=>e.name+'×'+e.qty).join('、').slice(0,120)}）`;
  }else if(/^\/api\/admin\/members\/[^/]+/.test(p)&&seg[4]!=='import'){
    const mm=(db.members||[]).find(x=>x.id===seg[4]);if(mm)detail=mm.name||'';
  }
  const e=auditPush(req,label,detail);
  req._audit=e;
  res.on('finish',()=>{
    if(res.statusCode>=400&&Array.isArray(db.auditLog)){const i=db.auditLog.indexOf(e);if(i>=0)db.auditLog.splice(i,1);}
  });
}
function auditDiff(key,oldV,newV){
  try{
    if(Array.isArray(oldV)&&Array.isArray(newV)&&newV.every(x=>x&&typeof x==='object')&&oldV.every(x=>x&&typeof x==='object')){
      const nm=x=>String(x.name||x.id||'?');
      const om=new Map(oldV.map(x=>[x.id,x])),nmap=new Map(newV.map(x=>[x.id,x]));
      const added=newV.filter(x=>!om.has(x.id)).map(nm),removed=oldV.filter(x=>!nmap.has(x.id)).map(nm);
      const changed=newV.filter(x=>om.has(x.id)&&JSON.stringify(om.get(x.id))!==JSON.stringify(x)).map(nm);
      const parts=[];
      if(added.length)parts.push('新增 '+added.slice(0,5).join('、')+(added.length>5?`…等${added.length}筆`:''));
      if(removed.length)parts.push('刪除 '+removed.slice(0,5).join('、')+(removed.length>5?`…等${removed.length}筆`:''));
      if(changed.length)parts.push('修改 '+changed.slice(0,5).join('、')+(changed.length>5?`…等${changed.length}筆`:''));
      return parts.join('；')||'內容沒有變動';
    }
  }catch{}
  return '';
}

// ── 借用套組（一鍵加入一整組器材）：只存在 db.bundles，後台編輯；不會動到器材本身 ──
function cleanBundles(v){
  return (Array.isArray(v)?v:[]).slice(0,30).map((b,i)=>({
    id:String(b&&b.id||('b'+Date.now().toString(36)+i)).replace(/[^\w-]/g,'').slice(0,24)||('b'+i),
    name:String(b&&b.name||'').trim().slice(0,20),
    icon:String(b&&b.icon||'').trim().slice(0,4),
    desc:String(b&&b.desc||'').trim().slice(0,80),
    note:String(b&&b.note||'').trim().slice(0,200),
    hidden:!!(b&&b.hidden),
    officerOnly:!!(b&&b.officerOnly),
    semester:String(b&&b.semester||'').replace(/[^\w-]/g,'').slice(0,40),
    items:(Array.isArray(b&&b.items)?b.items:[]).slice(0,40).map(it=>({id:String(it&&it.id||'').slice(0,64),qty:Math.max(1,Math.min(99,parseInt(it&&it.qty)||1)),optional:!!(it&&it.optional)})).filter(it=>it.id),
    cats:(Array.isArray(b&&b.cats)?b.cats:[]).map(c=>String(c).slice(0,40)).filter(Boolean).slice(0,12),
    pairs:(Array.isArray(b&&b.pairs)?b.pairs:[]).slice(0,40).map(pr=>({cam:String(pr&&pr.cam||'').slice(0,64),lens:String(pr&&pr.lens||'').slice(0,64)})).filter(pr=>pr.cam&&pr.lens)
  })).filter(b=>b.name);
}
// 社員的個人套組（伺服器版）：以「姓名＋學號＋電話」為鍵，每人最多 12 組；只存器材清單，不含其他個資。
function myBKey(name,sid,phone){return name+'|'+sid+'|'+phone;}
function cleanMyBundles(v){return cleanBundles(v).slice(0,12).map(b=>({id:b.id,name:b.name,icon:b.icon||'⭐',desc:'',items:b.items.map(it=>({id:it.id,qty:it.qty})),pairs:b.pairs,cats:b.cats,mine:true}));}
function myBundlesOf(name,sid,phone){const m=db.myBundles||{};return Array.isArray(m[myBKey(name,sid,phone)])?m[myBKey(name,sid,phone)]:[];}
function memberKnown(name,sid,phone){return !!(db.members.find(x=>x.name===name&&x.sid===sid&&x.phone===phone)||(db.records||[]).some(r=>r.name===name&&r.sid===sid&&r.phone===phone));}
function bundleVisible(b){return !b.hidden&&b.items.length&&(!b.semester||b.semester===db.currentSemester);}
function getSiteHelp(){return db.siteHelp?cleanSiteHelp(db.siteHelp):JSON.parse(JSON.stringify(DEFAULT_SITE_HELP));}

const _fbHits=new Map();
function initialDB(){
  return {version:4,password:makePw(process.env.ADMIN_PASSWORD||'admin123'),
    records:[],feedback:[],guide:defaultGuide(),semesters:[{id:"s1",name:"初始學期（既有資料）",startedAt:null}],currentSemester:"s1",members:[],equipment:DEFAULT_EQ,
    emailSettings:DEFAULT_EMAIL,placeholders:DEFAULT_PH,
    locations:DEFAULT_LOCATIONS,catOrder:DEFAULT_CAT_ORDER,eqTypes:[...DEFAULT_CAT_ORDER],
    categories:DEFAULT_CATEGORIES,
    resetTokens:{}};
}

function failClosed(reason, detail){
  console.error('='.repeat(64));
  console.error('FATAL: data.json missing / data persistence error');
  console.error(`Reason: ${reason}`);
  if(detail) console.error(String(detail));
  console.error(`Expected file: ${DB_FILE}`);
  console.error('Refusing to start with an empty or corrupted database — this');
  console.error('protects existing production data from being silently reset.');
  console.error('If this is genuinely a brand-new environment with no prior data,');
  console.error('set ALLOW_INITIAL_DB=true and restart to create a fresh database.');
  console.error('If data.json is corrupted, a backup may exist at data.json.bak —');
  console.error('inspect and restore it manually before restarting.');
  console.error('='.repeat(64));
  process.exit(1);
}

function readDB(){
  if(!fs.existsSync(DB_FILE)){
    if(!ALLOW_INITIAL_DB) return failClosed('data.json does not exist and ALLOW_INITIAL_DB is not set to true');
    console.log(`[readDB] No existing data.json found. ALLOW_INITIAL_DB=true — creating a fresh database at ${DB_FILE}`);
    const d=initialDB();
    writeDB(d);
    return d;
  }

  let raw;
  try{
    raw=fs.readFileSync(DB_FILE,'utf8');
  }catch(e){
    return failClosed('failed to read data.json (permissions or I/O error)', e);
  }

  let d;
  try{
    d=JSON.parse(raw);
  }catch(e){
    return failClosed('failed to parse data.json as JSON (file may be corrupted or truncated)', e);
  }

  try{
    // Non-destructive migrations: ONLY fill in fields that are genuinely absent
    // (undefined). Never treat an admin's intentionally-set falsy value (0, '',
    // false, an emptied array/object) as "missing" and overwrite it with a default —
    // that would silently discard real configuration the admin already saved.
    if(!d.locations) d.locations=DEFAULT_LOCATIONS;
    if(!d.catOrder)  d.catOrder=DEFAULT_CAT_ORDER;
    // Selectable equipment types (器材分類). Only created when absent; later renames keep it in sync.
    if(!d.eqTypes) d.eqTypes=[...new Set([...DEFAULT_CAT_ORDER,...d.catOrder,...(d.equipment||[]).map(e=>e.type).filter(Boolean)])];
    if(!d.categories||!d.categories.length) d.categories=DEFAULT_CATEGORIES;
    if(!d.placeholders) d.placeholders=DEFAULT_PH;
    // Fill only placeholder keys that don't exist yet; never overwrite admin-edited text.
    Object.keys(DEFAULT_PH).forEach(k=>{ if(d.placeholders[k]===undefined) d.placeholders[k]=DEFAULT_PH[k]; });
    if(!d.emailSettings) d.emailSettings=DEFAULT_EMAIL;
    if(d.emailSettings.adminEmail===undefined) d.emailSettings.adminEmail='';
    if(d.emailSettings.notifySubject===undefined) d.emailSettings.notifySubject=DEFAULT_EMAIL.notifySubject;
    if(d.emailSettings.notifyBody===undefined) d.emailSettings.notifyBody=DEFAULT_EMAIL.notifyBody;
    if(d.emailSettings.notifyTemplateId===undefined) d.emailSettings.notifyTemplateId='';
    if(d.emailSettings.resetTemplateId===undefined) d.emailSettings.resetTemplateId='';
    if(d.emailSettings.approveTemplateId===undefined) d.emailSettings.approveTemplateId='';
    if(!d.resetTokens) d.resetTokens={};
    if(!Array.isArray(d.feedback)) d.feedback=[];
    if(!Array.isArray(d.auditLog)) d.auditLog=[];
    if(!d.myBundles||typeof d.myBundles!=='object'||Array.isArray(d.myBundles)) d.myBundles={};
    if(!d.guide) d.guide=defaultGuide();   // 只在不存在時建立；預設的範本文章為「草稿」，不會公開
    else if((d.guide.seedRev||1)<7){
      // 範本升級：只新增「從未提供過、也沒被刪除過」的範本；未編輯過（updatedAt 為空）的舊範本才會被更新成附圖版本。
      const fresh=defaultGuide();const had=new Set(d.guide.seedIds||['g_cam','g_cam2','g_switcher','g_light','g_cable']);
      fresh.articles.forEach(sa=>{
        const ex=(d.guide.articles||[]).find(x=>x.id===sa.id);
        if(ex){if(!ex.updatedAt){ex.sections=sa.sections;ex.summary=sa.summary;ex.title=sa.title;ex.category=sa.category;}}
        else if(!had.has(sa.id)){d.guide.articles=[...(d.guide.articles||[]),{...sa,order:sa.order<0?sa.order:(d.guide.articles||[]).length+1}];}
      });
      d.guide.categories=[...(d.guide.categories||[]),...fresh.categories.filter(c=>!(d.guide.categories||[]).includes(c))];
      d.guide.seedIds=fresh.articles.map(x=>x.id);d.guide.seedRev=7;
      // 合併：g_connector 併入 g_cable、g_director 併入 g_switcher。
      // 只有「合併後的那篇你沒改過」才會刪除被併入的舊文章；你改過的不動，兩篇都保留。
      [['g_cable','g_connector'],['g_switcher','g_director']].forEach(([main,old])=>{
        const m=(d.guide.articles||[]).find(x=>x.id===main),o=(d.guide.articles||[]).find(x=>x.id===old);
        if(m&&o&&!m.updatedAt&&!o.updatedAt)d.guide.articles=d.guide.articles.filter(x=>x.id!==old);
      });
    }
    // 學期：只在欄位不存在時建立；既有紀錄/社員一律歸到「第一個學期」，不刪、不改任何其他資料。
    if(!d.semesters||!d.semesters.length) d.semesters=[{id:'s1',name:'初始學期（既有資料）',startedAt:null}];
    if(!d.currentSemester) d.currentSemester=d.semesters[d.semesters.length-1].id;
    const _firstSem=d.semesters[0].id;
    if(d.members) d.members=d.members.map(m=>m.semesters===undefined?{...m,semesters:[_firstSem]}:m);
    if(d.records) d.records=d.records.map(r=>r.semester===undefined?{...r,semester:_firstSem}:r);
    // Migrate equipment: add usableQty, cards, keep cardNumbers for compatibility.
    // migrateEquipment() itself only fills genuinely-missing sub-fields (see its own
    // null/undefined check for usableQty — 0 is preserved as a valid, intentional value).
    if(d.equipment) d.equipment=d.equipment.map(migrateEquipment);
    // Migrate members: isOfficer defaults to false only when the field is absent —
    // spread order (...m last) means an existing true/false value always wins.
    if(d.members) d.members=d.members.map(m=>({isOfficer:false,...m}));
    // Migrate records: same absent-field-only pattern.
    if(d.records) d.records=d.records.map(r=>({
      returnedItems:[],collabs:[],taskName:'',...r,
      equipment:(r.equipment||[]).map(e=>({assignedCards:[],...e}))
    }));
  }catch(e){
    return failClosed('migration step threw an unexpected error while processing data.json', e);
  }

  // Safe startup diagnostic — counts only, never PII (no names/phone/email/sid).
  console.log(`[readDB] DATA_FILE=${DB_FILE}`);
  console.log(`[readDB] records=${(d.records||[]).length} members=${(d.members||[]).length} equipment=${(d.equipment||[]).length}`);
  return d;
}

function writeDB(d){
  const tmp=DB_FILE+'.tmp';
  const bak=DB_FILE+'.bak';
  // Back up the current file before it gets overwritten. If the backup itself
  // fails, abort the write entirely rather than risk losing the only good copy —
  // the existing data.json is left completely untouched in that case.
  if(fs.existsSync(DB_FILE)){
    try{
      fs.copyFileSync(DB_FILE,bak);
    }catch(e){
      console.error('='.repeat(64));
      console.error('ERROR: failed to create data.json.bak before writing — aborting this write.');
      console.error('The existing data.json has NOT been modified.');
      console.error(String(e));
      console.error('='.repeat(64));
      throw e;
    }
  }
  fs.writeFileSync(tmp,JSON.stringify(d,null,2),'utf8');
  fs.renameSync(tmp,DB_FILE); // atomic — data.json is only ever replaced in one step
}

// Number of 社內任務 sessions needed for 1 redeem (admin-configurable, default 3).
function getThreshold(){const n=parseInt(db&&db.redeemThreshold,10);return(n>=1&&n<=99)?n:3;}
// A reviewed-and-approved 個人借用 (practice borrow) uses up one redeem credit (redeemedCount +1);
// deleting that record — or changing its category away from 個人借用 — gives the credit back.
// rec.redeemCounted/redeemMemberId make this exactly reversible and never double-count.
// Officers are counted the same as everyone else.
// 紀錄 → 社員：學號、姓名、電話各算一分，取分數最高且唯一的那位。
// 例如紀錄的學號屬於 A、姓名卻是 B（B 的電話也吻合）→ 判給 B；若分數打平（無法確定）就回傳 null，不亂猜。
// ── 相機 × 鏡頭 配對：依「卡口」判斷相容性 ──
// 器材可設定 role（camera 相機／lens 鏡頭／空白＝不參與）、mount（卡口，例：Sony E）、altMounts（相機另可裝的卡口，如轉接環）。
// role 沒設定時，依分類名稱含「相機」「鏡頭」自動判斷。
function eqRole(e){
  if(e.role!==undefined&&e.role!==null)return e.role;
  const t=e.type||'';
  if(/相機|機身|camera/i.test(t))return'camera';
  if(/鏡頭|lens/i.test(t))return'lens';
  return'';
}
function _nm(s){return String(s||'').trim().toLowerCase().replace(/\s+/g,'');}
// 2＝確定相容、1＝卡口未標示（請自行確認）、0＝不相容
function lensFit(cam,lens){
  const lm=_nm(lens.mount),cm=_nm(cam.mount);
  if(!lm||!cm)return 1;
  if(lm===cm)return 2;
  if((cam.altMounts||[]).some(a=>_nm(a)===lm))return 2;
  return 0;
}
function memberCandidates(rec){
  const sid=String(rec.sid||'').trim(),name=String(rec.name||'').trim(),phone=String(rec.phone||'').trim();
  const out=[];
  for(const x of db.members){
    let sc=0;
    if(sid&&String(x.sid||'').trim()===sid)sc++;
    if(name&&String(x.name||'').trim()===name)sc++;
    if(phone&&String(x.phone||'').trim()===phone)sc++;
    if(sc>0)out.push({m:x,sc});
  }
  return out.sort((a,b)=>b.sc-a.sc);
}
function findMemberForRecord(rec){
  const c=memberCandidates(rec);
  if(!c.length)return null;
  if(c.length>1&&c[0].sc===c[1].sc)return null;
  return c[0].m;
}
// 幹部是否計入「已兌換」：由管理員在社員管理頁切換（uiPrefs.redeemCountOfficers），預設計入。
function memberCountsForRedeem(mem){return !!mem&&(!mem.isOfficer||!(db.uiPrefs&&db.uiPrefs.redeemCountOfficers===false));}
function creditRedeem(rec){
  if(!rec||rec.isQuickMark||rec.cat!=='personal'||rec.redeemCounted)return;
  const mem=findMemberForRecord(rec);
  if(!mem||!memberCountsForRedeem(mem))return;
  mem.redeemedCount=(mem.redeemedCount||0)+1;
  rec.redeemCounted=true;rec.redeemMemberId=mem.id;
}
function refundRedeem(rec){
  if(!rec||!rec.redeemCounted)return;
  const mem=db.members.find(x=>x.id===rec.redeemMemberId);
  if(mem)mem.redeemedCount=Math.max(0,(mem.redeemedCount||0)-1);
  rec.redeemCounted=false;delete rec.redeemMemberId;
}
function redeemAvailable(mem){const T=getThreshold();return Math.max(0,Math.floor((mem.taskCount||0)/T)-(mem.redeemedCount||0));}
function ensureEqTypes(){ if(!db.eqTypes) db.eqTypes=[...new Set([...DEFAULT_CAT_ORDER,...(db.catOrder||[]),...(db.equipment||[]).map(e=>e.type).filter(Boolean)])]; }
let db=readDB();

// ── Sessions ──
const sessions=new Map();
function cleanupSessions(){const now=Date.now();for(const[k,v]of sessions)if(v<now)sessions.delete(k);}
setInterval(cleanupSessions,30*60*1000).unref();

function parseCookies(req){
  const out={};
  (req.headers.cookie||'').split(';').forEach(x=>{
    const i=x.indexOf('=');if(i>0)out[x.slice(0,i).trim()]=decodeURIComponent(x.slice(i+1).trim());
  });
  return out;
}
function isAdmin(req){const t=parseCookies(req).sid;return!!(t&&sessions.get(t)>Date.now());}
function setSession(res){
  const token=crypto.randomBytes(32).toString('hex');
  sessions.set(token,Date.now()+SESSION_TTL);
  const secure=process.env.NODE_ENV==='production'?'; Secure':'';
  res.setHeader('Set-Cookie',`sid=${token}; HttpOnly; Path=/; SameSite=Lax${secure}`);
}
function clearSession(req,res){
  const t=parseCookies(req).sid;if(t)sessions.delete(t);
  const secure=process.env.NODE_ENV==='production'?'; Secure':'';
  res.setHeader('Set-Cookie',`sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`);
}

function json(res,status,obj){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(obj));
}
function bodyJSON(req){
  return new Promise((resolve,reject)=>{
    let s='';
    req.on('data',c=>{s+=c;if(s.length>4e6)req.destroy();});
    req.on('end',()=>{try{resolve(s?JSON.parse(s):{});}catch(e){reject(e);}});
    req.on('error',reject);
  });
}

// ── Public records (strip private contact info) ──
function publicRecords(){
  return db.records.map(r=>({
    id:r.id,start:r.start,end:r.end,
    equipment:(r.equipment||[]).map(e=>({id:e.id,qty:e.qty,name:e.name,assignedCards:e.assignedCards||[]})),
    status:r.status,returnedItems:r.returnedItems||[],
    cat:r.cat,createdAt:r.createdAt,taskName:r.taskName||''
  }));
}

// ── Officer check (name + sid + phone all match) ──
function checkOfficer(name,sid,phone){
  const m=db.members.find(x=>x.name===name&&x.sid===sid&&x.phone===phone);
  return !!(m&&m.isOfficer);
}
function effectiveAllow(cat,isOfficer){
  if(isOfficer&&cat==='personal')return'task';
  return cat;
}

// ── getOccupied: qty in use for eqId in time window ──
// Returns every valid "returned" key for one equipment line item.
// - Items with NO assigned cards keep the exact original single-key scheme
//   (`${id}__${qty}`) — fully backward compatible with every existing record.
// - Items WITH assigned cards get one key PER CARD (`${id}__card__${cardNumber}`),
//   allowing each physical card to be returned independently, plus (rare edge case)
//   one extra key for any portion of qty that was left "不指定"/unassigned.
function itemReturnKeys(item){
  const cards=(item.assignedCards||[]).filter(Boolean);
  if(cards.length===0)return [`${item.id}__${item.qty}`];
  const keys=cards.map(cn=>`${item.id}__card__${cn}`);
  const unassignedQty=item.qty-cards.length;
  if(unassignedQty>0)keys.push(`${item.id}__unassigned__${unassignedQty}`);
  return keys;
}
// Is this one item's entire quantity returned? Recognizes the legacy whole-item key
// (so records marked returned before this feature existed still read correctly) OR
// every per-card/unassigned key for the item being present.
function isItemFullyReturned(item,returnedItems){
  const legacyKey=`${item.id}__${item.qty}`;
  if(returnedItems.includes(legacyKey))return true;
  return itemReturnKeys(item).every(k=>returnedItems.includes(k));
}

function getOccupied(eqId,start,end,excludeId){
  const s=start?new Date(start):null,e=end?new Date(end):null;
  return db.records.filter(r=>{
    if(r.id===excludeId)return false;
    if(r.status==='pending'||r.status==='done'||r.status==='rejected')return false;
    const item=(r.equipment||[]).find(x=>x.id===eqId);
    if(!item)return false;
    if(isItemFullyReturned(item,r.returnedItems||[]))return false;
    if(s&&e){const rs=new Date(r.start),re=new Date(r.end);if(!(rs<e&&re>s))return false;}
    return true;
  }).reduce((sum,r)=>{
    const item=(r.equipment||[]).find(x=>x.id===eqId);
    if(!item)return sum;
    const returned=r.returnedItems||[];
    const cards=(item.assignedCards||[]).filter(Boolean);
    if(cards.length===0)return sum+item.qty; // no cards: whole-item tracking, unchanged
    // Card item: only count cards that have NOT been individually returned yet, plus
    // any still-outstanding unassigned portion of qty.
    const outstandingCards=cards.filter(cn=>!returned.includes(`${item.id}__card__${cn}`)).length;
    const unassignedQty=Math.max(0,item.qty-cards.length);
    const unassignedReturned=unassignedQty>0&&returned.includes(`${item.id}__unassigned__${unassignedQty}`);
    return sum+outstandingCards+(unassignedReturned?0:unassignedQty);
  },0);
}

// ── getBusyCards: cards in use for eqId in time window ──
function getBusyCards(eqId,start,end,excludeId){
  const s=start?new Date(start):null;
  const e=end?new Date(end):null;
  const busy=new Set();
  db.records.forEach(r=>{
    if(r.id===excludeId)return;
    if(r.status==='done'||r.status==='pending'||r.status==='rejected')return;
    const item=(r.equipment||[]).find(x=>x.id===eqId);
    if(!item)return;
    if(s&&e){const rs=new Date(r.start),re=new Date(r.end);if(!(rs<e&&re>s))return;}
    const returned=r.returnedItems||[];
    const legacyKey=`${item.id}__${item.qty}`;
    const wholeItemReturned=returned.includes(legacyKey);
    (item.assignedCards||[]).forEach(c=>{
      if(!c)return;
      // A card is free as soon as EITHER the legacy whole-item key is present (old
      // data, pre-dating per-card return) OR that specific card was individually
      // returned — other cards from the same borrow can still be busy.
      if(wholeItemReturned||returned.includes(`${item.id}__card__${c}`))return;
      busy.add(c);
    });
  });
  return busy;
}

// ── Validate cards for a borrow item ──
// Memory cards are independent physical assets: borrowing qty N of a memory-card
// equipment REQUIRES exactly N specific, valid card numbers — "unspecified" is not
// a valid final state. requestedCards should be the raw array (same length as qty);
// empty slots are treated as missing and reported as errors.
// "Unspecified" is a legitimate, permanent final state for a memory-card slot —
// a member may submit with zero cards chosen, and an admin may later fill in some
// or all of them. Whatever IS specified (0 to qty cards) is fully validated; only
// the total count is capped at qty (cannot exceed what was actually borrowed).
function validateCards(eq,requestedCards,qty,start,end,excludeId){
  const errors=[];
  if(!eq||(eq.cards||[]).length===0) return errors; // not a memory-card item — nothing to validate
  const nonEmpty=(requestedCards||[]).filter(Boolean);
  if(nonEmpty.length>qty){
    errors.push(`指定卡號數量（${nonEmpty.length}）超過借用數量（${qty}）`);
  }
  const cardMap=new Map((eq.cards||[]).map(c=>[c.number,c]));
  for(const cn of nonEmpty){
    const card=cardMap.get(cn);
    if(!card){errors.push(`卡號 ${cn} 不存在`);continue;}
    if(card.status!=='available'){errors.push(`卡號 ${cn} 狀態為${card.status}，不可借用`);}
  }
  // Duplicates within this same borrow item
  const unique=new Set(nonEmpty);
  if(unique.size!==nonEmpty.length)errors.push('同一筆借用中卡號不可重複選擇');
  // Time conflict with other active records
  const busy=getBusyCards(eq.id,start,end,excludeId);
  const conflicts=nonEmpty.filter(c=>busy.has(c));
  if(conflicts.length)errors.push(`卡號 ${conflicts.join('、')} 此時段已被借用`);
  return errors;
}

// Whole-array card-consistency check, used to guard the generic bulk endpoint
// (PUT /api/admin/state/records) so it can never be used to bypass the same
// card rules enforced by the dedicated record-editing endpoints. Returns the
// first error message found, or null if the proposed array is internally consistent.
function validateRecordsArray(recordsArr){
  if(!Array.isArray(recordsArr)) return '資料格式錯誤';
  // Per-item structural checks: existence, status, no duplicate within the same item,
  // and count never exceeding qty. "Unspecified" cards are always allowed.
  for(const r of recordsArr){
    for(const item of (r.equipment||[])){
      const eq=db.equipment.find(e=>e.id===item.id);
      if(!eq||(eq.cards||[]).length===0) continue;
      const cards=(item.assignedCards||[]).filter(Boolean);
      if(cards.length>item.qty) return `${eq.name} 指定卡號數量（${cards.length}）超過借用數量（${item.qty}）`;
      if(new Set(cards).size!==cards.length) return `${eq.name} 同一筆借用中卡號不可重複選擇`;
      const cardMap=new Map((eq.cards||[]).map(c=>[c.number,c]));
      for(const cn of cards){
        const card=cardMap.get(cn);
        if(!card) return `${eq.name} 卡號 ${cn} 不存在`;
        if(card.status!=='available') return `${eq.name} 卡號 ${cn} 狀態為${card.status}，不可借用`;
      }
    }
  }
  // Cross-record time-window conflict check. For EACH record's own card assignment
  // (regardless of that record's own status — a still-pending request's chosen card
  // still must not collide with someone else's active booking), check for overlap
  // against every OTHER record that is currently active (not pending/done, and not
  // already fully returned for that item) — mirrors getBusyCards()'s exclude-self,
  // ignore-pending/done semantics used by the dedicated single-record endpoints.
  for(const r of recordsArr){
    for(const item of (r.equipment||[])){
      const eq=db.equipment.find(e=>e.id===item.id);
      if(!eq||(eq.cards||[]).length===0) continue;
      const cards=(item.assignedCards||[]).filter(Boolean);
      if(!cards.length) continue;
      for(const other of recordsArr){
        if(other.id===r.id) continue;
        if(other.status==='pending'||other.status==='done'||other.status==='rejected') continue;
        const otherItem=(other.equipment||[]).find(x=>x.id===item.id);
        if(!otherItem) continue;
        if(isItemFullyReturned(otherItem,other.returnedItems||[])) continue;
        const otherReturned=other.returnedItems||[];
        const otherCards=(otherItem.assignedCards||[]).filter(Boolean)
          .filter(cn=>!otherReturned.includes(`${otherItem.id}__card__${cn}`));
        const overlap=cards.filter(c=>otherCards.includes(c));
        if(!overlap.length) continue;
        const rs=new Date(r.start),re=new Date(r.end),os=new Date(other.start),oe=new Date(other.end);
        if(rs<oe&&re>os) return `${eq.name} 卡號 ${overlap.join('、')} 與其他借用時段衝突`;
      }
    }
  }
  return null;
}

// ── EmailJS notification via HTTP to EmailJS REST API ──
// We call EmailJS REST API directly from server to send admin notification
function sendEmailJSRaw(settings,templateParams,templateId){
  const tid=templateId||settings.templateId;
  // Validate against the template actually being used, not just the base "approval" templateId —
  // this way notify/reset emails work even if they use their own dedicated template.
  if(!settings.serviceId||!tid||!settings.pubKey) return;
  const payload=JSON.stringify({
    service_id:settings.serviceId,
    template_id:tid,
    user_id:settings.pubKey,
    template_params:templateParams
  });
  try{
    const https=require('https');
    const opts={hostname:'api.emailjs.com',path:'/api/v1.0/email/send',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(payload),'origin':'http://localhost'}};
    const req2=https.request(opts,res2=>{
      let body='';res2.on('data',d=>body+=d);
      res2.on('end',()=>{if(res2.statusCode>=400)console.error('EmailJS error:',res2.statusCode,body);});
    });
    req2.on('error',e=>console.error('EmailJS request error:',e));
    req2.write(payload);req2.end();
  }catch(e){console.error('sendEmailJS error:',e);}
}

function sendAdminNotify(rec){
  const s=db.emailSettings||{};
  if(!s.serviceId||!s.pubKey||!s.adminEmail) return;
  const eqLines=(rec.equipment||[]).map(e=>{
    const cards=(e.assignedCards||[]).filter(Boolean);
    return e.name+' ×'+e.qty+(cards.length?' ['+cards.join(',')+']':'');
  }).join('\n');
  const body=(s.notifyBody||DEFAULT_EMAIL.notifyBody)
    .replace(/{{to_name}}/g,rec.name)
    .replace(/{{dept}}/g,rec.dept||'')
    .replace(/{{sid}}/g,rec.sid||'')
    .replace(/{{phone}}/g,rec.phone||'')
    .replace(/{{email}}/g,rec.email||'')
    .replace(/{{taskName}}/g,rec.taskName||'（無）')
    .replace(/{{borrow_start}}/g,rec.start||'')
    .replace(/{{borrow_end}}/g,rec.end||'')
    .replace(/{{borrow_items}}/g,eqLines);
  sendEmailJSRaw(s,{
    to_email:s.adminEmail,
    to_name:'管理員',
    subject:s.notifySubject||DEFAULT_EMAIL.notifySubject,
    message:body,
    borrow_items:eqLines,
    borrow_start:rec.start||'',
    borrow_end:rec.end||''
  },s.notifyTemplateId||s.templateId);
}

// Derive the public base URL for links sent in emails (password reset, etc).
// Priority: explicit APP_URL env var > request's forwarded/host headers.
// Never falls back to localhost — if genuinely undeterminable, uses a relative-safe placeholder.
function getBaseUrl(req){
  if(process.env.APP_URL) return process.env.APP_URL.replace(/\/$/,'');
  const proto=(req.headers['x-forwarded-proto']||'').split(',')[0].trim()
    || (req.socket&&req.socket.encrypted?'https':'http');
  const host=(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();
  if(host) return `${proto}://${host}`;
  // Last resort: relative path (browsers will resolve it against the current origin when clicked from webmail preview it may not work, but this only triggers if the request truly carries no Host header, which practically never happens)
  return '';
}

const server=http.createServer(async(req,res)=>{
  try{
    const u=new URL(req.url,'http://localhost');
    const p=u.pathname,m=req.method;
    auditBegin(req,res,m,p);

    // ── Static ──
    if(m==='GET'&&(p==='/'||p==='/index.html'))return fs.createReadStream(path.join(ROOT,'index.html')).pipe(res);
    if(m==='GET'&&(p==='/guide'||p==='/guide.html'))return fs.createReadStream(path.join(ROOT,'guide.html')).pipe(res);
    if(m==='GET'&&p==='/admin')return fs.createReadStream(path.join(ROOT,'admin.html')).pipe(res);
    if(m==='GET'&&p==='/manifest.webmanifest'){res.writeHead(200,{'Content-Type':'application/manifest+json; charset=utf-8','Cache-Control':'no-cache'});return fs.createReadStream(path.join(ROOT,'pwa','manifest.webmanifest')).pipe(res);}
    if(m==='GET'&&p==='/admin.webmanifest'){res.writeHead(200,{'Content-Type':'application/manifest+json; charset=utf-8','Cache-Control':'no-cache'});return fs.createReadStream(path.join(ROOT,'pwa','admin.webmanifest')).pipe(res);}
    if(m==='GET'&&p==='/sw.js'){res.writeHead(200,{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'no-cache','Service-Worker-Allowed':'/'});return fs.createReadStream(path.join(ROOT,'pwa','sw.js')).pipe(res);}
    if(m==='GET'&&p==='/api/health')return json(res,200,{ok:true,records:db.records.length,members:db.members.length,equipment:db.equipment.length});

    // ── Public placeholders ──
    if(m==='GET'&&p==='/api/public-placeholders'){
      const def=DEFAULT_PH,ph=db.placeholders||{};
      const out={};
      Object.keys(def).forEach(k=>{out[k]=(ph[k]!==undefined&&ph[k]!==null)?ph[k]:def[k];});
      return json(res,200,out);
    }

    // ── Public state ──
    // NOTE: does NOT expose officer names/sid/phone. Officer status is checked
    // per-person via POST /api/member/check-officer so anonymous visitors can
    // never harvest the full officer roster's personal data.
    if(m==='GET'&&p==='/api/public-state'){
      return json(res,200,{
        equipment:db.equipment,
        records:publicRecords(),
        placeholders:db.placeholders,
        locations:db.locations,
        catOrder:db.catOrder,
        // Server-side filtered: adminOnly categories are never sent to anonymous
        // visitors at all — this is not just hidden by the UI, it genuinely never
        // leaves the server for a non-admin request.
        categories:(db.categories||[]).filter(c=>!c.adminOnly),
        redeemThreshold:getThreshold()
      });
    }

    // ── Public: category list only (same adminOnly filtering as /api/public-state) ──
    if(m==='GET'&&p==='/api/categories'){
      return json(res,200,{categories:(db.categories||[]).filter(c=>!c.adminOnly)});
    }

    // ── Public: 器材教學（只送出「已發佈」的文章）──
    if(m==='GET'&&p==='/api/guide'){
      const g=db.guide||{};
      if(g.enabled===false)return json(res,200,{enabled:false});
      return json(res,200,{enabled:true,title:g.title,intro:g.intro,categories:g.categories||[],display:cleanGuideDisplay(g.display),
        articles:(g.articles||[]).filter(a=>a.published).sort((a,b)=>(a.pinned?0:1)-(b.pinned?0:1)||(a.order||0)-(b.order||0)).map(a=>({id:a.id,title:a.title,category:a.category,summary:a.summary,icon:a.icon||'',pinned:!!a.pinned,openDefault:!!a.openDefault,sections:(a.sections||[]).filter(x=>!x.hidden),updatedAt:a.updatedAt}))});
    }


    // ── Public: 借用端使用說明（只送出沒被隱藏的步驟）──
    if(m==='GET'&&p==='/api/site-help'){
      const h=getSiteHelp();
      if(!h.enabled)return json(res,200,{enabled:false});
      return json(res,200,{enabled:true,showHint:h.showHint,tabLabel:h.tabLabel,title:h.title,intro:h.intro,steps:h.steps.filter(s=>!s.hidden)});
    }
    // ── Admin: 使用說明編輯（只動 db.siteHelp 這一個欄位）──
    if(m==='GET'&&p==='/api/admin/site-help'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      return json(res,200,{help:getSiteHelp(),custom:!!db.siteHelp});
    }
    if(m==='PUT'&&p==='/api/admin/site-help'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=(await bodyJSON(req)).value;
      if(!b||typeof b!=='object'||Array.isArray(b))return json(res,400,{error:'格式錯誤'});
      db.siteHelp=cleanSiteHelp(b);
      writeDB(db);
      return json(res,200,{ok:true,help:db.siteHelp});
    }
    if(m==='POST'&&p==='/api/admin/site-help/reset'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      delete db.siteHelp;
      writeDB(db);
      return json(res,200,{ok:true,help:getSiteHelp()});
    }


    // ── Public: 借用套組（不含被隱藏的）──
    if(m==='GET'&&p==='/api/bundles'){
      return json(res,200,{bundles:cleanBundles(db.bundles).filter(b=>bundleVisible(b)&&!b.officerOnly)});
    }
    // ── Admin: 借用套組編輯（只動 db.bundles）──
    if(m==='GET'&&p==='/api/admin/bundles'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      return json(res,200,{bundles:cleanBundles(db.bundles),hasPrev:Array.isArray(db.bundlesPrev),prevAt:db.bundlesPrevAt||null});
    }
    if(m==='PUT'&&p==='/api/admin/bundles'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=(await bodyJSON(req)).value;
      if(!Array.isArray(b))return json(res,400,{error:'格式錯誤'});
      const nb=cleanBundles(b);
      // 內容真的有變才留一份「儲存前」的版本，供誤刪時還原（只保留上一版）
      if(JSON.stringify(nb)!==JSON.stringify(cleanBundles(db.bundles))){db.bundlesPrev=cleanBundles(db.bundles);db.bundlesPrevAt=new Date().toISOString();}
      db.bundles=nb;
      writeDB(db);
      return json(res,200,{ok:true,bundles:db.bundles,hasPrev:Array.isArray(db.bundlesPrev),prevAt:db.bundlesPrevAt||null});
    }
    // 還原到上一次儲存前（再按一次可以換回來）
    if(m==='POST'&&p==='/api/admin/bundles/restore'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      if(!Array.isArray(db.bundlesPrev))return json(res,400,{error:'沒有可還原的版本'});
      const cur=cleanBundles(db.bundles);
      db.bundles=cleanBundles(db.bundlesPrev);db.bundlesPrev=cur;db.bundlesPrevAt=new Date().toISOString();
      writeDB(db);
      return json(res,200,{ok:true,bundles:db.bundles,hasPrev:true,prevAt:db.bundlesPrevAt});
    }
    // ── Admin: 操作紀錄（只能看，不能刪）──
    if(m==='GET'&&p==='/api/admin/audit'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const lim=Math.max(1,Math.min(500,parseInt(u.searchParams.get('limit'))||200));
      const all=(db.auditLog||[]);
      return json(res,200,{total:all.length,max:AUDIT_MAX,items:all.slice(-lim).reverse()});
    }
    // ── Member: 申請人自己取消「審核中」的申請（需姓名＋學號＋電話都符合）──
    if(m==='POST'&&p==='/api/member/bundles'){
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim(),sid=String(b.sid||'').trim(),phone=String(b.phone||'').trim();
      if(!name||!sid||!phone||!memberKnown(name,sid,phone))return json(res,404,{error:'身分驗證失敗'});
      if(Array.isArray(b.bundles)){
        if(!db.myBundles||typeof db.myBundles!=='object')db.myBundles={};
        const key=myBKey(name,sid,phone),list=cleanMyBundles(b.bundles);
        if(list.length){
          if(!db.myBundles[key]&&Object.keys(db.myBundles).length>=3000)return json(res,400,{error:'已達儲存上限'});
          db.myBundles[key]=list;
        }else delete db.myBundles[key];
        writeDB(db);
      }
      return json(res,200,{ok:true,bundles:myBundlesOf(name,sid,phone)});
    }
    if(m==='POST'&&p==='/api/member/cancel'){
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim(),sid=String(b.sid||'').trim(),phone=String(b.phone||'').trim(),id=String(b.id||'');
      const rec=(db.records||[]).find(r=>r.id===id);
      if(!rec||rec.name!==name||rec.sid!==sid||rec.phone!==phone)return json(res,404,{error:'找不到這筆申請'});
      if(rec.status!=='pending')return json(res,400,{error:'這筆申請已經處理過，無法自行取消，請聯絡管理員'});
      refundRedeem(rec);
      // 共同拍攝成員在「送出」時就先被 +1 場次，取消時一併扣回（與編輯紀錄移除共同成員的規則相同，最低 0）。
      if(rec.cat==='task')(rec.collabs||[]).forEach(c=>{const cm=db.members.find(x=>x.name===c.name||(c.sid&&x.sid===c.sid));if(cm)cm.taskCount=Math.max(0,(cm.taskCount||0)-1);});
      rec.status='rejected';rec.rejectedAt=new Date().toISOString();rec.cancelledByUser=true;rec.cancelledAt=rec.rejectedAt;
      auditPush(req,'申請人自行取消申請',`${rec.name}（${(rec.equipment||[]).map(e=>e.name+'×'+e.qty).join('、').slice(0,120)}）`);
      writeDB(db);
      return json(res,200,{ok:true});
    }

    // ── Public: 意見回饋設定與送出 ──
    if(m==='GET'&&p==='/api/feedback-config')return json(res,200,getFeedbackSettings());
    if(m==='POST'&&p==='/api/feedback'){
      const fs_=getFeedbackSettings();
      if(!fs_.enabled)return json(res,403,{error:'目前未開放回饋'});
      const b=await bodyJSON(req);
      if(b.website)return json(res,200,{ok:true}); // 防機器人欄位：有填就靜默略過
      const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',')[0].trim();
      const now=Date.now();
      const hits=(_fbHits.get(ip)||[]).filter(t=>now-t<10*60*1000);
      if(hits.length>=5)return json(res,429,{error:'送出太頻繁，請稍後再試'});
      const message=String(b.message||'').trim();
      if(message.length<3)return json(res,400,{error:'請至少輸入 3 個字'});
      if(message.length>2000)return json(res,400,{error:'內容太長（上限 2000 字）'});
      if((db.feedback||[]).length>=5000)return json(res,400,{error:'回饋已達上限，請聯絡管理員'});
      hits.push(now);_fbHits.set(ip,hits);
      const cats=fs_.categories||[];
      const item={id:'f'+now+'_'+Math.floor(Math.random()*1000),createdAt:new Date().toISOString(),
        category:cats.includes(b.category)?b.category:String(b.category||'').slice(0,20),
        message,name:String(b.name||'').trim().slice(0,40),contact:String(b.contact||'').trim().slice(0,80),
        status:'new',note:''};
      db.feedback=[...(db.feedback||[]),item];
      writeDB(db);
      return json(res,200,{ok:true});
    }

    // ── Officer-only: name suggestions for collaborator rows ──
    // Caller must prove officer status (exact name+sid+phone). Returns at most 8 members whose
    // name starts with / contains the query, and ONLY {name,sid} — never phone/email/dept.
    if(m==='POST'&&p==='/api/member/officer-collab-suggest'){
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim(),sid=String(b.sid||'').trim(),phone=String(b.phone||'').trim();
      const q=String(b.q||'').trim();
      if(!name||!sid||!phone||!q||!checkOfficer(name,sid,phone))return json(res,200,{ok:true,list:[]});
      const list=(db.members||[]).filter(x=>x.name&&x.name.includes(q)).slice(0,8).map(x=>({name:x.name,sid:x.sid||''}));
      return json(res,200,{ok:true,list});
    }

    // ── Public: check if a specific person (by exact name+sid+phone match) is an officer ──
    // Returns ONLY a boolean — never the officer roster, never any member's stored data.
    if(m==='POST'&&p==='/api/member/check-officer'){
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim(),sid=String(b.sid||'').trim(),phone=String(b.phone||'').trim();
      if(!name||!sid||!phone)return json(res,200,{ok:true,isOfficer:false});
      return json(res,200,{ok:true,isOfficer:checkOfficer(name,sid,phone)});
    }

    // ── Admin login ──
    if(m==='POST'&&p==='/api/admin/login'){
      const b=await bodyJSON(req);
      if(!verifyPw(String(b.password||''),db.password)){auditPush(req,'登入失敗','密碼錯誤');return json(res,401,{error:'密碼錯誤'});}
      auditPush(req,'管理員登入','');writeDB(db);
      setSession(res);return json(res,200,{ok:true});
    }

    // ── Admin logout ──
    if(m==='POST'&&p==='/api/admin/logout'){clearSession(req,res);return json(res,200,{ok:true});}

    // ── Admin check session ──
    if(m==='GET'&&p==='/api/admin/check')return json(res,200,{ok:isAdmin(req)});

    // ── Forgot password: request reset ──
    if(m==='POST'&&p==='/api/admin/forgot-password'){
      const b=await bodyJSON(req);
      const email=String(b.email||'').trim();
      // Always return success to avoid info leakage
      const adminEmail=(db.emailSettings||{}).adminEmail||'';
      if(email&&email===adminEmail&&db.emailSettings.serviceId&&db.emailSettings.pubKey){
        const token=crypto.randomBytes(32).toString('hex');
        const expires=Date.now()+1000*60*30; // 30 min
        if(!db.resetTokens)db.resetTokens={};
        db.resetTokens[token]={expires,used:false};
        writeDB(db);
        const base=getBaseUrl(req);
        const resetUrl=(base?base:'')+'/admin?reset='+token;
        sendEmailJSRaw(db.emailSettings,{
          to_email:email,to_name:'管理員',
          subject:'【器材借用】密碼重設',
          message:`請點擊以下連結重設密碼（30分鐘內有效，使用一次後失效）：\n\n${resetUrl}\n\n如果您沒有要求重設密碼，請忽略此封信件。`
        },db.emailSettings.resetTemplateId||db.emailSettings.templateId);
      }
      return json(res,200,{ok:true,message:'如果信箱正確，您將收到密碼重設信件。'});
    }

    // ── Forgot password: verify token ──
    if(m==='POST'&&p==='/api/admin/verify-reset-token'){
      const b=await bodyJSON(req);
      const token=String(b.token||'');
      const rec=(db.resetTokens||{})[token];
      if(!rec||rec.used||rec.expires<Date.now())return json(res,400,{error:'連結無效或已過期'});
      return json(res,200,{ok:true});
    }

    // ── Forgot password: do reset ──
    if(m==='POST'&&p==='/api/admin/reset-password'){
      const b=await bodyJSON(req);
      const token=String(b.token||'');
      const newPw=String(b.newPassword||'');
      const rec=(db.resetTokens||{})[token];
      if(!rec||rec.used||rec.expires<Date.now())return json(res,400,{error:'連結無效或已過期'});
      if(newPw.length<4)return json(res,400,{error:'新密碼至少 4 碼'});
      db.password=makePw(newPw);
      db.resetTokens[token].used=true;
      writeDB(db);
      return json(res,200,{ok:true});
    }

    // ── Admin full state ──
    if(m==='GET'&&p==='/api/admin/state'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      ensureEqTypes();
      return json(res,200,{records:db.records,members:db.members,equipment:db.equipment,emailSettings:db.emailSettings,placeholders:db.placeholders,locations:db.locations,catOrder:db.catOrder,categories:db.categories,eqTypes:db.eqTypes,redeemThreshold:getThreshold(),uiPrefs:db.uiPrefs||{},semesters:db.semesters,currentSemester:db.currentSemester});
    }

    // ── Admin bulk update any top-level key ──
    if(m==='PUT'&&p.startsWith('/api/admin/state/')){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const key=decodeURIComponent(p.split('/').pop());
      const b=await bodyJSON(req);
      // 'records' is intentionally NOT in this list. Every record mutation now goes
      // through a dedicated single-id endpoint (PUT/PATCH/POST/DELETE .../records/:id...)
      // which reads and writes exactly one record — never the whole array. This
      // generic bulk endpoint can therefore no longer be used, accidentally or
      // otherwise, to overwrite the entire records collection with a stale copy.
      const allowed=['members','equipment','emailSettings','placeholders','locations','catOrder','uiPrefs'];
      if(key==='uiPrefs'&&(typeof b.value!=='object'||b.value===null||Array.isArray(b.value)))return json(res,400,{error:'格式錯誤'});
      if(!allowed.includes(key))return json(res,400,{error:'不允許的欄位'});
      if(req._audit){req._audit.detail=auditDiff(key,db[key],b.value);if(req._audit.detail==='內容沒有變動'){const i=db.auditLog.indexOf(req._audit);if(i>=0)db.auditLog.splice(i,1);}}
      db[key]=b.value;writeDB(db);return json(res,200,{ok:true});
    }

    // ── Admin: rename an equipment type (器材分類) everywhere in one atomic step ──
    // Updates every equipment item of that type, catOrder and the selectable-type list.
    // 記憶卡 is excluded: its per-card logic is keyed on that exact name.
    if(m==='POST'&&p==='/api/admin/equipment-types/rename'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      ensureEqTypes();
      const b=await bodyJSON(req);
      const from=String(b.from||'').trim(),to=String(b.to||'').trim();
      if(!from||!to)return json(res,400,{error:'請輸入分類名稱'});
      if(to.length>20)return json(res,400,{error:'分類名稱最多 20 字'});
      if(from===to)return json(res,200,{ok:true,unchanged:true,equipment:db.equipment,catOrder:db.catOrder,eqTypes:db.eqTypes});
      if(from==='記憶卡'||to==='記憶卡')return json(res,400,{error:'「記憶卡」分類有逐張卡號管理功能，名稱不可更改，也不可改成此名稱'});
      const types=new Set([...(db.eqTypes||[]),...(db.catOrder||[]),...db.equipment.map(e=>e.type)]);
      if(!types.has(from))return json(res,404,{error:'找不到此分類'});
      if(types.has(to))return json(res,409,{error:`分類「${to}」已存在`});
      db.equipment.forEach(e=>{if(e.type===from)e.type=to;});
      db.catOrder=(db.catOrder||[]).map(t=>t===from?to:t);
      db.eqTypes=(db.eqTypes||[]).map(t=>t===from?to:t);
      if(!db.eqTypes.includes(to))db.eqTypes.push(to);
      writeDB(db);
      return json(res,200,{ok:true,equipment:db.equipment,catOrder:db.catOrder,eqTypes:db.eqTypes});
    }

    // ── Admin: add an equipment type ──
    if(m==='POST'&&p==='/api/admin/equipment-types'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      ensureEqTypes();
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim();
      if(!name)return json(res,400,{error:'請輸入分類名稱'});
      if(name.length>20)return json(res,400,{error:'分類名稱最多 20 字'});
      const types=new Set([...(db.eqTypes||[]),...(db.catOrder||[]),...db.equipment.map(e=>e.type)]);
      if(types.has(name))return json(res,409,{error:`分類「${name}」已存在`});
      if(!db.eqTypes)db.eqTypes=[];
      db.eqTypes.push(name);
      writeDB(db);
      return json(res,200,{ok:true,eqTypes:db.eqTypes});
    }

    // ── Admin: delete an equipment type (blocked while any equipment uses it) ──
    if(m==='DELETE'&&p.startsWith('/api/admin/equipment-types/')){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      ensureEqTypes();
      const name=decodeURIComponent(p.slice('/api/admin/equipment-types/'.length));
      if(name==='記憶卡')return json(res,400,{error:'「記憶卡」為系統內建分類，不可刪除'});
      const using=db.equipment.filter(e=>e.type===name).length;
      if(using>0)return json(res,409,{error:`目前有 ${using} 項器材使用此分類，請先移到其他分類或刪除器材`});
      db.eqTypes=(db.eqTypes||[]).filter(t=>t!==name);
      db.catOrder=(db.catOrder||[]).filter(t=>t!==name);
      writeDB(db);
      return json(res,200,{ok:true,eqTypes:db.eqTypes,catOrder:db.catOrder});
    }

    // ── Admin reorder records (ids only; never adds/removes/edits a record) ──
    // The posted ids are placed, in the posted order, into the slots those same
    // records already occupy in db.records. Unknown ids are ignored and records
    // not mentioned (e.g. hidden by a filter, or created meanwhile) keep their slot.
    if(m==='POST'&&p==='/api/admin/records-order'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      if(!Array.isArray(b.ids))return json(res,400,{error:'ids 格式錯誤'});
      const byId=new Map(db.records.map(r=>[r.id,r]));
      const ids=[...new Set(b.ids.map(String))].filter(id=>byId.has(id));
      const idSet=new Set(ids);
      const slots=[];
      db.records.forEach((r,i)=>{if(idSet.has(r.id))slots.push(i);});
      slots.sort((a,b2)=>a-b2);
      ids.forEach((id,k)=>{db.records[slots[k]]=byId.get(id);});
      writeDB(db);
      return json(res,200,{ok:true,order:db.records.map(r=>r.id)});
    }

    // ── Admin change password ──
    if(m==='POST'&&p==='/api/admin/password'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      if(!verifyPw(String(b.oldPassword||''),db.password))return json(res,400,{error:'目前密碼不正確'});
      if(String(b.newPassword||'').length<4)return json(res,400,{error:'新密碼至少 4 碼'});
      db.password=makePw(String(b.newPassword));writeDB(db);return json(res,200,{ok:true});
    }

    // ── Admin: rename location (sync equipment) ──
    if(m==='POST'&&p==='/api/admin/locations/rename'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const oldName=String(b.oldName||'').trim(),newName=String(b.newName||'').trim();
      if(!oldName||!newName)return json(res,400,{error:'位置名稱不可為空'});
      // Prevent renaming into a name that already exists elsewhere (would create duplicate locations)
      if(newName!==oldName&&db.locations.includes(newName)){
        return json(res,409,{error:`位置「${newName}」已經存在，請使用其他名稱，或直接刪除舊位置改用現有位置。`});
      }
      // Rename in locations array
      const li=db.locations.indexOf(oldName);
      if(li>=0)db.locations[li]=newName;
      // Sync all equipment using this location
      let count=0;
      db.equipment.forEach(e=>{if(e.location===oldName){e.location=newName;count++;}});
      writeDB(db);return json(res,200,{ok:true,syncedEquipment:count});
    }

    // ── Admin: delete location (check equipment first) ──
    if(m==='POST'&&p==='/api/admin/locations/delete'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const locName=String(b.name||'').trim();
      const using=db.equipment.filter(e=>e.location===locName);
      // Hard rule: a location in use can never be deleted, no force-override.
      // Admin must reassign every affected equipment's location first.
      if(using.length>0)return json(res,409,{error:`目前有 ${using.length} 件器材使用此位置，請先重新指定這些器材的位置後再刪除。`,using:using.map(e=>e.name)});
      db.locations=db.locations.filter(l=>l!==locName);
      writeDB(db);return json(res,200,{ok:true});
    }

    // ── Admin: full edit a record ──
    if(m==='PUT'&&p.match(/^\/api\/admin\/records\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const recId=p.split('/')[4];
      const b=await bodyJSON(req);
      const idx=db.records.findIndex(r=>r.id===recId);
      if(idx===-1)return json(res,404,{error:'紀錄不存在'});
      if(!b.name||!b.dept||!b.sid||!b.phone||!b.email)return json(res,400,{error:'借用人資料不完整'});
      if(!b.cat||!(db.categories||[]).some(c=>c.id===b.cat))return json(res,400,{error:'借用類別無效'});
      if(b.cat==='task'&&!String(b.taskName||'').trim())return json(res,400,{error:'社內任務必須填寫任務名稱'});
      if(!b.start||!b.end)return json(res,400,{error:'時間不完整'});
      if(new Date(b.end)<=new Date(b.start))return json(res,400,{error:'歸還時間必須晚於借出時間'});
      if(!Array.isArray(b.equipment)||!b.equipment.length)return json(res,400,{error:'至少需要一項器材'});

      for(const item of b.equipment){
        const eq=db.equipment.find(e=>e.id===item.id);
        if(!eq)return json(res,400,{error:`器材不存在：${item.id}`});
        const qty=Number(item.qty);
        if(!Number.isInteger(qty)||qty<1)return json(res,400,{error:`器材數量無效：${eq.name}`});
        if(qty>eq.qty)return json(res,400,{error:`${eq.name} 數量 ${qty} 超過總數 ${eq.qty}`});
        // usableQty check
        const usableQty=(eq.usableQty??eq.qty);
        const occupied=getOccupied(eq.id,b.start,b.end,recId);
        if(occupied+qty>usableQty)return json(res,400,{error:`${eq.name} 此時段可借上限 ${usableQty}，已借出 ${occupied}，本次需要 ${qty}`});
        // Card validation — mandatory: memory-card items must have exactly `qty` valid cards specified
        if((eq.cards||[]).length>0){
          const errs=validateCards(eq,item.assignedCards||[],qty,b.start,b.end,recId);
          if(errs.length)return json(res,400,{error:`${eq.name}：${errs.join('；')}`});
        }
      }

      const old=db.records[idx];
      const updated={
        ...old,
        name:String(b.name).trim(),dept:String(b.dept).trim(),sid:String(b.sid).trim(),
        phone:String(b.phone).trim(),email:String(b.email).trim(),cat:b.cat,
        taskName:String(b.taskName||'').trim(),start:b.start,end:b.end,
        note:String(b.note||'').trim(),
        collabs:Array.isArray(b.collabs)
          ?b.collabs.map(c=>({name:String((c&&c.name)||'').trim(),sid:String((c&&c.sid)||'').trim()})).filter(c=>c.name)
          :(old.collabs||[]),
        equipment:b.equipment.map(e=>({
          id:e.id,qty:Number(e.qty),
          name:e.name||(db.equipment.find(x=>x.id===e.id)||{name:e.id}).name,
          assignedCards:Array.isArray(e.assignedCards)?e.assignedCards.filter(Boolean):[],
        })),
        returnedItems:(()=>{
          const raw=Array.isArray(b.returnedItems)?b.returnedItems:old.returnedItems||[];
          // Build valid keys via itemReturnKeys() (per-card for memory-card items,
          // legacy whole-item key for everything else) so editing a record's equipment
          // list never silently drops existing per-card return progress.
          const validKeys=new Set();
          (b.equipment||[]).forEach(e=>{
            validKeys.add(`${e.id}__${Number(e.qty)}`); // legacy whole-item key always allowed
            itemReturnKeys({id:e.id,qty:Number(e.qty),assignedCards:e.assignedCards}).forEach(k=>validKeys.add(k));
          });
          return raw.filter(k=>validKeys.has(k));
        })(),
        updatedAt:new Date().toISOString()
      };
      if(updated.returnedItems.length>0){
        const allEq=updated.equipment||[];
        if(allEq.length>0&&allEq.every(e=>isItemFullyReturned(e,updated.returnedItems))){
          updated.status='done';
          if(!updated.returnedAt)updated.returnedAt=new Date().toISOString();
        }else if(updated.status==='done'){updated.status='approved';delete updated.returnedAt;}
      }else if(updated.status==='done'){updated.status='approved';delete updated.returnedAt;}
      db.records[idx]=updated;
      if(updated.status!=='pending'&&updated.status!=='rejected'){ if(updated.cat==='personal')creditRedeem(updated); else refundRedeem(updated); }
      // Keep collaborators' 社內任務 counts consistent with the submit rule (+1 per collaborator on a
      // task record): newly added collaborators get +1, removed ones -1 (never below 0).
      {
        const key=c=>(c.sid?'s:'+c.sid:'n:'+c.name);
        const before=new Map((old.cat==='task'?(old.collabs||[]):[]).map(c=>[key(c),c]));
        const after=new Map((updated.cat==='task'?(updated.collabs||[]):[]).map(c=>[key(c),c]));
        const findMem=c=>db.members.find(x=>x.name===c.name||(c.sid&&x.sid===c.sid));
        for(const [k,c] of after){
          if(before.has(k))continue;
          let cm=findMem(c);
          if(!cm){cm={id:'m'+Date.now()+Math.random(),name:c.name,sid:c.sid||'',dept:'',phone:'',email:'',taskCount:0,isOfficer:false};db.members.push(cm);}
          cm.taskCount=(cm.taskCount||0)+1;
        }
        for(const [k,c] of before){
          if(after.has(k))continue;
          const cm=findMem(c);
          if(cm)cm.taskCount=Math.max(0,(cm.taskCount||0)-1);
        }
      }
      writeDB(db);
      return json(res,200,{ok:true,record:updated,members:db.members,publicRecords:publicRecords()});
    }

    // ── Admin: mark ONE returnable unit (a single memory card, the unassigned remainder, or a
    //    whole non-card item) as returned / not returned. Reversible; only touches this record. ──
    if(m==='POST'&&p.match(/^\/api\/admin\/records\/[^/]+\/return-item$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const recId=p.split('/')[4];
      const b=await bodyJSON(req);
      const rec=db.records.find(r=>r.id===recId);
      if(!rec)return json(res,404,{error:'紀錄不存在'});
      if(rec.status==='pending')return json(res,400,{error:'審核中的紀錄尚未借出，無法設定歸還'});
      const item=(rec.equipment||[]).find(e=>e.id===b.eqId);
      if(!item)return json(res,404,{error:'此紀錄沒有該器材'});
      const keys=itemReturnKeys(item);
      const key=String(b.key||'');
      if(!keys.includes(key))return json(res,400,{error:'歸還項目無效'});
      let ret=Array.isArray(rec.returnedItems)?[...rec.returnedItems]:[];
      // Legacy whole-item key → expand into per-unit keys so one unit can be toggled
      const legacy=`${item.id}__${item.qty}`;
      if(ret.includes(legacy)&&!keys.includes(legacy)){ret=ret.filter(k=>k!==legacy);keys.forEach(k=>{if(!ret.includes(k))ret.push(k);});}
      if(b.returned){if(!ret.includes(key))ret.push(key);}
      else ret=ret.filter(k=>k!==key);
      rec.returnedItems=ret;
      const allEq=rec.equipment||[];
      if(allEq.length&&allEq.every(e=>isItemFullyReturned(e,ret))){
        rec.status='done';if(!rec.returnedAt)rec.returnedAt=new Date().toISOString();
      }else if(rec.status==='done'){rec.status='approved';delete rec.returnedAt;}
      writeDB(db);
      return json(res,200,{ok:true,record:rec});
    }

    // ── Admin: update assigned cards ──
    if(m==='PATCH'&&p.match(/^\/api\/admin\/records\/[^/]+\/cards$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const recId=p.split('/')[4];
      const b=await bodyJSON(req);
      const rec=db.records.find(r=>r.id===recId);
      if(!rec)return json(res,404,{error:'紀錄不存在'});
      const item=(rec.equipment||[]).find(e=>e.id===b.eqId);
      if(!item)return json(res,404,{error:'器材不存在於此紀錄'});
      const eq=db.equipment.find(e=>e.id===b.eqId);
      if(eq&&(eq.cards||[]).length>0){
        // "不指定" is valid — whatever IS specified (0 to item.qty cards) is fully validated
        const errs=validateCards(eq,b.assignedCards||[],item.qty,rec.start,rec.end,recId);
        if(errs.length)return json(res,400,{error:errs.join('；')});
      }
      item.assignedCards=Array.isArray(b.assignedCards)?b.assignedCards.filter(Boolean):[];
      writeDB(db);return json(res,200,{ok:true,record:rec});
    }

    // ── Admin: approve a single record by id (server computes the task-count bump —
    //    never trusts a client-supplied members array) ──
    if(m==='POST'&&p.match(/^\/api\/admin\/records\/[^/]+\/approve$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const recId=p.split('/')[4];
      const rec=db.records.find(r=>r.id===recId);
      if(!rec)return json(res,404,{error:'紀錄不存在'});
      rec.status='approved';delete rec.rejectReason;
      if(rec.cat==='task'){
        const mem=findMemberForRecord(rec);
        if(mem) mem.taskCount=(mem.taskCount||0)+1;
      }
      creditRedeem(rec);
      writeDB(db);
      return json(res,200,{ok:true,record:rec,members:db.members});
    }

    // ── Admin: reject (delete) a single pending record by id ──
    if(m==='POST'&&p.match(/^\/api\/admin\/records\/[^/]+\/reject$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const recId=p.split('/')[4];
      const idx=db.records.findIndex(r=>r.id===recId);
      if(idx===-1)return json(res,404,{error:'紀錄不存在'});
      // 駁回＝標記為「未通過」並保留紀錄（不再佔用器材、不計兌換）；要移除請用刪除。
      const rec=db.records[idx];
      const rb=await bodyJSON(req).catch(()=>({}));
      const reason=String((rb&&rb.reason)||'').trim().slice(0,200);
      refundRedeem(rec);
      rec.status='rejected';rec.rejectedAt=new Date().toISOString();
      if(reason)rec.rejectReason=reason;else delete rec.rejectReason;
      writeDB(db);
      return json(res,200,{ok:true,record:rec,members:db.members});
    }

    // ── Admin: delete a single record by id (any status) ──
    if(m==='DELETE'&&p.match(/^\/api\/admin\/records\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const recId=p.split('/')[4];
      const idx=db.records.findIndex(r=>r.id===recId);
      if(idx===-1)return json(res,404,{error:'紀錄不存在'});
      const removed=db.records.splice(idx,1)[0];
      refundRedeem(removed);
      writeDB(db);
      return json(res,200,{ok:true,deletedId:recId,members:db.members});
    }

    // ── Admin: register full or partial return for a single record by id ──
    // Supports per-card individual return for memory-card items: `returnedKeys` may
    // contain a mix of legacy whole-item keys (non-card equipment) and per-card keys
    // (`${eqId}__card__${cardNumber}`), each validated via itemReturnKeys().
    if(m==='POST'&&p.match(/^\/api\/admin\/records\/[^/]+\/return$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const recId=p.split('/')[4];
      const b=await bodyJSON(req);
      const rec=db.records.find(r=>r.id===recId);
      if(!rec)return json(res,404,{error:'紀錄不存在'});
      const allEq=rec.equipment||[];
      if(b.all){
        rec.returnedItems=allEq.flatMap(e=>itemReturnKeys(e));
        rec.status='done';
        rec.returnedAt=new Date().toISOString();
      }else{
        const validKeys=new Set(allEq.flatMap(e=>itemReturnKeys(e)));
        const addKeys=(Array.isArray(b.returnedKeys)?b.returnedKeys:[]).filter(k=>validKeys.has(k));
        if(!addKeys.length)return json(res,400,{error:'請至少勾選一項尚未歸還的器材'});
        rec.returnedItems=[...new Set([...(rec.returnedItems||[]),...addKeys])];
        if(allEq.length>0&&allEq.every(e=>isItemFullyReturned(e,rec.returnedItems))){
          rec.status='done';
          if(!rec.returnedAt) rec.returnedAt=new Date().toISOString();
        }
      }
      if(b.note!==undefined) rec.returnNote=String(b.note||'').trim();
      writeDB(db);
      return json(res,200,{ok:true,record:rec});
    }

    // ── Admin: replace the equipment list of a single record by id (used by the
    //    "修改借用器材" add/remove-item modal). Re-validates qty/usableQty/cards the
    //    same way the full-edit endpoint does, and rebuilds returnedItems to only
    //    keep keys that still match the new equipment set. ──
    if(m==='PATCH'&&p.match(/^\/api\/admin\/records\/[^/]+\/equipment$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const recId=p.split('/')[4];
      const b=await bodyJSON(req);
      const rec=db.records.find(r=>r.id===recId);
      if(!rec)return json(res,404,{error:'紀錄不存在'});
      if(!Array.isArray(b.equipment))return json(res,400,{error:'器材清單格式錯誤'});

      for(const item of b.equipment){
        const eq=db.equipment.find(e=>e.id===item.id);
        if(!eq)return json(res,400,{error:`器材不存在：${item.id}`});
        const qty=Number(item.qty);
        if(!Number.isInteger(qty)||qty<1)return json(res,400,{error:`器材數量無效：${eq.name}`});
        if(qty>eq.qty)return json(res,400,{error:`${eq.name} 數量 ${qty} 超過總數 ${eq.qty}`});
        const usableQty=(eq.usableQty??eq.qty);
        const occupied=getOccupied(eq.id,rec.start,rec.end,recId);
        if(occupied+qty>usableQty)return json(res,400,{error:`${eq.name} 此時段可借上限 ${usableQty}，已借出 ${occupied}，本次需要 ${qty}`});
        if((eq.cards||[]).length>0){
          const errs=validateCards(eq,item.assignedCards||[],qty,rec.start,rec.end,recId);
          if(errs.length)return json(res,400,{error:`${eq.name}：${errs.join('；')}`});
        }
      }

      rec.equipment=b.equipment.map(e=>({
        id:e.id,qty:Number(e.qty),
        name:e.name||(db.equipment.find(x=>x.id===e.id)||{name:e.id}).name,
        assignedCards:Array.isArray(e.assignedCards)?e.assignedCards.filter(Boolean):[]
      }));
      // Keep both the legacy whole-item key and every valid per-card key so editing the
      // equipment list never silently drops existing per-card return progress.
      const validKeys=new Set();
      rec.equipment.forEach(e=>{
        validKeys.add(`${e.id}__${e.qty}`);
        itemReturnKeys(e).forEach(k=>validKeys.add(k));
      });
      rec.returnedItems=(rec.returnedItems||[]).filter(k=>validKeys.has(k));
      writeDB(db);
      return json(res,200,{ok:true,record:rec});
    }

    // ── Admin: create a new borrow category ──
    if(m==='POST'&&p==='/api/admin/categories'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim();
      if(!name)return json(res,400,{error:'請輸入類別名稱'});
      if(!db.categories)db.categories=[];
      if(db.categories.find(c=>c.name===name))return json(res,400,{error:'此類別名稱已存在'});
      const color=/^#[0-9a-fA-F]{6}$/.test(b.color||'')?b.color:'#3b82f6';
      const cat={id:'cat_'+Date.now(),name,color,adminOnly:!!b.adminOnly,builtin:false};
      db.categories.push(cat);
      writeDB(db);
      return json(res,200,{ok:true,category:cat});
    }

    // ── Admin: reorder borrow categories (ids only; never adds/removes/edits one) ──
    // Posted ids are placed first in the posted order; any category not mentioned keeps
    // its relative order after them. The member form follows this same order.
    if(m==='POST'&&p==='/api/admin/categories-order'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      if(!Array.isArray(b.ids))return json(res,400,{error:'ids 格式錯誤'});
      const byId=new Map((db.categories||[]).map(c=>[c.id,c]));
      const ids=[...new Set(b.ids.map(String))].filter(id=>byId.has(id));
      const idSet=new Set(ids);
      db.categories=[...ids.map(id=>byId.get(id)),...db.categories.filter(c=>!idSet.has(c.id))];
      writeDB(db);
      return json(res,200,{ok:true,order:db.categories.map(c=>c.id)});
    }

    // ── Admin: edit one borrow category's name/color/adminOnly ──
    if(m==='PUT'&&p.match(/^\/api\/admin\/categories\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const catId=p.split('/')[4];
      const b=await bodyJSON(req);
      const cat=(db.categories||[]).find(c=>c.id===catId);
      if(!cat)return json(res,404,{error:'類別不存在'});
      const name=String(b.name||'').trim();
      if(!name)return json(res,400,{error:'請輸入類別名稱'});
      if(db.categories.find(c=>c.id!==catId&&c.name===name))return json(res,400,{error:'此類別名稱已存在'});
      cat.name=name;
      if(/^#[0-9a-fA-F]{6}$/.test(b.color||''))cat.color=b.color;
      cat.adminOnly=!!b.adminOnly;
      writeDB(db);
      return json(res,200,{ok:true,category:cat});
    }

    // ── Admin: delete one borrow category ──
    // Protected on two fronts: built-in categories (personal/task/event) can never be
    // deleted regardless of usage, because officer-permission mapping and the task-count
    // credit system are hardcoded to those exact ids; and any category still referenced
    // by an existing borrow record is blocked to avoid orphaning historical data.
    if(m==='DELETE'&&p.match(/^\/api\/admin\/categories\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const catId=p.split('/')[4];
      const idx=(db.categories||[]).findIndex(c=>c.id===catId);
      if(idx===-1)return json(res,404,{error:'類別不存在'});
      const cat=db.categories[idx];
      if(cat.builtin)return json(res,400,{error:`「${cat.name}」為系統內建類別，不可刪除`});
      const using=db.records.filter(r=>r.cat===catId);
      if(using.length>0)return json(res,409,{error:`目前有 ${using.length} 筆借用紀錄使用此類別，無法刪除`});
      db.categories.splice(idx,1);
      writeDB(db);
      return json(res,200,{ok:true});
    }

    // ── Admin: create a new member (single-item — never touches other members) ──
    if(m==='POST'&&p==='/api/admin/members'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim();
      if(!name)return json(res,400,{error:'請輸入姓名'});
      if(db.members.find(x=>x.name===name))return json(res,400,{error:'此姓名已存在'});
      const mem={
        id:'m'+Date.now(),
        name,
        dept:String(b.dept||'').trim(),
        sid:String(b.sid||'').trim(),
        phone:String(b.phone||'').trim(),
        email:String(b.email||'').trim(),
        isOfficer:!!b.isOfficer,
        taskCount:0,
        semesters:[db.currentSemester],
        leaveLog:[{type:'join',semester:db.currentSemester,at:new Date().toISOString(),reason:''}]
      };
      db.members.push(mem);
      writeDB(db);
      return json(res,200,{ok:true,member:mem});
    }

    // ── Admin: 儲存空間用量（唯讀，不會改動任何資料）──
    if(m==='GET'&&p==='/api/admin/storage'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const out={volume:null,files:[],dataBytes:0,breakdown:[],growth:null};
      try{const st=fs.statfsSync(DATA_DIR);const total=Number(st.blocks)*Number(st.bsize),free=Number(st.bavail)*Number(st.bsize);out.volume={total,free,used:Math.max(0,total-free)};}catch(e){}
      try{fs.readdirSync(DATA_DIR).forEach(f=>{try{const t=fs.statSync(path.join(DATA_DIR,f));if(t.isFile())out.files.push({name:f,bytes:t.size});}catch(e){}});}catch(e){}
      try{const ud=path.join(DATA_DIR,'guide-uploads');if(fs.existsSync(ud)){let tot=0,n=0;fs.readdirSync(ud).forEach(f=>{try{tot+=fs.statSync(path.join(ud,f)).size;n++;}catch(e){}});out.files.push({name:`guide-uploads/（${n} 張教學圖片）`,bytes:tot});}}catch(e){}
      out.dataBytes=(out.files.find(f=>f.name==='data.json')||{}).bytes||0;
      ['records','members','equipment','feedback'].forEach(k=>{try{out.breakdown.push({key:k,count:(db[k]||[]).length,bytes:Buffer.byteLength(JSON.stringify(db[k]||[]))});}catch(e){}});
      // 成長速度：以近 90 天新增的借用紀錄估算
      try{
        const recs=db.records||[];const now=Date.now();
        const recent=recs.filter(r=>r.createdAt&&now-new Date(r.createdAt).getTime()<90*864e5);
        const avg=recs.length?out.breakdown.find(b=>b.key==='records').bytes/recs.length:0;
        out.growth={recent90:recent.length,avgRecordBytes:Math.round(avg),bytesPerDay:Math.round(recent.length/90*avg)};
      }catch(e){}
      return json(res,200,out);
    }

    // ── Admin: 器材教學（逐篇存取，不會整批覆蓋）──
    if(m==='GET'&&p==='/api/admin/guide'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      return json(res,200,db.guide||{});
    }
    if(m==='POST'&&p==='/api/admin/guide/settings'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const cats=(Array.isArray(b.categories)?b.categories:[]).map(x=>String(x).trim()).filter(Boolean).slice(0,20);
      db.guide={...db.guide,enabled:b.enabled!==false,title:String(b.title||'').trim().slice(0,30)||'器材教學',intro:String(b.intro||'').trim().slice(0,300),categories:cats.length?cats:(db.guide.categories||[])};
      if(b.display&&typeof b.display==='object')db.guide.display=cleanGuideDisplay(b.display);
      writeDB(db);
      return json(res,200,{ok:true,guide:db.guide});
    }
    if(m==='POST'&&p==='/api/admin/guide/article'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const title=String(b.title||'').trim();
      if(!title)return json(res,400,{error:'請輸入標題'});
      const secs=(Array.isArray(b.sections)?b.sections:[]).slice(0,30).map(x=>{const o={heading:String(x.heading||'').trim().slice(0,60),body:String(x.body||'').slice(0,20000)};if(x.hidden)o.hidden=true;return o;}).filter(x=>x.heading||x.body);
      const arts=db.guide.articles||[];
      let a=b.id?arts.find(x=>x.id===b.id):null;
      const fields={title:title.slice(0,80),category:String(b.category||'').trim().slice(0,30),summary:String(b.summary||'').trim().slice(0,300),sections:secs,published:!!b.published,updatedAt:new Date().toISOString()};
      // 圖示／置頂／預設展開：有傳才改（沒傳就保留原本的）
      if(b.icon!==undefined)fields.icon=String(b.icon||'').trim().slice(0,8);
      if(b.pinned!==undefined)fields.pinned=!!b.pinned;
      if(b.openDefault!==undefined)fields.openDefault=!!b.openDefault;
      if(a)Object.assign(a,fields);
      else{a={id:'g'+Date.now(),order:arts.length?Math.max(...arts.map(x=>x.order||0))+1:1,...fields};arts.push(a);}
      db.guide.articles=arts;
      writeDB(db);
      return json(res,200,{ok:true,article:a});
    }
    // 上傳教學用圖片（前端已先縮到 1600px 內的 JPEG）；存在 Volume 的 guide-uploads，檔名隨機，只收圖片
    if(m==='POST'&&p==='/api/admin/guide/upload'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const mm=/^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+\/=]+)$/.exec(String(b.dataUrl||''));
      if(!mm)return json(res,400,{error:'只接受 PNG／JPG／WEBP／GIF 圖片'});
      const buf=Buffer.from(mm[2],'base64');
      if(buf.length>3*1024*1024)return json(res,400,{error:'圖片太大（上限 3MB）'});
      const dir=path.join(DATA_DIR,'guide-uploads');
      if(!fs.existsSync(dir))fs.mkdirSync(dir,{recursive:true});
      const name='u'+Date.now()+'_'+Math.floor(Math.random()*1e5)+'.'+(mm[1]==='jpeg'?'jpg':mm[1]);
      fs.writeFileSync(path.join(dir,name),buf);
      return json(res,200,{ok:true,url:'/guide-uploads/'+name});
    }
    // 把某篇「範本文章」還原成系統最新版範本（會覆蓋你對這篇的修改；發佈狀態與排序不變）
    if(m==='POST'&&p==='/api/admin/guide/reset-seed'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const sa=defaultGuide().articles.find(x=>x.id===b.id);
      const ex=(db.guide.articles||[]).find(x=>x.id===b.id);
      if(!sa||!ex)return json(res,404,{error:'這篇不是系統範本'});
      Object.assign(ex,{title:sa.title,category:sa.category,summary:sa.summary,sections:sa.sections,updatedAt:new Date().toISOString()});
      if(!(db.guide.categories||[]).includes(sa.category))db.guide.categories=[...(db.guide.categories||[]),sa.category];
      writeDB(db);
      return json(res,200,{ok:true,article:ex});
    }
    if(m==='POST'&&p==='/api/admin/guide/order'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);const ids=Array.isArray(b.ids)?b.ids:[];
      (db.guide.articles||[]).forEach(a=>{const i=ids.indexOf(a.id);if(i>=0)a.order=i+1;});
      writeDB(db);
      return json(res,200,{ok:true});
    }
    if(m==='DELETE'&&p.match(/^\/api\/admin\/guide\/article\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const id=p.split('/')[5];
      db.guide.articles=(db.guide.articles||[]).filter(x=>x.id!==id);
      writeDB(db);
      return json(res,200,{ok:true});
    }

    // ── Admin: 意見回饋 ──
    if(m==='GET'&&p==='/api/admin/feedback'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      return json(res,200,{items:db.feedback||[],settings:getFeedbackSettings()});
    }
    if(m==='PUT'&&p==='/api/admin/feedback-settings'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=(await bodyJSON(req)).value||{};
      const cats=(Array.isArray(b.categories)?b.categories:[]).map(x=>String(x).trim()).filter(Boolean).slice(0,12);
      db.feedbackSettings={enabled:b.enabled!==false,btnLabel:String(b.btnLabel||'').trim().slice(0,12)||'意見回饋',
        title:String(b.title||'').trim().slice(0,30)||'意見回饋',intro:String(b.intro||'').trim().slice(0,300),
        categories:cats.length?cats:DEFAULT_FEEDBACK_SETTINGS.categories,askContact:b.askContact!==false};
      writeDB(db);
      return json(res,200,{ok:true,settings:getFeedbackSettings()});
    }
    if(m==='POST'&&p.match(/^\/api\/admin\/feedback\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const it=(db.feedback||[]).find(x=>x.id===p.split('/')[4]);
      if(!it)return json(res,404,{error:'找不到這則回饋'});
      const b=await bodyJSON(req);
      if(b.status!==undefined&&['new','read','done'].includes(b.status))it.status=b.status;
      if(b.note!==undefined)it.note=String(b.note).slice(0,500);
      writeDB(db);
      return json(res,200,{ok:true,item:it});
    }
    if(m==='DELETE'&&p.match(/^\/api\/admin\/feedback\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const id=p.split('/')[4];
      db.feedback=(db.feedback||[]).filter(x=>x.id!==id);
      writeDB(db);
      return json(res,200,{ok:true});
    }

    // ── Admin: 學期管理（只新增/改名/切換，絕不刪除任何紀錄或社員）──
    if(m==='POST'&&p==='/api/admin/semesters/start'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim();
      if(!name)return json(res,400,{error:'請輸入新學期名稱（例：115-2）'});
      if(db.semesters.some(x=>x.name===name))return json(res,400,{error:'已有同名學期'});
      const old=db.currentSemester;
      const sem={id:'s'+Date.now(),name,startedAt:new Date().toISOString()};
      db.semesters.push(sem);db.currentSemester=sem.id;
      // 預設沿用上學期的社員（沒變動就不用重建）；之後再個別標記退出、或用 Excel 匯入新社員
      if(b.carryMembers!==false){
        db.members.forEach(x=>{if((x.semesters||[]).includes(old)&&!(x.semesters||[]).includes(sem.id))x.semesters=[...(x.semesters||[]),sem.id];});
      }
      writeDB(db);
      return json(res,200,{ok:true,semesters:db.semesters,currentSemester:db.currentSemester,members:db.members});
    }
    if(m==='POST'&&p==='/api/admin/semesters/rename'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const sem=db.semesters.find(x=>x.id===b.id);
      const name=String(b.name||'').trim();
      if(!sem||!name)return json(res,400,{error:'資料不完整'});
      if(db.semesters.some(x=>x.id!==sem.id&&x.name===name))return json(res,400,{error:'已有同名學期'});
      sem.name=name;writeDB(db);
      return json(res,200,{ok:true,semesters:db.semesters});
    }
    // 某位社員在「本學期」的名單中加入／退出（資料與累積場次都保留）
    if(m==='POST'&&p.match(/^\/api\/admin\/members\/[^/]+\/semester$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const memId=p.split('/')[4];
      const b=await bodyJSON(req);
      const mem=db.members.find(x=>x.id===memId);
      if(!mem)return json(res,404,{error:'社員不存在'});
      const sid=db.semesters.some(x=>x.id===b.semester)?b.semester:db.currentSemester;
      const cur=new Set(mem.semesters||[]);
      if(b.active)cur.add(sid);else cur.delete(sid);
      const was=(mem.semesters||[]).includes(sid);
      mem.semesters=[...cur];
      if(was!==!!b.active)mem.leaveLog=[...(mem.leaveLog||[]),{type:b.active?'rejoin':'leave',semester:sid,at:new Date().toISOString(),reason:String(b.reason||'').trim().slice(0,300)}];
      writeDB(db);
      return json(res,200,{ok:true,member:mem});
    }
    // 補寫／修改某筆異動的原因（以該筆的時間 at 辨識）
    if(m==='POST'&&p.match(/^\/api\/admin\/members\/[^/]+\/log-reason$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const mem=db.members.find(x=>x.id===p.split('/')[4]);
      const b=await bodyJSON(req);
      if(!mem)return json(res,404,{error:'社員不存在'});
      const e=(mem.leaveLog||[]).find(l=>l.at===b.at);
      if(!e)return json(res,404,{error:'找不到這筆異動（推算的紀錄請先按退出/加回產生）'});
      e.reason=String(b.reason||'').trim().slice(0,300);
      writeDB(db);
      return json(res,200,{ok:true,member:mem});
    }
    // Excel／表單匯入社員：先確認是不是同一個人（姓名＋學號一致，且班級／電話／Email 沒有衝突）。
    // 同一人 → 不新增，只加入本學期並補上「原本空白」的欄位（絕不覆蓋已有資料）。
    // 有衝突或疑似 → 列為「待確認」，由管理員決定：視為同一人／新增為新社員／跳過。
    if(m==='POST'&&p==='/api/admin/members/import'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const rows=Array.isArray(b.rows)?b.rows.slice(0,2000):[];
      const cur=db.currentSemester;
      const norm=(k,v)=>{v=String(v||'').trim();return k==='phone'?v.replace(/\D/g,''):k==='email'?v.toLowerCase():v.replace(/\s+/g,'').toLowerCase();};
      const sum={created:0,joined:0,already:0,filled:0,skipped:0,pending:0,invalid:0};
      const out=[];const seen=new Set();let n=0;
      for(let i=0;i<rows.length;i++){
        const r=rows[i]||{};
        const name=String(r.name||'').trim(),sid=String(r.sid||'').trim();
        const f={dept:String(r.dept||'').trim(),phone:String(r.phone||'').trim(),email:String(r.email||'').trim()};
        const base={index:i,name,sid};
        if(!name){sum.invalid++;out.push({...base,status:'invalid',note:'缺少姓名'});continue;}
        const key=(sid||name).toLowerCase();
        if(seen.has(key)){sum.skipped++;out.push({...base,status:'dup',decision:'skip',note:'檔案內重複的一列，已略過'});continue;}
        seen.add(key);
        // 找候選人
        let mem=null,kind='new',diffs=[];
        const bySid=sid?db.members.find(x=>norm('sid',x.sid)===norm('sid',sid)):null;
        if(bySid){
          mem=bySid;
          if(norm('name',bySid.name)!==norm('name',name))diffs.push({field:'姓名',old:bySid.name,new:name});
        }else{
          const sameName=db.members.filter(x=>norm('name',x.name)===norm('name',name));
          if(sameName.length){
            // 比對不到學號時：同名可能只是剛好同名，必須由管理員確認；兩邊學號都有卻不同 → 視為同名的不同人
            const hit=sameName.find(x=>(!sid||!String(x.sid||'').trim())&&(!f.dept||!String(x.dept||'').trim()||norm('dept',f.dept)===norm('dept',x.dept)));
            // 有一方沒有學號就無法確定是同一人（可能只是同名）→ 一律列為待確認，不自動合併
            if(hit){mem=hit;diffs.push({field:'學號',old:String(hit.sid||'').trim()||'（空白）',new:sid||'（空白）'});}else{mem=sameName[0];kind='samename';}
          }
        }
        if(mem&&kind!=='samename'){
          [['dept','班級'],['phone','電話'],['email','Email']].forEach(([k,label])=>{
            if(f[k]&&String(mem[k]||'').trim()&&norm(k,f[k])!==norm(k,mem[k]))diffs.push({field:label,old:mem[k],new:f[k]});
          });
          kind=diffs.length?'conflict':'same';
        }
        if(kind==='new'){
          if(!b.dryRun)db.members.push({id:'m'+Date.now()+'_'+(n++),name,dept:f.dept,sid,phone:f.phone,email:f.email,isOfficer:false,taskCount:0,semesters:[cur],leaveLog:[{type:'join',semester:cur,at:new Date().toISOString(),reason:'Excel 匯入'}]});
          sum.created++;out.push({...base,status:'new',note:'新增社員'});continue;
        }
        const dec=r.decision||(kind==='samename'?'new':kind==='conflict'?'skip':'same');
        if(kind==='samename'){
          out.push({...base,status:'samename',decision:dec,note:`已有同名「${mem.name}」（學號 ${mem.sid||'無'}），學號不同，預設視為不同的人`,memberName:mem.name});
          if(dec==='new'){
            if(!b.dryRun)db.members.push({id:'m'+Date.now()+'_'+(n++),name,dept:f.dept,sid,phone:f.phone,email:f.email,isOfficer:false,taskCount:0,semesters:[cur],leaveLog:[{type:'join',semester:cur,at:new Date().toISOString(),reason:'Excel 匯入'}]});
            sum.created++;
          }else if(dec==='same'){
            // 視為同一人（例如學號輸入有誤）：只補空白欄位，並加入本學期
            const inCur=(mem.semesters||[]).includes(cur);
            const fk=['sid','dept','phone','email'].filter(k=>(k==='sid'?sid:f[k])&&!String(mem[k]||'').trim());
            if(!b.dryRun){if(!inCur){mem.semesters=[...(mem.semesters||[]),cur];mem.leaveLog=[...(mem.leaveLog||[]),{type:'rejoin',semester:cur,at:new Date().toISOString(),reason:'Excel 匯入'}];}fk.forEach(k=>{mem[k]=k==='sid'?sid:f[k];});}
            if(!inCur)sum.joined++;sum.filled+=fk.length;
          }else sum.skipped++;
          continue;
        }
        if(kind==='conflict'){
          out.push({...base,status:'conflict',decision:dec,diffs,memberName:mem.name,note:'與現有社員資料不一致，請確認'});
          if(dec==='skip'){sum.skipped++;sum.pending+=0;continue;}
          if(dec==='new'){
            if(!b.dryRun)db.members.push({id:'m'+Date.now()+'_'+(n++),name,dept:f.dept,sid,phone:f.phone,email:f.email,isOfficer:false,taskCount:0,semesters:[cur],leaveLog:[{type:'join',semester:cur,at:new Date().toISOString(),reason:'Excel 匯入'}]});
            sum.created++;continue;
          }
          // dec==='same' 往下走：當作同一人，只補空白
        }
        // 同一個人：不新增，加入本學期並補空白欄位
        const inCur=(mem.semesters||[]).includes(cur);
        const fk=['sid','dept','phone','email'].filter(k=>(k==='sid'?sid:f[k])&&!String(mem[k]||'').trim());
        if(!b.dryRun){
          if(!inCur){mem.semesters=[...(mem.semesters||[]),cur];mem.leaveLog=[...(mem.leaveLog||[]),{type:'rejoin',semester:cur,at:new Date().toISOString(),reason:'Excel 匯入'}];}
          fk.forEach(k=>{mem[k]=k==='sid'?sid:f[k];});
        }
        if(!inCur)sum.joined++;
        sum.filled+=fk.length;
        if(inCur&&!fk.length)sum.already++;
        if(kind==='same')out.push({...base,status:'same',fills:fk,memberName:mem.name,note:(inCur?'已在本學期名單':'原有社員，加入本學期')+(fk.length?'，補上空白：'+fk.map(k=>({sid:'學號',dept:'班級',phone:'電話',email:'Email'})[k]).join('、'):'')});
        else out[out.length-1].fills=fk;
      }
      if(!b.dryRun&&(sum.created||sum.joined||sum.filled))writeDB(db);
      return json(res,200,{ok:true,...sum,rows:out,members:b.dryRun?undefined:db.members});
    }

    // ── Admin: full edit of one member by id ──
    if(m==='PUT'&&p.match(/^\/api\/admin\/members\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const memId=p.split('/')[4];
      const b=await bodyJSON(req);
      const mem=db.members.find(x=>x.id===memId);
      if(!mem)return json(res,404,{error:'社員不存在'});
      const name=String(b.name||'').trim();
      if(!name)return json(res,400,{error:'請輸入姓名'});
      if(db.members.find(x=>x.id!==memId&&x.name===name))return json(res,400,{error:'此姓名已存在'});

      // Capture the member's identity BEFORE overwriting. Historical borrow records
      // are linked to a member by name+sid+phone (there is no member-id foreign key
      // on records anywhere in this system), so this is the matching key needed to
      // find which records belong to this member once their info changes.
      const oldName=mem.name,oldSid=mem.sid,oldPhone=mem.phone;

      mem.name=name;
      mem.dept=String(b.dept||'').trim();
      mem.sid=String(b.sid||'').trim();
      mem.phone=String(b.phone||'').trim();
      mem.email=String(b.email||'').trim();
      mem.isOfficer=!!b.isOfficer;
      // Optional manual corrections (only applied when the field is present in the request)
      for(const k of ['taskCount','redeemedCount']){
        if(b[k]!==undefined&&b[k]!==null&&b[k]!==''){
          const v=Number(b[k]);
          if(!Number.isInteger(v)||v<0||v>9999)return json(res,400,{error:(k==='taskCount'?'場次':'已兌換次數')+'必須是 0 以上的整數'});
          mem[k]=v;
        }
      }

      // Sync every historical record that matched the OLD identity so past borrow
      // records reflect the member's current name/dept/sid/phone instead of stale,
      // pre-edit values. Guarded on oldName being non-empty to avoid ever matching
      // on an all-blank identity.
      let syncedRecords=0;
      if(oldName){
        db.records.forEach(r=>{
          if(r.name===oldName&&r.sid===oldSid&&r.phone===oldPhone){
            r.name=mem.name;
            r.dept=mem.dept;
            r.sid=mem.sid;
            r.phone=mem.phone;
            syncedRecords++;
          }
        });
      }

      writeDB(db);
      return json(res,200,{ok:true,member:mem,syncedRecords});
    }

    // ── Admin: delete one member by id ──
    if(m==='DELETE'&&p.match(/^\/api\/admin\/members\/[^/]+$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const memId=p.split('/')[4];
      const idx=db.members.findIndex(x=>x.id===memId);
      if(idx===-1)return json(res,404,{error:'社員不存在'});
      db.members.splice(idx,1);
      writeDB(db);
      return json(res,200,{ok:true,deletedId:memId});
    }

    // ── Admin: set/unset officer status for one member by id ──
    if(m==='POST'&&p.match(/^\/api\/admin\/members\/[^/]+\/officer$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const memId=p.split('/')[4];
      const b=await bodyJSON(req);
      const mem=db.members.find(x=>x.id===memId);
      if(!mem)return json(res,404,{error:'社員不存在'});
      mem.isOfficer=!!b.isOfficer;
      writeDB(db);
      return json(res,200,{ok:true,member:mem});
    }

    // ── Admin: adjust one member's taskCount by a delta (+1 / -1), floored at 0 ──
    if(m==='POST'&&p.match(/^\/api\/admin\/members\/[^/]+\/task-count$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const memId=p.split('/')[4];
      const b=await bodyJSON(req);
      const mem=db.members.find(x=>x.id===memId);
      if(!mem)return json(res,404,{error:'社員不存在'});
      if(b.set!==undefined&&b.set!==null&&b.set!==''){
        // Absolute value (admin manually correcting a member's session count)
        const v=Number(b.set);
        if(!Number.isInteger(v)||v<0||v>9999)return json(res,400,{error:'場次必須是 0 以上的整數'});
        mem.taskCount=v;
      }else{
        const delta=Number(b.delta)||0;
        mem.taskCount=Math.max(0,(mem.taskCount||0)+delta);
      }
      writeDB(db);
      return json(res,200,{ok:true,member:mem});
    }

    // ── Admin: set how many sessions equal one redeem (default 3) ──
    if(m==='POST'&&p==='/api/admin/redeem-threshold'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const v=Number(b.value);
      if(!Number.isInteger(v)||v<1||v>99)return json(res,400,{error:'規定場次必須是 1～99 的整數'});
      db.redeemThreshold=v;
      writeDB(db);
      return json(res,200,{ok:true,redeemThreshold:v});
    }

    // ── Admin: one-off backfill — count already-approved 個人借用 records (made before auto-counting
    //    existed) into each member's redeemedCount. Idempotent via rec.redeemCounted; dryRun previews only. ──
    if(m==='POST'&&p==='/api/admin/backfill-redeem'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const dry=b.dryRun!==false;
      const plan=new Map();let skipped={officer:0,noMember:0,pending:0};
      for(const rec of db.records){
        if(rec.isQuickMark||rec.cat!=='personal'||rec.redeemCounted)continue;
        if(rec.status==='rejected')continue;
        if(rec.status==='pending'){skipped.pending++;continue;}
        const mem=findMemberForRecord(rec);
        if(!mem){skipped.noMember++;continue;}
        if(!memberCountsForRedeem(mem)){skipped.officer++;continue;}
        plan.set(mem.id,{name:mem.name,add:((plan.get(mem.id)||{}).add||0)+1});
        if(!dry){mem.redeemedCount=(mem.redeemedCount||0)+1;rec.redeemCounted=true;rec.redeemMemberId=mem.id;}
      }
      if(!dry)writeDB(db);
      return json(res,200,{ok:true,dryRun:dry,changes:[...plan.values()],skipped,members:db.members});
    }

    // ── Admin: 核對「已兌換」— 直接從借用紀錄重新數：每位社員名下「已審核通過（非審核中/未通過）的個人借用」筆數。
    //    dry run by default；apply:true → 把每位社員的已兌換改成這個筆數，並同步每筆紀錄的「已計入」標記。 ──
    if(m==='POST'&&p==='/api/admin/redeem-audit'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const rows=new Map(db.members.map(x=>[x.id,{id:x.id,name:x.name,redeemed:x.redeemedCount||0,counted:0,recs:[]}]));
      const eligible=new Map(); // rec -> member
      const excludedNames=new Set();
      const conflicts=[];
      for(const rec of db.records){
        if(rec.isQuickMark||rec.cat!=='personal'||rec.status==='pending'||rec.status==='rejected')continue;
        const mem=findMemberForRecord(rec);
        if(!mem){
          const c=memberCandidates(rec);
          if(c.length>1)conflicts.push((rec.start||'').slice(0,10)+`：登記名「${rec.name||''}」學號「${rec.sid||''}」，可能是 ${c.filter(x=>x.sc===c[0].sc).map(x=>x.m.name).join(' 或 ')}`);
          continue;
        }
        if(!memberCountsForRedeem(mem)){excludedNames.add(mem.name);continue;}
        const row=rows.get(mem.id);row.counted++;
        row.recs.push((rec.start||'').slice(0,10)+(rec.name!==mem.name?`（登記名：${rec.name}）`:''));
        eligible.set(rec,mem);
      }
      const diffs=[...rows.values()].filter(r=>r.redeemed!==r.counted);
      if(b.apply===true){
        for(const rec of db.records){
          if(rec.isQuickMark||rec.cat!=='personal')continue;
          const mem=eligible.get(rec);
          if(mem){rec.redeemCounted=true;rec.redeemMemberId=mem.id;}
          else if(rec.redeemCounted){rec.redeemCounted=false;delete rec.redeemMemberId;}
        }
        for(const r of rows.values()){const mem=db.members.find(x=>x.id===r.id);if(mem)mem.redeemedCount=r.counted;}
        writeDB(db);
      }
      return json(res,200,{ok:true,applied:b.apply===true,moved:[],conflicts,excluded:[...excludedNames],countOfficers:!(db.uiPrefs&&db.uiPrefs.redeemCountOfficers===false),diffs,members:db.members});
    }

    // ── Admin: set / adjust how many times a member has already redeemed ──
    if(m==='POST'&&p.match(/^\/api\/admin\/members\/[^/]+\/redeemed$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const memId=p.split('/')[4];
      const b=await bodyJSON(req);
      const mem=db.members.find(x=>x.id===memId);
      if(!mem)return json(res,404,{error:'社員不存在'});
      if(b.set!==undefined&&b.set!==null&&b.set!==''){
        const v=Number(b.set);
        if(!Number.isInteger(v)||v<0||v>9999)return json(res,400,{error:'已兌換次數必須是 0 以上的整數'});
        mem.redeemedCount=v;
      }else{
        mem.redeemedCount=Math.max(0,(mem.redeemedCount||0)+(Number(b.delta)||0));
      }
      writeDB(db);
      return json(res,200,{ok:true,member:mem});
    }

    // ── Admin: redeem task-count for 1 personal-borrow credit, for one member ──
    if(m==='POST'&&p.match(/^\/api\/admin\/members\/[^/]+\/redeem$/)){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const memId=p.split('/')[4];
      const mem=db.members.find(x=>x.id===memId);
      if(!mem)return json(res,404,{error:'社員不存在'});
      // Sessions keep accumulating — redeeming only increments redeemedCount (never deducts taskCount).
      if(redeemAvailable(mem)<=0)return json(res,400,{error:`目前沒有可兌換的次數（每 ${getThreshold()} 場可兌換 1 次）`});
      mem.redeemedCount=(mem.redeemedCount||0)+1;
      writeDB(db);
      return json(res,200,{ok:true,member:mem});
    }

    // ── Admin: quick calendar mark — a pure note/tag record with no equipment and
    // no borrower identity. Skips review entirely: status is ALWAYS forced to
    // 'approved' server-side (never trusted from the client), so it can never sit
    // in the pending-review queue or need anyone's approval. Marked with
    // isQuickMark:true so the UI can render it distinctly and skip actions
    // (approve/return/edit-equipment) that only make sense for a real borrow.
    if(m==='POST'&&p==='/api/admin/quick-mark'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      if(!b.cat||!(db.categories||[]).some(c=>c.id===b.cat))return json(res,400,{error:'請選擇有效的標記類別'});
      if(!b.start||!b.end)return json(res,400,{error:'請選擇日期'});
      if(new Date(b.end)<new Date(b.start))return json(res,400,{error:'日期區間不正確'});
      const rec={
        id:'mark'+Date.now(),
        isQuickMark:true,
        name:'[管理員標記]',dept:'',sid:'',phone:'',email:'',
        cat:b.cat,taskName:'',
        start:b.start,end:b.end,
        note:String(b.note||'').trim(),
        equipment:[],collabs:[],
        status:'approved', // forced — quick marks are never subject to review
        returnedItems:[],
        createdAt:new Date().toISOString()
      };
      db.records.unshift(rec);
      writeDB(db);
      return json(res,200,{ok:true,record:rec});
    }

    // ── Member submit borrow ──
    if(m==='POST'&&p==='/api/member/submit'){
      const b=await bodyJSON(req);
      const required=['name','dept','sid','phone','email','cat','start','end'];
      if(required.some(k=>!String(b[k]||'').trim()))return json(res,400,{error:'資料不完整'});
      if(new Date(b.end)<=new Date(b.start))return json(res,400,{error:'借用時間不正確'});
      if(!Array.isArray(b.equipment)||!b.equipment.length)return json(res,400,{error:'至少選擇一項器材'});
      if(b.cat==='task'&&!String(b.taskName||'').trim())return json(res,400,{error:'社內任務必須填寫任務名稱'});

      // Category must exist, and an adminOnly category may only be submitted through
      // an authenticated admin session — this is enforced here server-side regardless
      // of what the calling form does or does not show, so it can never be bypassed by
      // simply crafting a raw request with a hidden category's id.
      const catDef=(db.categories||[]).find(c=>c.id===b.cat);
      if(!catDef)return json(res,400,{error:'借用類別不存在或已停用'});
      if(catDef.adminOnly&&!isAdmin(req))return json(res,400,{error:'此類別僅限管理員使用'});

      const isOfficer=checkOfficer(String(b.name).trim(),String(b.sid).trim(),String(b.phone).trim());
      const effCat=effectiveAllow(b.cat,isOfficer);
      const errors=[];

      for(const item of b.equipment){
        const eq=db.equipment.find(e=>e.id===item.id);
        if(!eq){errors.push('器材不存在');continue;}
        if(eq.eqStatus==='disabled'){errors.push(eq.name+'（停用）');continue;}
        if(!(eq.allow||[]).includes(effCat)){errors.push(eq.name+'（此類別不可借）');continue;}
        // usableQty server-side check
        const usableQty=(eq.usableQty??eq.qty);
        const occupied=getOccupied(eq.id,b.start,b.end,null);
        if(occupied+item.qty>usableQty){errors.push(`${eq.name} 此時段可借上限 ${usableQty}，已借出 ${occupied}`);continue;}
        // Card validation — mandatory: memory-card equipment requires exactly item.qty
        // valid, available, non-conflicting cards. Missing/partial assignment is now an error,
        // not silently accepted.
        if((eq.cards||[]).length>0){
          const errs=validateCards(eq,item.assignedCards||[],item.qty,b.start,b.end,null);
          errs.forEach(e=>errors.push(eq.name+'：'+e));
        }
      }
      if(errors.length)return json(res,400,{error:'以下器材不可借用：'+errors.join('、')});

      const rec={
        id:'r'+Date.now(),
        semester:db.currentSemester,
        name:String(b.name).trim(),dept:String(b.dept).trim(),sid:String(b.sid).trim(),
        phone:String(b.phone).trim(),email:String(b.email).trim(),cat:b.cat,
        taskName:String(b.taskName||'').trim(),start:b.start,end:b.end,
        note:String(b.note||'').trim(),
        equipment:(b.equipment||[]).map(e=>({
          id:e.id,qty:e.qty,name:e.name,
          assignedCards:Array.isArray(e.assignedCards)?e.assignedCards.filter(Boolean):[]
        })),
        collabs:Array.isArray(b.collabs)?b.collabs:[],
        // 相機×鏡頭配對（只留下兩者都在這張單上、且卡口不衝突的配對）
        lensPairs:(Array.isArray(b.lensPairs)?b.lensPairs:[]).filter(pr=>{
          if(!pr)return false;
          const inRec=id=>(b.equipment||[]).some(e=>e.id===id);
          const cam=db.equipment.find(x=>x.id===pr.cameraId),lens=db.equipment.find(x=>x.id===pr.lensId);
          return cam&&lens&&inRec(pr.cameraId)&&inRec(pr.lensId)&&eqRole(cam)==='camera'&&eqRole(lens)==='lens'&&lensFit(cam,lens)>0;
        }).slice(0,30).map(pr=>({cameraId:String(pr.cameraId),lensId:String(pr.lensId)})),
        // 用了哪些公用套組（只記存在的套組 id，供後台統計）
        bundles:(Array.isArray(b.bundles)?b.bundles:[]).map(x=>String(x)).filter(x=>(db.bundles||[]).some(z=>z&&z.id===x)).slice(0,10),
        status:'pending',returnedItems:[],
        createdAt:new Date().toISOString()
      };
      db.records.unshift(rec);

      // 用學號/姓名/電話計分找出是哪位社員；姓名與學號分別對到不同人時（可能填錯學號）不更新任何人的資料，
      // 以免把別人的系級/電話/Email 蓋掉，也不新增重複社員（核對已兌換時會列出這類紀錄供修正）。
      const cands=memberCandidates(rec);
      let mem=null;
      if(!cands.length){mem={id:'m'+Date.now(),name:rec.name,dept:rec.dept,sid:rec.sid,phone:rec.phone,email:rec.email,taskCount:0,isOfficer:false};db.members.push(mem);}
      else if(cands.length===1||cands[0].sc>cands[1].sc){mem=cands[0].m;Object.assign(mem,{dept:rec.dept,phone:rec.phone,email:rec.email});}
      for(const c of rec.collabs){
        if(!c.name)continue;
        let cm=db.members.find(x=>x.name===c.name||(c.sid&&x.sid===c.sid));
        if(!cm){cm={id:'m'+Date.now()+Math.random(),name:c.name,sid:c.sid||'',dept:'',phone:'',email:'',taskCount:0,isOfficer:false};db.members.push(cm);}
        if(rec.cat==='task')cm.taskCount=(cm.taskCount||0)+1;
      }
      writeDB(db);

      // Send admin notification email
      try{sendAdminNotify(rec);}catch(e){console.error('notify error:',e);}

      return json(res,200,{ok:true,id:rec.id,publicRecords:publicRecords()});
    }

    // ── Member verify ──
    if(m==='POST'&&p==='/api/member/verify'){
      const b=await bodyJSON(req);
      const name=String(b.name||'').trim(),sid=String(b.sid||'').trim(),phone=String(b.phone||'').trim();
      const member=db.members.find(x=>x.name===name&&x.sid===sid&&x.phone===phone);
      const recs=db.records.filter(r=>r.name===name&&r.sid===sid&&r.phone===phone);
      if(!member&&!recs.length)return json(res,200,{ok:false,records:[],isOfficer:false,taskCount:0,redeemedCount:0,redeemThreshold:getThreshold()});
      // 這個人參與過的社內任務（自己申請的＋被列為共同拍攝的）；共同拍攝只回傳任務名稱／日期／狀態，不含別人的個資。
      const tasks=[];
      (db.records||[]).forEach(r=>{
        if(r.cat!=='task'||r.isQuickMark||r.status==='rejected'||!(r.taskName||'').trim())return;
        const own=r.name===name&&r.sid===sid&&r.phone===phone;
        const collab=!own&&(r.collabs||[]).some(c=>c&&((c.sid&&c.sid===sid)||(!c.sid&&c.name===name)));
        if(own||collab)tasks.push({id:r.id,taskName:r.taskName,start:r.start,role:own?'借用人':'共同拍攝',status:r.status,semester:r.semester||''});
      });
      tasks.sort((x,y)=>String(y.start).localeCompare(String(x.start)));
      const redeemUses=recs.filter(r=>r.redeemCounted&&r.status!=='rejected').map(r=>({id:r.id,start:r.start,status:r.status,items:(r.equipment||[]).map(e=>e.name).slice(0,3).join('、')})).sort((x,y)=>String(y.start).localeCompare(String(x.start)));
      return json(res,200,{ok:true,records:recs,isOfficer:!!(member&&member.isOfficer),isMember:!!member,myBundles:myBundlesOf(name,sid,phone),officerBundles:(member&&member.isOfficer)?cleanBundles(db.bundles).filter(b=>bundleVisible(b)&&b.officerOnly):[],taskCount:(member&&member.taskCount)||0,redeemedCount:(member&&member.redeemedCount)||0,redeemThreshold:getThreshold(),tasks,redeemUses});
    }

    // ── Admin import legacy ──
    if(m==='POST'&&p==='/api/admin/import-legacy'){
      if(!isAdmin(req))return json(res,401,{error:'未登入'});
      const b=await bodyJSON(req);
      const mode=b.mode||'merge';
      const report={added:{},skipped:{},merged:{}};

      if(Array.isArray(b.equipment)&&b.equipment.length){
        const legacyEq=b.equipment.map(migrateEquipment);
        if(mode==='overwrite'){db.equipment=legacyEq;report.merged.equipment=legacyEq.length;}
        else{
          const existIds=new Set(db.equipment.map(e=>e.id));
          const existNames=new Set(db.equipment.map(e=>e.name));
          let added=0,skipped=0;
          for(const e of legacyEq){if(existIds.has(e.id)||existNames.has(e.name)){skipped++;continue;}db.equipment.push(e);added++;}
          report.added.equipment=added;report.skipped.equipment=skipped;
        }
      }
      if(Array.isArray(b.members)&&b.members.length){
        const legacyM=b.members.map(x=>({isOfficer:false,...x}));
        if(mode==='overwrite'){db.members=legacyM;report.merged.members=legacyM.length;}
        else{
          const existIds=new Set(db.members.map(x=>x.id));
          const existSids=new Set(db.members.filter(x=>x.sid).map(x=>x.sid));
          let added=0,skipped=0;
          for(const m of legacyM){if(existIds.has(m.id)||(m.sid&&existSids.has(m.sid))){skipped++;continue;}db.members.push(m);added++;}
          report.added.members=added;report.skipped.members=skipped;
        }
      }
      if(Array.isArray(b.records)&&b.records.length){
        const legacyR=b.records.map(r=>({returnedItems:[],collabs:[],taskName:'',...r,equipment:(r.equipment||[]).map(e=>({assignedCards:[],...e}))}));
        if(mode==='overwrite'){db.records=legacyR;report.merged.records=legacyR.length;}
        else{
          const existIds=new Set(db.records.map(r=>r.id));
          let added=0,skipped=0;
          for(const r of legacyR){if(existIds.has(r.id)){skipped++;continue;}db.records.push(r);added++;}
          report.added.records=added;report.skipped.records=skipped;
        }
        db.records.sort((a,b)=>new Date(b.createdAt||0)-new Date(a.createdAt||0));
      }
      if(b.placeholders&&typeof b.placeholders==='object'){db.placeholders={...db.placeholders,...b.placeholders};report.merged.placeholders=true;}
      if(b.emailSettings&&typeof b.emailSettings==='object'){db.emailSettings={...db.emailSettings,...b.emailSettings};report.merged.emailSettings=true;}
      if(Array.isArray(b.locations)&&b.locations.length){
        const ex=new Set(db.locations);const nl=b.locations.filter(l=>!ex.has(l));
        db.locations=[...db.locations,...nl];report.added.locations=nl.length;
      }
      if(Array.isArray(b.catOrder)&&b.catOrder.length&&mode==='overwrite'){db.catOrder=b.catOrder;report.merged.catOrder=true;}
      writeDB(db);
      return json(res,200,{ok:true,report,totals:{records:db.records.length,members:db.members.length,equipment:db.equipment.length}});
    }

    // ── Static fallback ──
    // 安全：只提供白名單內的檔案（三個頁面 + 教學圖片）。
    // 以前這裡會把整個專案資料夾都當成網頁提供，包含 data/data.json（社員個資、密碼雜湊），已封閉。
    if(m==='GET'){
      const MIME={'.html':'text/html; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'};
      let fp=null;
      if(/^\/(index|admin|guide)\.html$/.test(p))fp=path.join(ROOT,p);
      else if(/^\/pwa\/[\w.-]+\.png$/.test(p))fp=path.join(ROOT,p);
      else if(/^\/guide-img\/[\w.-]+\.(svg|png|jpe?g|webp|gif)$/i.test(p))fp=path.join(ROOT,p);
      else if(/^\/guide-uploads\/[\w.-]+\.(png|jpe?g|webp|gif)$/i.test(p))fp=path.join(DATA_DIR,p);
      if(fp&&fs.existsSync(fp)&&fs.statSync(fp).isFile()){
        res.writeHead(200,{'Content-Type':MIME[path.extname(fp).toLowerCase()]||'application/octet-stream','X-Content-Type-Options':'nosniff'});
        return fs.createReadStream(fp).pipe(res);
      }
    }
    json(res,404,{error:'Not found'});
  }catch(e){console.error(e);json(res,500,{error:'伺服器錯誤'});}
});

server.listen(PORT,()=>console.log(`器材借用系統 running on port ${PORT}`));
