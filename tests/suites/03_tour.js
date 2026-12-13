/* Welcome tour: swipe gestures, tappable dots, keyboard. */
const { test, assert } = require('../run');
test('tour pages turn with a swipe, a flick and the dots', async ({ boot }) => {
  const { ctx, p, errors } = await boot();
  await p.evaluate(() => Lumen.onboard.start()); await p.waitForSelector('#tour .tr-body');
  const step = () => p.evaluate(() => document.querySelector('#tour .tr-count').textContent);
  assert((await step()).startsWith('1 /'), 'starts at 1');
  const swipe = async (from, to, steps) => { await p.mouse.move(from, 320); await p.mouse.down(); await p.mouse.move((from + to) / 2, 322, { steps }); await p.mouse.move(to, 324, { steps }); await p.mouse.up(); await p.waitForTimeout(450); };
  await swipe(300, 60, 8); assert((await step()).startsWith('2 /'), 'swipe left -> next: ' + await step());
  await swipe(300, 270, 2); assert((await step()).startsWith('2 /'), 'small drag snaps back');
  await swipe(60, 300, 8); assert((await step()).startsWith('1 /'), 'swipe right -> back');
  await swipe(60, 300, 8); assert((await step()).startsWith('1 /'), 'cannot go before the first page');
  await p.click('#tour .tr-dots button[data-dot="3"]'); await p.waitForTimeout(400); assert((await step()).startsWith('4 /'), 'dot jumps');
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(450); assert((await step()).startsWith('5 /'), 'arrow key');
  await p.click('#tour .tr-skip'); await p.waitForTimeout(400); assert(!(await p.$('#tour')), 'skipped'); assert(!errors.length, errors.join(' | ')); await ctx.close();
});
