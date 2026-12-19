/* ============================================================
   《仙途 · The Immortal Cultivation Realm》
   数据层 — 严格取自《爽文修仙完整开发档案 UE5 版》
   境界战力 / 属性换算 / 五灵根 / 品质色阶 / 副职业 / 功法
   ============================================================ */
'use strict';

/* ---------- 境界：9 大境 × 小阶段（档案 Part Two §1） ---------- */
const REALMS = [
  { id:'qi',    name:'练气',     stages:['一层','二层','三层','四层','五层','六层','七层','八层','九层'], peak:30,        life:'120年',   unlock:'引气入体 · 可御器飞行（筑基）' },
  { id:'found', name:'筑基',     stages:['初期','中期','后期','大圆满'], peak:150,       life:'200年',   unlock:'御器飞行 · 丹田扩容 · 第二法宝' },
  { id:'core',  name:'金丹',     stages:['初期','中期','后期','大圆满'], peak:800,       life:'500年',   unlock:'本命法宝 · 丹成 · 遁术' },
  { id:'soul',  name:'元婴',     stages:['初期','中期','后期','大圆满'], peak:4000,      life:'1000年',  unlock:'元婴出窍 · 神识探查 · 夺舍' },
  { id:'trans', name:'化神',     stages:['初期','中期','后期','大圆满'], peak:20000,     life:'2000年',  unlock:'意境领域 · 神识化形' },
  { id:'void',  name:'炼虚',     stages:['初期','中期','后期','大圆满'], peak:100000,    life:'5000年',  unlock:'虚空穿梭 · 虚空步' },
  { id:'body',  name:'合体',     stages:['初期','中期','后期','大圆满'], peak:500000,    life:'1万年',   unlock:'融合之术 · 御兽上限+2' },
  { id:'maha',  name:'大乘',     stages:['初期','中期','后期','大圆满'], peak:2500000,   life:'5万年',   unlock:'法则感悟 · 仙器可炼' },
  { id:'trib',  name:'渡劫',     stages:['初期','中期','后期','大圆满'], peak:12000000,  life:'不朽',    unlock:'渡劫飞升 · 仙界' },
];
const STAGE_COEF = [0.35, 0.55, 0.78, 1.0]; // 初/中/后/大圆满

function combatPower(realmIdx, stageIdx){
  const r = REALMS[realmIdx];
  if(realmIdx===0) return Math.round(10 + stageIdx*2.5);
  return Math.round(r.peak * STAGE_COEF[stageIdx]);
}
function attrsFromCP(cp){
  return {
    hp:  Math.round(cp*8),
    mp:  Math.round(cp*4),
    atk: Math.round(cp*1.5),
    def: Math.round(cp*1.0),
    spd: Math.round(cp*0.3+10),
    spi: Math.round(cp*0.5),
  };
}
function realmLabel(ri, si){
  if(ri===0) return `练气${['一','二','三','四','五','六','七','八','九'][si]}层`;
  return `${REALMS[ri].name}${REALMS[ri].stages[si]}`;
}
/* 修炼经验需求：小阶段递增，跨大境跳升（爽文节奏） */
function expNeed(ri, si){
  const base = [100, 300, 900, 2600, 7000, 18000, 45000, 110000, 260000][ri];
  return Math.round(base * (si+1) * 0.9);
}

/* ---------- 品质色阶：8 阶（档案 Part Two 颜色体系） ---------- */
const QUALITY = [
  { name:'凡品', color:'#b8b8b8', mult:1.0 },
  { name:'灵品', color:'#4ade80', mult:1.6 },
  { name:'宝品', color:'#38bdf8', mult:2.6 },
  { name:'王品', color:'#a78bfa', mult:4.2 },
  { name:'帝品', color:'#fb923c', mult:6.8 },
  { name:'圣品', color:'#f472b6', mult:11 },
  { name:'仙品', color:'#facc15', mult:18 },
  { name:'神品', color:'#ef4444', mult:30 },
];
const GRADE_CHAIN = ['下品','中品','上品','极品','仙品']; // 低<中<高<峰<仙

