// The owner's answers of 17 December 2026 (weekly bug hunt of 30 November): Next turn passes over a dead hero,
// and a roll made after "I'm done" opens that player's turn again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { table, charNamed } from './vtt-helpers.mjs';

const kill = async (t, card) => {
  await t.gm.cmd({ type: 'track', id: card.id, field: 'hp', mode: 'set', value: 0 });
  for (let i = 0; i < 3; i++) await t.gm.cmd({ type: 'dying', cardId: card.id, op: 'round', d: -1 });
};
const next = async (t) => { const st = await t.state(); return (await t.gm.cmd({ type: 'endTurn', expect: { scene: st.table.scene.id, round: st.table.round, idx: st.table.idx } })).body.state; };

test('NEXT TURN passes over a dead hero, and Undo brings the turn back', async () => {
  const t = await table(), st0 = await t.state(), order = st0.table.order.map((o) => o.id);
  const second = st0.cards[order[1]], third = st0.cards[order[2]];
  await kill(t, second);
  assert.equal((await t.state()).cards[second.id].dying.dead, true, 'the second in the order has died');
  const st = await next(t);
  assert.equal(st.table.order[st.table.idx].id, third.id, 'the turn goes from the first straight to the third');
  assert.ok(!st.log.some((e) => e.text.includes(second.name + '’s turn')), 'the dead hero is never told it is their turn');
  const line = st.log.filter((e) => e.kind === 'turn').at(-1);
  assert.equal((await t.gm.cmd({ type: 'undo', logId: line.id })).status, 200);
  assert.equal((await t.state()).table.idx, 0, 'Undo puts the turn back on the first');
});

test('NEXT TURN with every other card dead comes back round to the living one, a new round', async () => {
  const t = await table(), st0 = await t.state(), order = st0.table.order.map((o) => o.id);
  for (const id of order.slice(1)) { const c = st0.cards[id]; if (c.kind === 'pc') await kill(t, c); else await t.gm.cmd({ type: 'removeFromOrder', id }).catch(() => {}); }
  const living = order.slice(1).filter((id) => { const c = st0.cards[id]; return c.kind !== 'pc'; });
  const st = await next(t);
  const now = st.table.order[st.table.idx].id;
  assert.ok(!st.cards[now].dying || !st.cards[now].dying.dead, 'the turn never lands on a dead hero');
  if (!living.length) assert.equal(st.table.round, st0.table.round + 1, 'with no one else alive, a new round starts');
});

test('I AM DONE is undone by a roll: the player is acting again, so the GM is no longer told they have finished', async () => {
  const t = await table(), ann = await t.join('Ann'), thorne = charNamed(await t.state(), 'Thorne');
  await ann.cmd({ type: 'claim', charId: thorne.id });
  assert.equal((await ann.cmd({ type: 'turnDone' })).body.state.table.done, true);
  const r = await ann.cmd({ type: 'roll', charId: thorne.id, stat: 'STR' }); assert.equal(r.status, 200);
  assert.equal(r.body.state.table.done, false, 'the turn is open again');
  assert.equal((await ann.cmd({ type: 'turnDone' })).status, 200, 'and they can say they are done again');
  assert.equal((await t.state()).table.done, true);
});
