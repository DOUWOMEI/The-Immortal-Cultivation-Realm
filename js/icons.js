/* Icon map. Every icon is original AI-generated artwork (see docs/AIGeneration/ASSET_LOG.md).
   The former third-party vector set has been removed; ICON_PATHS is intentionally empty. */
'use strict';
const ICON_PATHS = {};
/* Full-colour AI-generated art (assets/art/icons). Every icon key is drawn from this map;
   rights status is recorded in docs/AIGeneration/ASSET_LOG.md. */
const ICON_RASTER = {
  mon_wolf: 'assets/art/icons/mon_wolf.png',
  mon_boar: 'assets/art/icons/mon_boar.png',
  mon_snake: 'assets/art/icons/mon_snake.png',
  mon_tiger: 'assets/art/icons/mon_tiger.png',
  mon_fox: 'assets/art/icons/mon_fox.png',
  mon_hare: 'assets/art/icons/mon_hare.png',
  spirit_stone: 'assets/art/icons/spirit_stone.png',
  herb_low: 'assets/art/icons/herb_low.png',
  pill_exp: 'assets/art/icons/pill_exp.png',
  sword_iron: 'assets/art/icons/sword_iron.png',
  armor_iron: 'assets/art/icons/armor_iron.png',
  skill_fireball: 'assets/art/icons/skill_fireball.png',
  skill_sword: 'assets/art/icons/skill_sword.png',
  skill_thunder: 'assets/art/icons/skill_thunder.png',
  skill_heal: 'assets/art/icons/skill_heal.png',
  skill_frost: 'assets/art/icons/skill_frost.png',
  skill_dodge: 'assets/art/icons/skill_dodge.png',
  npc_elder: 'assets/art/icons/npc_elder.png',
  npc_shop: 'assets/art/icons/npc_shop.png',
  npc_alchemist: 'assets/art/icons/npc_alchemist.png',
  npc_guard: 'assets/art/icons/npc_guard.png',
  npc_innkeeper: 'assets/art/icons/npc_innkeeper.png',
  npc_village: 'assets/art/icons/npc_village.png',
  ui_portal: 'assets/art/icons/ui_portal.png',
  ui_meditate: 'assets/art/icons/ui_meditate.png',
  ui_furnace: 'assets/art/icons/ui_furnace.png',
  ui_tribulation: 'assets/art/icons/ui_tribulation.png',
  ui_arena: 'assets/art/icons/ui_arena.png',
  ui_coins: 'assets/art/icons/ui_coins.png',
  ui_tasks: 'assets/art/icons/ui_tasks.png',
  ui_house: 'assets/art/icons/ui_house.png',
  ui_tree: 'assets/art/icons/ui_tree.png',
  ui_shrine: 'assets/art/icons/ui_shrine.png',
  ui_rock: 'assets/art/icons/ui_rock.png',
  ui_gate: 'assets/art/icons/ui_gate.png',
  herb_mid: 'assets/art/icons/herb_mid.png',
  herb_high: 'assets/art/icons/herb_high.png',
  ore_low: 'assets/art/icons/ore_low.png',
  ore_mid: 'assets/art/icons/ore_mid.png',
  ore_high: 'assets/art/icons/ore_high.png',
  pill_heal: 'assets/art/icons/pill_heal.png',
  pill_break: 'assets/art/icons/pill_break.png',
  sword_wood: 'assets/art/icons/sword_wood.png',
  sword_star: 'assets/art/icons/sword_star.png',
  armor_cloth: 'assets/art/icons/armor_cloth.png',
  armor_star: 'assets/art/icons/armor_star.png',
  wine: 'assets/art/icons/wine.png',
  food: 'assets/art/icons/food.png',
  beast_core: 'assets/art/icons/beast_core.png',
  flame_seed: 'assets/art/icons/flame_seed.png',
  skill_burst: 'assets/art/icons/skill_burst.png',
  npc_player: 'assets/art/icons/npc_player.png',
  mon_dragon: 'assets/art/icons/mon_dragon.png',
  mon_phoenix: 'assets/art/icons/mon_phoenix.png',
  prof_alchemy: 'assets/art/icons/prof_alchemy.png',
  prof_forge: 'assets/art/icons/prof_forge.png',
  prof_talisman: 'assets/art/icons/prof_talisman.png',
  prof_brewer: 'assets/art/icons/prof_brewer.png',
  prof_chef: 'assets/art/icons/prof_chef.png',
  gf_chaos_orb: 'assets/art/icons/gf_chaos_orb.png',
  gf_devour: 'assets/art/icons/gf_devour.png',
  gf_thunder: 'assets/art/icons/gf_thunder.png',
  gf_danfire: 'assets/art/icons/gf_danfire.png',
  gf_swordbone: 'assets/art/icons/gf_swordbone.png',
  gf_shadow: 'assets/art/icons/gf_shadow.png',
  gf_spirit_eye: 'assets/art/icons/gf_spirit_eye.png',
  gf_stone_body: 'assets/art/icons/gf_stone_body.png',
  talisman: 'assets/art/icons/talisman.png',
};
/* Inline SVG markup for HTML panels (tinted by `color`). */
function iconSVG(key, color = '#e2e8f0', size = 24){
  if(ICON_RASTER[key]) return `<img class="ico" src="${ICON_RASTER[key]}" width="${size}" height="${size}" alt="" style="border-radius:4px">`;
  const ds = ICON_PATHS[key];
  if(!ds) return '';
  const paths = ds.map(d => `<path d="${d}"/>`).join('');
  return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 512 512" fill="${color}" aria-hidden="true">${paths}</svg>`;
}
/* Data URL for drawing on the canvas. */
const _iconImgCache = {};
function iconImage(key, color = '#e2e8f0'){
  const id = key + '|' + color;
  if(_iconImgCache[id]) return _iconImgCache[id];
  if(ICON_RASTER[key]){ const r = new Image(); r.src = ICON_RASTER[key]; _iconImgCache[id] = r; return r; }
  const ds = ICON_PATHS[key]; if(!ds) return null;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="${color}">` +
    ds.map(d => `<path d="${d}"/>`).join('') + `</svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  _iconImgCache[id] = img;
  return img;
}
function drawIcon(ctx, key, x, y, size, color){
  const img = iconImage(key, color);
  if(img && img.complete && img.naturalWidth) ctx.drawImage(img, x - size/2, y - size/2, size, size);
}