/* ---------- 五灵根：品质 / 属性 / 强度（档案 Part Three） ---------- */
const ROOT_QUALITY = [
  { name:'单灵根·天灵根', mult:2.2, weight:6,  desc:'修炼×2.2 · 专精极强' },
  { name:'双灵根',       mult:1.5, weight:22, desc:'修炼×1.5' },
  { name:'三灵根',       mult:1.1, weight:30, desc:'修炼×1.1' },
  { name:'四灵根',       mult:0.8, weight:24, desc:'修炼×0.8' },
  { name:'五灵根·石灵根', mult:0.55,weight:14, desc:'修炼×0.55 · 废柴开局' },
  { name:'十元混沌灵根', mult:0.9, weight:4,  desc:'修炼×0.9 · 上限最高 · 可升混沌' },
];
const ELEMENTS = ['金','木','水','火','土'];
const ELEMENT_COLOR = { '金':'#facc15','木':'#4ade80','水':'#38bdf8','火':'#f97316','土':'#d6a35c' };
/* 五行生克：生 +30%，克 +45%，被克 -25%（档案融合系数） */
const WUXING = {
  '金':{生:'水',克:'木'}, '木':{生:'火',克:'土'}, '水':{生:'木',克:'火'},
  '火':{生:'土',克:'金'}, '土':{生:'金',克:'水'},
};
function wuxingMult(atkEl, defEl){
  if(!atkEl || !defEl) return 1;
  if(WUXING[atkEl] && WUXING[atkEl].克===defEl) return 1.45;
  if(WUXING[atkEl] && WUXING[atkEl].生===defEl) return 1.30;
  if(WUXING[defEl] && WUXING[defEl].克===atkEl) return 0.75;
  return 1;
}

/* ---------- 金手指：随机赋予（档案 Part Three） ---------- */
const GOLDEN_FINGERS = [
  { id:'chaos_orb', name:'混沌珠',   icon:'gf_chaos_orb', desc:'修炼经验 +60% · 每次突破神识额外×1.5', fx:{exp:1.6} },
  { id:'devour',    name:'吞噬体',   icon:'gf_devour', desc:'击杀回复 8% 气血 · 杀戮业力增长更快', fx:{lifesteal:0.08} },
  { id:'thunder',   name:'雷灵体',   icon:'gf_thunder', desc:'暴击率 +15% · 暴击伤害×2', fx:{crit:0.15} },
  { id:'danfire',   name:'丹火体',   icon:'gf_danfire', desc:'炼丹成功率 +25% · 炼丹经验×2', fx:{alchemy:0.25} },
  { id:'swordbone', name:'剑骨',     icon:'gf_swordbone', desc:'攻击 +30% · 剑系功法伤害+40%', fx:{atk:1.3} },
  { id:'shadow',    name:'隐匿诀',   icon:'gf_shadow', desc:'潜行：怪物仇恨范围 -50% · 伪装成功率+30%', fx:{stealth:0.5} },
  { id:'spirit_eye',name:'灵眼',     icon:'gf_spirit_eye', desc:'神识 +50% · 探查怪物弱点（伤害+15%）', fx:{spi:1.5} },
  { id:'stone_body',name:'石灵体',   icon:'gf_stone_body', desc:'防御 +40% · 受击减伤 15%', fx:{def:1.4} },
];

/* ---------- 功法（技能）：自由搭配（档案 Part Three 战斗） ---------- */
const SKILLS = [
  { id:'fireball', name:'火球术',   icon:'skill_fireball', el:'火', mp:12, cd:2.5, dmg:1.8, range:260, desc:'火系单体 · 造成 180% 攻击伤害' },
  { id:'sword',    name:'御剑术',   icon:'skill_sword', el:'金', mp:18, cd:4,   dmg:2.6, range:300, desc:'剑系单体 · 260% 攻击伤害' },
  { id:'thunder',  name:'雷霆万钧', icon:'skill_thunder', el:'金', mp:30, cd:8,   dmg:1.2, range:200, aoe:110, desc:'范围雷击 · 120% 伤害并麻痹' },
  { id:'heal',     name:'回春术',   icon:'skill_heal', el:'木', mp:25, cd:10,  heal:0.35, desc:'回复 35% 气血' },
  { id:'frost',    name:'寒冰诀',   icon:'skill_frost', el:'水', mp:20, cd:6,   dmg:1.0, range:240, slow:3, desc:'冰冻减速 3 秒' },
  { id:'burst',    name:'金丹爆发', icon:'skill_burst', el:'火', mp:50, cd:18,  dmg:4.5, range:280, aoe:130, desc:'终极爆发 · 450% 伤害（金丹解锁）' },
  { id:'dodge',    name:'虚空步',   icon:'skill_dodge', el:'土', mp:10, cd:5,   dash:150, desc:'闪现位移 · 无敌帧' },
];

