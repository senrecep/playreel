// Names that are real, rude or false, and a card of points. Run: node names.test.mjs
import assert from 'node:assert/strict';
import { believeCard, signCard } from './src/card.ts';
import { foldOf, readName } from './src/names.ts';

const list = { rude: 'shit,SH1T,s.h.i.t,Big Cock,cock69,xXfuckXx,Fück,n1gger', taken: 'Admin,ADMİN,Support 1,The Admin,Admin Team,Game Support,Adm1n,My Game,mygame help', name: ',a,<b>,a_b,ab\u202ecd,\u0410yse,\u1d00y\u1d07,more than sixteen',
  undefined: 'Hancock,Cockburn,Scunthorpe,Takeshita,Shittu,Slutskaya,Whitler,Nazir,Penistone,Cumming,Babitch,Stef Uckermann,Wankel,Nguyễn,Şık Ömer,Ali O’Hara,Łukasz,Supporter,Team Game,Steam Fan,1453,Mr. T' };
for (const [wrong, names] of Object.entries(list)) for (const name of names.split(',')) assert.equal(String(readName(name).wrong), wrong, name);
assert.equal(foldOf('Ayşe Işık'), foldOf('AYSE-ISIK'));

const card = await signCard('ann', 120, 'key');
for (const [points, ...said] of [[120, card, 'ann', 'key'], [0, card, 'bob', 'key'], [0, card, 'ann', 'other'], [0, card, 'ann'], [0, card.replace('120', '900'), 'ann', 'key'], [0, '120', 'ann', 'key'], [0, null, 'ann', 'key']]) {
  assert.equal(await believeCard(...said), points);
}
console.log('ok');
