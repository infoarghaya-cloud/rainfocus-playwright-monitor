import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyClickRisk, normalizeHttpUrl } from '../lib/policy.js';

test('accepts HTTP and HTTPS URLs', () => {
  assert.equal(normalizeHttpUrl('https://example.com'), 'https://example.com/');
  assert.equal(normalizeHttpUrl('http://127.0.0.1:3000'), 'http://127.0.0.1:3000/');
});

test('rejects unsafe URL schemes and embedded credentials', () => {
  assert.throws(() => normalizeHttpUrl('file:///C:/Windows/win.ini'));
  assert.throws(() => normalizeHttpUrl('javascript:alert(1)'));
  assert.throws(() => normalizeHttpUrl('https://user:pass@example.com'));
});

test('classifies irreversible actions as blocked', () => {
  assert.equal(classifyClickRisk({ label: 'Delete account', tag: 'button' }), 'blocked');
  assert.equal(classifyClickRisk({ label: 'Pay now', tag: 'button' }), 'blocked');
});

test('requires human review for final submissions', () => {
  assert.equal(classifyClickRisk({ label: 'Apply Now', tag: 'button' }), 'human_confirmation');
  assert.equal(classifyClickRisk({ label: 'Continue', type: 'submit', tag: 'button' }), 'human_confirmation');
});

test('allows ordinary navigation controls', () => {
  assert.equal(classifyClickRisk({ label: 'Open dashboard', tag: 'a' }), 'normal');
});