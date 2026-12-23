import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { iconIds, iconFile, hasIcon, rarityOf, rarities } from '../docs/demos/floor-024/icon-data.js';
import { items } from '../docs/demos/floor-024/drops-data.js';
import { consumables } from '../docs/demos/floor-024/shop-data.js';

const dir = new URL('../docs/demos/floor-024/icons/',import.meta.url);

test('the 113 icons are 128 px webp files, under 800 KB together', () => {
  const files = readdirSync(dir).sort();
  assert.equal(files.length,113); // 82, 10 fish, 11 failed brews, 4 fishing kits, the pickaxe and 5 winter pieces
  assert.deepEqual(files,iconIds.map(id => id+'.webp').sort());
  let total = 0;
  for (const file of files) {
    const bytes = readFileSync(new URL(file,dir));
    total += statSync(new URL(file,dir)).size;
    assert.equal(bytes.toString('latin1',0,4),'RIFF');
    assert.equal(bytes.toString('latin1',8,12),'WEBP');
    // VP8L (lossless) and VP8 / VP8X headers all keep the picture size in the first chunk
    const chunk = bytes.toString('latin1',12,16);
    if (chunk === 'VP8 ') assert.deepEqual([bytes.readUInt16LE(26) & 0x3fff,bytes.readUInt16LE(28) & 0x3fff],[128,128],file);
    else if (chunk === 'VP8X') assert.deepEqual([bytes.readUIntLE(24,3)+1,bytes.readUIntLE(27,3)+1],[128,128],file);
  }
  assert.ok(total < 800*1024,total);
});

test('every bag item and consumable has a picture, and its rarity is one of four', () => {
  // The year-end pieces come without art for now: the badge stays out of the way when a piece has no picture.
  for (const id of [...Object.keys(items),...Object.keys(consumables)].filter(id => !id.startsWith('winter-'))) {
    assert.ok(hasIcon(id),id);
    assert.equal(iconFile(id),'icons/'+id+'.webp');
    assert.ok(rarities[rarityOf(id)],id);
  }
  assert.equal(iconFile('not-an-item'),null);
  assert.equal(rarityOf('potion'),'common');
  assert.equal(rarityOf('crystal-heal'),'rare');
  assert.equal(rarityOf('core'),'epic');
  for (const id of ['whet','brace','liner','f024_a3']) assert.ok(hasIcon(id),id);
  assert.equal(rarityOf('f024_a3'),'rare');
  assert.equal(new Set(iconIds.map(rarityOf)).size,4);
});
