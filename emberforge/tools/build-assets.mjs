// Builds compact game asset packs from the CC0 KayKit packs (+ CC-BY Fox) with gltf-transform.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, dedup, meshopt, mergeDocuments, unpartition, weld, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'node:fs';
import path from 'node:path';

const SRC = process.argv[2];
const OUT = process.argv[3];
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const ADV = `${SRC}/adv/addons/kaykit_character_pack_adventures`;
const SKL = `${SRC}/skel/addons/kaykit_character_pack_skeletons`;
const HEX = `${SRC}/hex/addons/kaykit_medieval_hexagon_pack/Assets/gltf`;
const DUN = `${SRC}/dun/addons/kaykit_dungeon_remastered/Assets/gltf`;
const HAL = `${SRC}/hal/addons/kaykit_halloween_bits/Assets/gltf`;

function dropOrphans(doc) {
  for (const a of doc.getRoot().listAccessors()) if (a.listParents().filter((p) => p.propertyType !== 'Root').length === 0) a.dispose();
}
async function finish(doc, file) {
  dropOrphans(doc);
  await doc.transform(dedup(), prune({ keepLeaves: false }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, doc);
  console.log(path.basename(file), (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
}

// ---- characters (no animations)
fs.mkdirSync(`${OUT}/chars`, { recursive: true });
const chars = { Knight: `${ADV}/Characters/gltf/Knight.glb`, Rogue_Hooded: `${ADV}/Characters/gltf/Rogue_Hooded.glb`, Rogue: `${ADV}/Characters/gltf/Rogue.glb`, Barbarian: `${ADV}/Characters/gltf/Barbarian.glb`, Mage: `${ADV}/Characters/gltf/Mage.glb`,
  Skeleton_Warrior: `${SKL}/Characters/gltf/Skeleton_Warrior.glb`, Skeleton_Mage: `${SKL}/Characters/gltf/Skeleton_Mage.glb`, Skeleton_Rogue: `${SKL}/Characters/gltf/Skeleton_Rogue.glb`, Skeleton_Minion: `${SKL}/Characters/gltf/Skeleton_Minion.glb` };
for (const [name, f] of Object.entries(chars)) {
  const doc = await io.read(f);
  for (const a of doc.getRoot().listAnimations()) { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((sm) => { sm.getInput()?.dispose(); sm.getOutput()?.dispose(); sm.dispose(); }); a.dispose(); }
  await finish(doc, `${OUT}/chars/${name}.glb`);
}

// ---- shared animation library
const KEEP = ['Idle', 'Idle_Combat', '2H_Melee_Idle', 'Running_A', 'Running_B', 'Walking_A', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', '1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab',
  '1H_Melee_Attack_Jump_Chop', '2H_Melee_Attack_Chop', '2H_Melee_Attack_Spin', '2H_Melee_Attack_Slice', '2H_Melee_Attack_Stab', '1H_Ranged_Shoot', '2H_Ranged_Shoot', '2H_Ranged_Aiming', 'Spellcast_Shoot', 'Spellcast_Raise',
  'Spellcast_Long', 'Spellcast_Summon', 'Hit_A', 'Hit_B', 'Death_A', 'Death_B', 'Cheer', 'Block', 'Dodge_Forward', 'Spawn_Ground', 'Throw', 'Use_Item', 'Interact'];
{
  const doc = await io.read(`${SKL}/Characters/gltf/Skeleton_Warrior.glb`);
  for (const a of doc.getRoot().listAnimations()) {
    if (!KEEP.includes(a.getName())) { a.listChannels().forEach((c) => c.dispose()); a.listSamplers().forEach((sm) => sm.dispose()); a.dispose(); continue; }
    for (const c of a.listChannels()) {
      const node = c.getTargetNode(), nm = node ? node.getName() : '';
      const helper = /IK|control-|^root$|^Rig$/.test(nm);
      const path = c.getTargetPath();
      if (helper || path === 'scale' || (path === 'translation' && nm !== 'hips')) { const sm = c.getSampler(); c.dispose(); if (sm) sm.dispose(); }
    }
  }
  for (const n of doc.getRoot().listNodes()) { if (n.getMesh()) n.setMesh(null); if (n.getSkin()) n.setSkin(null); }
  for (const m of doc.getRoot().listMeshes()) m.dispose();
  for (const s of doc.getRoot().listSkins()) s.dispose();
  dropOrphans(doc);
  await doc.transform(prune({ keepLeaves: true }), resample({ tolerance: 0.0005 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(`${OUT}/anims.glb`, doc);
  console.log('anims.glb', (fs.statSync(`${OUT}/anims.glb`).size / 1024).toFixed(0) + ' KB', doc.getRoot().listAnimations().length, 'clips');
}

// ---- props pack: every source scene becomes a named node under one scene
async function pack(outName, list) {
  const target = await io.read(list[0][1]);
  const scene = target.getRoot().listScenes()[0];
  const first = target.createNode(list[0][0]);
  for (const c of scene.listChildren()) { scene.removeChild(c); first.addChild(c); }
  scene.addChild(first);
  for (const [key, f] of list.slice(1)) {
    const src = await io.read(f);
    const map = mergeDocuments(target, src);
    const sScene = map.get(src.getRoot().listScenes()[0]);
    const holder = target.createNode(key);
    for (const c of sScene.listChildren()) { sScene.removeChild(c); holder.addChild(c); }
    scene.addChild(holder);
    sScene.dispose();
  }
  for (const s of target.getRoot().listScenes()) if (s !== scene) s.dispose();
  await target.transform(unpartition());
  await finish(target, `${OUT}/${outName}`);
}
const hexN = (n) => [n, `${HEX}/decoration/nature/${n}.gltf`];
const hexP = (n) => [n, `${HEX}/decoration/props/${n}.gltf`];
const hexB = (n, c) => [n, `${HEX}/buildings/${c}/${n}.gltf`];
const dun = (n) => [n, fs.existsSync(`${DUN}/${n}.gltf.glb`) ? `${DUN}/${n}.gltf.glb` : `${DUN}/${n}.glb`];
const hal = (n) => [n, `${HAL}/${n}.gltf`];
const skw = (n) => [n, `${SKL}/Assets/gltf/${n}.gltf`];
await pack('nature.glb', [
  ...['tree_single_A', 'tree_single_B', 'trees_A_large', 'trees_A_medium', 'trees_A_small', 'trees_B_large', 'trees_B_medium', 'rock_single_A', 'rock_single_B', 'rock_single_C', 'rock_single_D', 'rock_single_E',
    'hill_single_A', 'hill_single_B', 'mountain_A', 'mountain_B', 'mountain_C', 'mountain_A_grass_trees', 'mountain_C_grass', 'cloud_big', 'cloud_small', 'waterplant_A', 'waterlily_A'].map(hexN),
  ...['barrel', 'crate_A_big', 'tent', 'flag_red', 'weaponrack', 'sack', 'resource_stone', 'wheelbarrow', 'target', 'resource_lumber'].map(hexP),
  ['fence_wood_straight', `${HEX}/buildings/neutral/fence_wood_straight.gltf`], ['wall_straight', `${HEX}/buildings/neutral/wall_straight.gltf`],
]);
await pack('buildings.glb', [hexB('building_home_A_blue', 'blue'), hexB('building_home_B_red', 'red'), hexB('building_windmill_yellow', 'yellow'), hexB('building_tower_A_green', 'green'),
  hexB('building_well_blue', 'blue'), hexB('building_tavern_red', 'red'), hexB('building_church_yellow', 'yellow'), hexB('building_blacksmith_red', 'red'), hexB('building_castle_blue', 'blue'),
  hexB('building_market_green', 'green'), hexB('building_mine_red', 'red'), hexB('building_watermill_yellow', 'yellow')]);
await pack('dungeon.glb', ['chest', 'chest_gold', 'torch_lit', 'banner_patternA_red', 'banner_patternB_blue', 'pillar_decorated', 'pillar', 'coin_stack_medium', 'barrel_large', 'crates_stacked', 'candle_triple'].map(dun));
await pack('spooky.glb', ['gravestone', 'grave_A', 'tree_dead_large', 'tree_dead_medium', 'lantern_standing', 'crypt', 'shrine_candles', 'post_skull', 'fence_broken', 'pumpkin_orange_jackolantern', 'skull',
  'ribcage', 'tree_pine_orange_large', 'tree_pine_yellow_large', 'arch_gate', 'candle_triple', 'bone_A'].map(hal));
await pack('skelgear.glb', ['Skeleton_Blade', 'Skeleton_Axe', 'Skeleton_Staff', 'Skeleton_Crossbow', 'Skeleton_Shield_Small_A', 'Skeleton_Shield_Large_A', 'Skeleton_Arrow'].map(skw));
{
  const doc = await io.read(`${SRC}/fox.glb`);
  await finish(doc, `${OUT}/fox.glb`);
}