/* ---------- 物品 ---------- */
const ITEMS = {
  spirit_stone: { name:'灵石', icon:'spirit_stone', type:'货币', q:1, desc:'修仙界通用货币' },
  herb_low:  { name:'灵草·青芽草', icon:'herb_low', type:'材料', q:1, desc:'炼丹基础材料' },
  herb_mid:  { name:'灵草·紫芝',   icon:'herb_mid', type:'材料', q:2, desc:'炼丹中阶材料' },
  herb_high: { name:'灵草·龙涎草', icon:'herb_high', type:'材料', q:3, desc:'炼丹高阶材料' },
  ore_low:   { name:'灵矿·玄铁',   icon:'ore_low', type:'材料', q:1, desc:'炼器基础材料' },
  ore_mid:   { name:'灵矿·寒铁',   icon:'ore_mid', type:'材料', q:2, desc:'炼器中阶材料' },
  ore_high:  { name:'灵矿·星辰铁', icon:'ore_high', type:'材料', q:3, desc:'炼器高阶材料' },
  pill_exp:  { name:'聚气丹', icon:'pill_exp', type:'丹药', q:1, desc:'服用 +150 修炼经验' },
  pill_heal: { name:'回气丹', icon:'pill_heal', type:'丹药', q:1, desc:'回复 50% 气血' },
  pill_break: { name:'破境丹', icon:'pill_break', type:'丹药', q:2, desc:'突破成功率 +20%' },
  sword_wood:{ name:'木剑', icon:'sword_wood', type:'法器', q:0, atk:8, def:0, desc:'凡品法器' },
  sword_iron:{ name:'玄铁剑', icon:'sword_iron', type:'法器', q:1, atk:25, def:5, desc:'灵品法器' },
  sword_star:{ name:'星辰剑', icon:'sword_star', type:'法器', q:2, atk:70, def:15, desc:'宝品法器' },
  armor_cloth:{ name:'布衣', icon:'armor_cloth', type:'防具', q:0, atk:0, def:10, desc:'凡品防具' },
  armor_iron:{ name:'玄铁甲', icon:'armor_iron', type:'防具', q:1, atk:0, def:30, desc:'灵品防具' },
  armor_star:{ name:'星辰甲', icon:'armor_star', type:'防具', q:2, atk:5, def:80, desc:'宝品防具' },
  wine: { name:'灵酒', icon:'wine', type:'丹药', q:1, desc:'回复灵力 50%' },
  food: { name:'灵膳', icon:'food', type:'丹药', q:1, desc:'回复气血 25% · 辟谷' },
  talisman: { name:'火符', icon:'talisman', type:'材料', q:1, desc:'制符产物 · 可出售' },
  beast_core:{ name:'妖丹', icon:'beast_core', type:'材料', q:2, desc:'妖兽核心 · 炼器材料' },
  flame_seed:{ name:'异火种', icon:'flame_seed', type:'材料', q:3, desc:'稀有异火 · 炼丹大成' },
};

