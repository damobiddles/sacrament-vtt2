import {test,expect,newPage,makeTable,joinTable,claimHero,saved,state,prepareItem,rollPrepared} from './helpers.mjs';
import {axeContrast,bounded} from './contrast-lib.mjs';
test.setTimeout(60000);
async function setup(browser){const gm=await newPage(browser),p=await newPage(browser),code=await makeTable(gm);await joinTable(p,code,'Dice player');await claimHero(p,'Thorne');return {gm,p};}
async function attack(p,n){await p.locator('#cards .c',{hasText:'Pit Ghoul'}).click();await prepareItem(p);await p.locator('#strip input[data-phys]').fill(String(n));await rollPrepared(p);await saved(p);}
test('a hit tumbles over the scene and waits for damage instead of a dismissal timer',async({browser},info)=>{
 const {gm,p}=await setup(browser);await attack(p,15);
 const reveal=p.locator('#dice .reveal-result');await expect(reveal).toBeVisible();await expect(reveal).toContainText('HIT');await expect(p.locator('#dice .die.landed b')).toHaveText('15');
 expect(await bounded(p.locator('#dice').evaluate(el=>!!el.closest('#tablewrap')),3000,'dice over scene')).toBe(true);
 await expect(reveal.getByRole('button',{name:'Roll damage',exact:true})).toBeVisible();
 // Longer than the former spin/hold/fade interval: an intentional timed-behaviour assertion.
 await p.waitForTimeout(3200);await expect(reveal).toBeVisible();
 await gm.locator('#gmDie').selectOption('6');await gm.getByRole('button',{name:'Roll GM dice',exact:true}).click();await saved(gm);
 await expect.poll(async()=>(await state(p)).v).toBeGreaterThanOrEqual((await state(gm)).v);await expect(reveal).toContainText('HIT');
 await p.screenshot({path:info.outputPath('persistent-hit.png')});expect(await axeContrast(p)).toEqual([]);
 await reveal.getByRole('button',{name:'Roll damage',exact:true}).dblclick();await saved(p);await expect(reveal).toHaveCount(0);
 const s=await state(p),r=s.rolls.at(-1);expect(r.applied).toBeTruthy();expect(Object.values(s.cards).find(c=>c.name==='Pit Ghoul').hp.cur).toBe(Math.max(0,20-r.effort.total));expect(p.errors.concat(gm.errors)).toEqual([]);
});
test('reduced motion keeps a readable miss until Continue; Push is offered on the card as well as in Play',async({browser})=>{
 const {p}=await setup(browser);await p.emulateMedia({reducedMotion:'reduce'});await attack(p,2);
 await expect(p.locator('#dice .reveal-result')).toContainText('MISS');await expect(p.locator('#dice .die')).toHaveCount(0);
 await expect(p.locator('#dice .reveal-action')).toHaveText('Continue');if(await p.locator('#panel [data-do=push]:not([disabled])').count())await expect(p.locator('#dice .reveal-alt')).toContainText('Push: act again');await p.locator('#dice .reveal-action').click();await expect(p.locator('#dice .reveal-result')).toHaveCount(0);
 await expect(p.locator('#feed')).toContainText('MISS');expect(p.errors).toEqual([]);
});
/* Weekly bug hunt, 30 Nov: a successful plain check at an obstacle left only Continue on its card, while its Effort waited down in the strip.
   Like a hit, the card now waits for the next step and its button rolls the Effort, which goes onto the obstacle by itself (the owner, 2026-11-23). */
test('a successful check at an obstacle waits on its card for the Effort, and the card rolls it onto the obstacle',async({browser})=>{
 const {gm,p}=await setup(browser);
 await p.locator('#cards .c',{hasText:'Sealed Gate'}).first().click();await p.locator('#strip input[data-phys]').fill('16');await p.locator('#strip [data-do=check][data-stat=STR]').click();await saved(p);
 const reveal=p.locator('#dice .reveal-result');await expect(reveal).toContainText('SUCCESS');
 const roll=reveal.getByRole('button',{name:'Roll Effort',exact:true});await expect(roll).toBeVisible();await expect(reveal.locator('.reveal-action',{hasText:'Continue'})).toHaveCount(0);
 await roll.click();await saved(p);await expect(reveal).toHaveCount(0);
 const s=await state(p),r=s.rolls.at(-1),gate=Object.values(s.cards).find(c=>c.name==='The Sealed Gate');
 expect(r.applied).toBeTruthy();expect(r.effort.cat).toBe('basic');expect(gate.progress.cur).toBe(r.effort.total);expect(p.errors.concat(gm.errors)).toEqual([]);
});
/* Weekly bug hunt, 21 Dec: another player's result card stayed on everyone else's screen, over the next hero's turn, until they pressed Continue.
   It now goes when the turn moves on. Your own card still waits for you (a hit still waits for its damage). */
test('another player\'s result card is put away when the turn moves on; the roller\'s own card still waits',async({browser})=>{
 const gm=await newPage(browser),ann=await newPage(browser),bo=await newPage(browser),code=await makeTable(gm);
 await joinTable(ann,code,'Ann');await claimHero(ann,'Thorne');await joinTable(bo,code,'Bo');await claimHero(bo,'Wisp');
 await ann.locator('#strip input[data-phys]').fill('12');await ann.locator('#strip [data-do=check][data-stat=STR]').click();await saved(ann);
 await expect(bo.locator('#dice .reveal-result')).toContainText('SUCCESS');await expect(gm.locator('#dice .reveal-result')).toContainText('SUCCESS');
 await gm.locator('[data-do=endTurn]').first().click();await saved(gm);
 await expect(bo.locator('#dice .reveal-result')).toHaveCount(0);await expect(gm.locator('#dice .reveal-result')).toHaveCount(0);
 await expect(ann.locator('#dice .reveal-result')).toContainText('SUCCESS');
 expect(gm.errors.concat(ann.errors,bo.errors)).toEqual([]);
});
