export function normalizeHttpUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) {
    throw new Error('Enter a valid http:// or https:// URL (maximum 2,048 characters).');
  }
  let parsed;
  try { parsed = new URL(value); }
  catch { throw new Error('The URL is not valid.'); }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only http:// and https:// pages are allowed.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded usernames or passwords are not allowed.');
  }
  return parsed.toString();
}

const SENSITIVE_LABEL = /\b(pay|payment|purchase|buy now|place order|checkout|transfer|delete|remove|cancel subscription|publish|send message|send email|submit|apply now|book now|confirm booking|confirm order)\b/i;
const ALWAYS_BLOCKED_LABEL = /\b(pay|payment|purchase|buy now|place order|checkout|transfer|delete|remove|cancel subscription|publish|confirm order)\b/i;

export function classifyClickRisk({ label = '', type = '', tag = '' } = {}) {
  const value = (String(label) + ' ' + String(type) + ' ' + String(tag)).trim();
  if (ALWAYS_BLOCKED_LABEL.test(value)) return 'blocked';
  if (SENSITIVE_LABEL.test(value) || String(type).toLowerCase() === 'submit') return 'human_confirmation';
  return 'normal';
}