/* ---------- 副职业（档案 Part Three §4） ---------- */
const PROFESSIONS = [
  { id:'alchemy', name:'炼丹师', icon:'prof_alchemy', desc:'炼制丹药' },
  { id:'forge',   name:'炼器师', icon:'prof_forge', desc:'炼制法器' },
  { id:'talisman',name:'制符师', icon:'prof_talisman', desc:'绘制符箓' },
  { id:'brewer',  name:'酿酒师', icon:'prof_brewer', desc:'酿造灵酒' },
  { id:'chef',    name:'灵厨',   icon:'prof_chef', desc:'烹制灵膳' },
];
const PROF_TITLES = ['学徒','初级','中级','高级','大师','宗师'];
function profLevel(exp){ // 经验→等级 1-6
  const t=[0,100,300,700,1500,3000];
  let lv=1; for(let i=0;i<t.length;i++) if(exp>=t[i]) lv=i+1;
  return Math.min(6,lv);
}

/* ---------- 宗门职位（档案 Part Five） ---------- */
const SECT_RANKS = ['杂役','外门弟子','内门弟子','真传弟子','核心弟子','圣子','少主','宗主'];
const SECT_OFFICES = ['管事','长老','太上长老'];

/* ---------- 宗门任务（可重复接取，按接取后的进度结算） ---------- */
const SECT_TASKS = [
  { id:'t1', name:'捉拿青狼', kill:'wolf', count:3, reward:{contrib:10, stones:40} },
  { id:'t2', name:'巡视练武场', kill:'any',  count:6, reward:{contrib:15, stones:60} },
  { id:'t3', name:'采集灵草', herb:'herb_low', count:5, reward:{contrib:8, stones:25} },
];

/* ---------- 怪物 ---------- */
const MONSTERS = [
  { id:'hare',   name:'灵兔',   icon:'mon_hare', realm:0, stage:0, hp:0.35, atk:0.25, exp:8,   stones:[1,4],   drops:[['herb_low',0.6]], el:'木', spd:1.3 },
  { id:'wolf',   name:'青狼',   icon:'mon_wolf', realm:0, stage:2, hp:1.0, atk:0.9, exp:25,  stones:[5,15],  drops:[['herb_low',0.5],['beast_core',0.08]], el:'木', spd:1.15 },
  { id:'boar',   name:'铁鬃猪', icon:'mon_boar', realm:0, stage:4, hp:1.4, atk:0.8, exp:35,  stones:[8,20],  drops:[['herb_low',0.4],['ore_low',0.3]], el:'土', spd:0.9 },
  { id:'snake',  name:'青鳞蟒', icon:'mon_snake', realm:0, stage:7, hp:1.1, atk:1.1, exp:60,  stones:[15,35], drops:[['herb_mid',0.3],['beast_core',0.15]], el:'水', spd:1.0 },
  { id:'tiger',  name:'斑斓虎', icon:'mon_tiger', realm:1, stage:0, hp:1.3, atk:1.2, exp:120, stones:[30,70], drops:[['ore_mid',0.3],['beast_core',0.25]], el:'金', spd:1.2 },
  { id:'fox',    name:'九尾狐', icon:'mon_fox', realm:1, stage:2, hp:0.9, atk:1.3, exp:160, stones:[40,90], drops:[['herb_mid',0.4],['flame_seed',0.05]], el:'火', spd:1.25 },
  { id:'dragon', name:'蛟龙',   icon:'mon_dragon', realm:2, stage:0, hp:2.2, atk:1.6, exp:500, stones:[150,400], drops:[['ore_high',0.3],['beast_core',0.5],['flame_seed',0.12]], el:'水', spd:1.1, boss:true },
  { id:'phoenix',name:'火凤凰', icon:'mon_phoenix', realm:2, stage:2, hp:2.0, atk:1.8, exp:700, stones:[200,500], drops:[['flame_seed',0.3],['herb_high',0.4]], el:'火', spd:1.3, boss:true },
];

