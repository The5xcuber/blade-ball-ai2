import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateMatchReward,
  canParryBall,
  clampUsername,
  computeDeflectedSpeed,
  decodeSaveBase64,
  encodeSaveBase64,
  generateRoomCode,
  isStandoffActive,
  normalizeRoomCode,
  purchaseAbility,
  purchaseSword,
  speedToKmh,
  tallyMapVotes,
} from './rules';
import { DEFAULT_PROGRESS } from './types';

test('generateRoomCode produces 5 unambiguous uppercase chars', () => {
  const code = generateRoomCode();
  assert.equal(code.length, 5);
  assert.match(code, /^[A-Z2-9]{5}$/);
  assert.equal(/[OI01]/.test(code), false);
});

test('normalizeRoomCode strips invalid characters and uppercases', () => {
  assert.equal(normalizeRoomCode(' ab-9x2z '), 'AB9X2');
});

test('ball parry escalation scales with mode, standoff, and raging deflect', () => {
  const base = 20;
  const normal = computeDeflectedSpeed(base, 'classic', false, false);
  const standoff = computeDeflectedSpeed(base, 'classic', true, false);
  const raging = computeDeflectedSpeed(base, 'classic', false, true);
  assert.ok(normal > base);
  assert.ok(standoff > normal);
  assert.ok(raging > standoff);
  assert.equal(speedToKmh(25), 90);
});

test('1v1 Standoff triggers only when 2 fighters remain in 3+ fighter matches', () => {
  assert.equal(isStandoffActive(2, 4), true);
  assert.equal(isStandoffActive(3, 4), false);
  assert.equal(isStandoffActive(2, 2), false);
  assert.equal(isStandoffActive(1, 4), false);
});

test('canParryBall requires being targeted and within dynamic reach', () => {
  assert.equal(canParryBall(4.0, 20, true, false, false), true);
  assert.equal(canParryBall(4.0, 20, false, false, false), false);
  assert.equal(canParryBall(7.2, 20, true, false, false), false);
  assert.equal(canParryBall(7.2, 20, true, true, false), true);
});

test('tallyMapVotes counts votes and uses deterministic fallback', () => {
  const res = tallyMapVotes(['sakura', 'citadel', 'sakura', null]);
  assert.equal(res.winner, 'sakura');
  assert.equal(res.counts.sakura, 2);
  assert.equal(res.counts.citadel, 1);
  assert.equal(res.counts.colosseum, 0);

  const empty = tallyMapVotes([], 'citadel');
  assert.equal(empty.winner, 'citadel');
});

test('purchaseSword and purchaseAbility enforce coin balance and equip on unlock', () => {
  const poor = { ...DEFAULT_PROGRESS, coins: 100 };
  const failSword = purchaseSword(poor, 'broadsword');
  assert.equal(failSword.ok, false);
  assert.equal(failSword.progress.coins, 100);

  const rich = { ...DEFAULT_PROGRESS, coins: 500 };
  const buySword = purchaseSword(rich, 'broadsword');
  assert.equal(buySword.ok, true);
  assert.equal(buySword.progress.coins, 350);
  assert.equal(buySword.progress.equippedSword, 'broadsword');
  assert.ok(buySword.progress.unlockedSwords.includes('broadsword'));

  const buyAbility = purchaseAbility(buySword.progress, 'aegis_shield');
  assert.equal(buyAbility.ok, true);
  assert.equal(buyAbility.progress.coins, 150);
  assert.equal(buyAbility.progress.equippedAbility, 'aegis_shield');
});

test('Base64 save round-trip preserves progress and rejects corrupt input', () => {
  const custom = {
    ...DEFAULT_PROGRESS,
    username: 'SkyBlade',
    armorId: 'crimson',
    coins: 745,
    wins: 6,
    eliminations: 19,
    peakSpeedKmh: 214,
  };
  const encoded = encodeSaveBase64(custom);
  const decoded = decodeSaveBase64(encoded);
  assert.equal(decoded.ok, true);
  assert.equal(decoded.progress?.username, 'SkyBlade');
  assert.equal(decoded.progress?.armorId, 'crimson');
  assert.equal(decoded.progress?.coins, 745);
  assert.equal(decoded.progress?.peakSpeedKmh, 214);

  const corrupt = decodeSaveBase64('not-valid-base64!!!');
  assert.equal(corrupt.ok, false);
  assert.equal(clampUsername('   '), 'BladeKnight');
  assert.ok(calculateMatchReward(1, 3, 6) > calculateMatchReward(4, 0, 6));
});
