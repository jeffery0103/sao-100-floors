import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { folk } from '../docs/demos/floor-024/folk-places.js';
import { folkLines } from '../docs/demos/floor-024/folk-lines.js';
import { candidates, lineFor, talkToFolk } from '../docs/demos/floor-024/folk-talk.js';

const ids = folk.map(p => p.file.match(/folk_(\w+)\.glb/)[1]);
const none = new Set(), channel = new Set(['flag_f024_channel_open']), both = new Set(['flag_f024_channel_open','flag_f024_bellback_defeated']);

test('all eight townspeople have lines for every weather, hour and the fallback', () => {
  assert.deepEqual([...ids].sort(),Object.keys(folkLines).sort());
  assert.equal(ids.length,8);
  for (const id of ids) for (const hours of [7,14,20]) for (const weather of ['clear','light_rain','lake_fog']) {
    const list = candidates(id,{hours,weather});
    assert.ok(list.length >= 2 && list.every(l => l.text),`${id} ${hours} ${weather}`);
  }
});

test('the line follows the weather and the hour, both matches first, and is the one in the document', () => {
  const doc = readFileSync(new URL('../floors/floor-024/folk-dialogue.md',import.meta.url),'utf8');
  const said = (id,hours,weather,n = 0) => lineFor(id,{hours,weather},n).text;
  assert.equal(said('fisher',8,'clear'),'日頭一照，魚都躲到船底吃早飯去啦。');
  assert.equal(said('fisher',14,'light_rain'),'雨點打得浮子直跳，害我白提了八回竿。');
  // Fog at noon fits the fog line by weather and the rain line by hour: both are offered in turn.
  assert.deepEqual([0,1].map(n => said('fisher',14,'lake_fog',n)),['雨點打得浮子直跳，害我白提了八回竿。','霧裡聽見撲通一聲，這下誰也說不準那魚有多大了。']);
  assert.deepEqual([0,1].map(n => said('fisher',20,'clear',n)),['日頭一照，魚都躲到船底吃早飯去啦。','今晚這條留給我，肚裡那隻蝦還掛著我的鉤呢！']);
  assert.ok(['日頭一照，魚都躲到船底吃早飯去啦。','雨點打得浮子直跳，害我白提了八回竿。'].includes(said('fisher',8,'light_rain')));
  assert.equal(said('fisher',8,'clear',1),'沉沒舊城的屋簷下要是有道水紋越收越尖，快離水，裂帆鱸要跳了！');
  for (const id of ids) for (const {text} of folkLines[id].lines) assert.ok(doc.includes(text),text);
});

test('story lines follow the switches, the defeat lines win over the canal ones', () => {
  const first = on => candidates('child',{hours:14,weather:'clear',on})[0].text;
  assert.ok(!first(none).includes('側渠'));
  assert.equal(first(channel),'你看，我也挖了條側渠，小樹枝真的會自己轉彎！');
  // The defeat switch is defined in flags.js now, so its lines take effect and come first.
  assert.equal(first(both),'你打贏撞鐘背甲了，那我能在地圖頂上多畫一層樓嗎？');
  assert.ok(candidates('child',{hours:14,weather:'clear',on:both}).some(l => l.flag === 'flag_f024_bellback_defeated'));
  const seen = [0,1,2,3].map(n => lineFor('child',{hours:14,weather:'clear',on:channel},n).text);
  assert.equal(new Set(seen).size,4);
});

function stage(at, {hours = 14, weather = 'clear', on = none} = {}) {
  const player = {x:at[0],z:-at[1]}, clock = {time:{hours}}, calls = [];
  const quest = {target:() => null,inspect:() => calls.push('quest'),close:() => false,paused:() => false,update:() => ({weather}),view:() => ({prompt:null,dialog:null})};
  return {talk:talkToFolk({player,clock,flagsOn:() => on},quest),player,calls};
}

test('near a person the prompt appears, the key opens the dialogue and it pauses and closes', () => {
  const [{center:[x,y]}] = folk.filter(p => p.file.includes('fisher'));
  const {talk,calls,player} = stage([x+1.5,y],{weather:'light_rain',hours:14});
  talk.update(0);
  assert.equal(talk.target(),'folk-fisher');
  assert.deepEqual(talk.view().prompt,{target:'folk',label:'和漁夫說話'});
  talk.inspect();
  assert.equal(talk.paused(),true);
  const {dialog} = talk.view();
  assert.equal(dialog.title,'漁夫');
  assert.ok(dialog.text.includes('雨點打得浮子直跳') && dialog.note.startsWith('物品（售）'));
  assert.equal(calls.length,0);
  talk.close();
  assert.equal(talk.paused(),false);
  assert.equal(talk.view().dialog,null);
  player.x -= 20;
  assert.equal(talk.target(),null);
  assert.equal(talk.view().prompt,null);
});

test('nobody talks in the dark hours or from far away; the quest target comes first', () => {
  const [{center:[x,y]}] = folk.filter(p => p.file.includes('guard'));
  const [{center:[bx,by]}] = folk.filter(p => p.file.includes('baker'));
  assert.equal(stage([bx+1,by],{hours:23}).talk.target(),null);
  assert.equal(stage([bx+1,by],{hours:5}).talk.target(),null);
  assert.equal(stage([x+1,y],{hours:23}).talk.target(),'folk-guard'); // the guard keeps his post all night
  assert.equal(stage([x+6,y]).talk.target(),null);
  const inner = {target:() => 'map',inspect:() => 'quest',close:() => false,paused:() => false,update:() => ({}),view:() => ({prompt:{target:'map',label:'x'},dialog:null})};
  const first = talkToFolk({player:{x:x+1,z:-y},clock:{time:{hours:14}}},inner);
  assert.equal(first.target(),'map');
  assert.equal(first.inspect(),'quest');
  assert.equal(stage([x+1,y]).talk.target(),'folk-guard');
});