/* ---------- NPC ---------- */
const NPCS = [
  { id:'elder', name:'青云长老', icon:'npc_elder', role:'宗门长老', scene:'sect', x:480, y:300, color:'#38bdf8',
    dialog:'老夫青云子，青云宗长老。你可愿拜入我宗？', choices:[
      { t:'拜入青云宗', fx:'join_sect' },
      { t:'再考虑考虑', fx:'none' },
    ]},
  { id:'shop', name:'万宝楼掌柜', icon:'npc_shop', role:'商人', scene:'market', x:480, y:260, color:'#facc15',
    dialog:'客官，万宝楼什么都卖！灵草、灵矿、丹药、法器，应有尽有。', choices:[{ t:'打开商店', fx:'open_shop' },{ t:'离开', fx:'none' }]},
  { id:'alchemist', name:'丹痴', icon:'npc_alchemist', role:'炼丹师', scene:'alchemy', x:480, y:280, color:'#f97316',
    dialog:'炼丹之道，火候为先。你有灵草吗？老夫可教你炼丹。', choices:[{ t:'学习炼丹', fx:'open_alchemy' },{ t:'离开', fx:'none' }]},
  { id:'village_chief', name:'村长', icon:'npc_village', role:'村长', scene:'village', x:480, y:300, color:'#4ade80',
    dialog:'孩子，村外妖兽横行，你先去练武场练练手，再去宗门拜师吧。', choices:[{ t:'明白了', fx:'accept_quest:q1' },{ t:'离开', fx:'none' }]},
  { id:'guard', name:'守门弟子', icon:'npc_guard', role:'弟子', scene:'sect', x:480, y:520, color:'#a78bfa',
    dialog:'师弟，宗门任务板上有任务，做任务可得贡献与灵石。', choices:[{ t:'查看任务', fx:'open_tasks' },{ t:'离开', fx:'none' }]},
  { id:'innkeeper', name:'客栈老板', icon:'npc_innkeeper', role:'商人', scene:'market', x:300, y:420, color:'#f472b6',
    dialog:'住店打尖？还是要打听消息？', choices:[{ t:'休息恢复（10灵石）', fx:'rest' },{ t:'离开', fx:'none' }]},
];

/* ---------- 主线七幕（档案 Part Six 精简） ---------- */
const QUESTS = [
  { id:'q1', act:'第一幕', name:'村外妖兽', desc:'击败 3 只妖兽，保护村庄', type:'kill', target:'wolf', count:3, reward:{exp:80, stones:30} },
  { id:'q2', act:'第二幕', name:'拜入宗门', desc:'前往青云宗，拜入宗门', type:'talk', target:'elder', count:1, reward:{exp:120, stones:50} },
  { id:'q3', act:'第三幕', name:'宗门任务', desc:'完成 2 个宗门任务', type:'sect_task', count:2, reward:{exp:200, stones:100} },
  { id:'q4', act:'第四幕', name:'秘境探险', desc:'进入秘境，击败蛟龙', type:'kill', target:'dragon', count:1, reward:{exp:600, stones:300} },
  { id:'q5', act:'第五幕', name:'炼丹大成', desc:'炼制 3 颗丹药', type:'alchemy', count:3, reward:{exp:400, stones:200} },
  { id:'q6', act:'第六幕', name:'宗门大比', desc:'在演武场赢得 3 场胜利', type:'tournament', count:3, reward:{exp:800, stones:500} },
  { id:'q7', act:'第七幕', name:'渡劫飞升', desc:'突破至渡劫大圆满，飞升仙界', type:'realm', count:8, reward:{exp:0, stones:0} },
];

/* ---------- 场景（档案 Appendix E §E.5：10 场景） ---------- */
const SCENES = {
  village:  { name:'新手村',   sub:'L_NewbieVillage',  w:1200, h:800,  bg:'#1a2e1a', floor:'#243d24', portals:[{to:'sect',x:1150,y:400,label:'前往青云宗'},{to:'planet',x:60,y:400,label:'前往大地'}], monsters:[], desc:'120m×120m · 出生地' },
  planet:   { name:'大地',     sub:'P_Planet',         w:Infinity, h:Infinity, bg:'#0a1a2a', floor:'#0a1a2a', portals:[], monsters:[], desc:'大陆约 1000 平方公里 · 四面无尽之海 · 1 格 = 10 米' },
  sect:     { name:'青云宗',   sub:'L_SectGate',       w:1400, h:900,  bg:'#1a2332', floor:'#232f45', portals:[{to:'village',x:50,y:450,label:'返回新手村'},{to:'cave',x:700,y:60,label:'前往洞府'},{to:'training',x:1350,y:450,label:'前往练武场'},{to:'market',x:700,y:850,label:'前往坊市'},{to:'tournament',x:300,y:60,label:'前往演武场'}], monsters:[], desc:'140m×140m · 宗门' },
  cave:     { name:'洞府',     sub:'L_Cave',           w:800,  h:600,  bg:'#101820', floor:'#16202c', portals:[{to:'sect',x:750,y:300,label:'返回青云宗'},{to:'breakthrough',x:60,y:300,label:'前往渡劫台'}], monsters:[], desc:'36m×36m · 修炼静室 · 灵气浓郁' },
  training: { name:'练武场',   sub:'L_TrainingGround', w:1100, h:750,  bg:'#2e1a1a', floor:'#3d2424', portals:[{to:'sect',x:50,y:375,label:'返回青云宗'},{to:'secret',x:1050,y:80,label:'前往秘境'}], monsters:['wolf','boar','snake','tiger'], desc:'80m×80m · 妖兽横行' },
  market:   { name:'坊市',     sub:'L_MarketTown',     w:1300, h:850,  bg:'#2e2a1a', floor:'#3d3824', portals:[{to:'sect',x:50,y:425,label:'返回青云宗'},{to:'alchemy',x:1250,y:425,label:'前往炼丹房'}], monsters:[], desc:'160m×160m · 交易' },
  alchemy:  { name:'炼丹房',   sub:'L_AlchemyRoom',    w:800,  h:600,  bg:'#2e1a10', floor:'#3d2416', portals:[{to:'market',x:50,y:300,label:'返回坊市'}], monsters:[], desc:'24m×24m · 炼丹' },
  secret:   { name:'秘境',     sub:'L_SecretRealm',    w:1500, h:1000, bg:'#1a1030', floor:'#241640', portals:[{to:'training',x:750,y:950,label:'离开秘境'}], monsters:['fox','dragon','phoenix'], desc:'300m×300m · 危险与机缘' },
  tournament:{ name:'演武场',  sub:'L_Tournament',     w:1100, h:750,  bg:'#301a2e', floor:'#402440', portals:[{to:'sect',x:50,y:375,label:'返回青云宗'}], monsters:[], desc:'100m×100m · 宗门大比' },
  breakthrough:{ name:'渡劫台', sub:'L_Breakthrough',  w:900,  h:650,  bg:'#0a0a20', floor:'#141432', portals:[{to:'sect',x:450,y:600,label:'返回青云宗'}], monsters:[], desc:'60m×60m · 天劫' },
};

/* ---------- 随机姓名（随机主角） ---------- */
const SURNAMES = ['林','苏','楚','萧','叶','陆','顾','沈','江','唐','秦','白','云','风','月','星'];
const GIVEN = ['尘','凡','玄','阳','子','墨','离','歌','澈','渊','霄','辰','烬','澜','枫','雪','霜','雷','炎','冰'];
const ORIGINS = ['山村孤儿','世家旁支','商贾之子','渔村少年','矿奴之后','书香门第','猎户之子','流浪儿'];

function randomName(){ return SURNAMES[Math.floor(Math.random()*SURNAMES.length)] + GIVEN[Math.floor(Math.random()*GIVEN.length)]; }
function rollRoot(){
  const total = ROOT_QUALITY.reduce((s,r)=>s+r.weight,0);
  let roll = Math.random()*total, qi=0;
  for(let i=0;i<ROOT_QUALITY.length;i++){ roll-=ROOT_QUALITY[i].weight; if(roll<=0){qi=i;break;} }
  const count = [1,2,3,4,5,10][qi];
  const els = [];
  if(qi===5){ els.push(...ELEMENTS); }
  else { const pool=[...ELEMENTS]; for(let i=0;i<count;i++){ const j=Math.floor(Math.random()*pool.length); els.push(pool.splice(j,1)[0]); } }
  const strengths = els.map(()=> 3+Math.floor(Math.random()*8)); // 3-10
  return { qualityIdx:qi, elements:els, strengths };
}
