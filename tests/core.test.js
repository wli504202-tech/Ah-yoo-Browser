'use strict';
const test = require('node:test');
const assert = require('node:assert');
const core = require('../src/lib/core');

test('resolveInput: url vs search per provider', () => {
  assert.equal(core.resolveInput('youtube.com', 'google'), 'https://youtube.com');
  assert.equal(core.resolveInput('https://example.com/a', 'google'), 'https://example.com/a');
  assert.match(core.resolveInput('阿柚 直播', 'google'), /google\.com\/search\?q=/);
  assert.match(core.resolveInput('hello world', 'bing'), /bing\.com\/search/);
  assert.match(core.resolveInput('hello', 'chatgpt'), /chatgpt\.com/);
  assert.equal(core.resolveInput('   ', 'google'), null);
});
test('signalGrade thresholds', () => {
  assert.equal(core.signalGrade(80, 20), '優');
  assert.equal(core.signalGrade(30, 60), '好');
  assert.equal(core.signalGrade(10, 120), '普通');
  assert.equal(core.signalGrade(3, 300), '有點爛');
  assert.equal(core.signalGrade(0.5, 900), '爛');
});
test('clampPopupSize: extension own size, Chrome 800x600 cap', () => {
  assert.deepEqual(core.clampPopupSize(320, 420), { width: 320, height: 420 });
  assert.deepEqual(core.clampPopupSize(1400, 900), { width: 800, height: 600 });
  assert.deepEqual(core.clampPopupSize(10, 10), { width: 120, height: 80 });
  assert.deepEqual(core.clampPopupSize(NaN, undefined), { width: 360, height: 480 });
});
test('findManifestDir root / wrapped / missing', () => {
  assert.equal(core.findManifestDir(['manifest.json', 'popup.html']), '');
  assert.equal(core.findManifestDir(['my-ext/manifest.json', 'my-ext/popup.html']), 'my-ext');
  assert.equal(core.findManifestDir(['a/b/manifest.json']), null);
  assert.equal(core.findManifestDir(['readme.txt']), null);
});
test('zip-slip guard', () => {
  assert.equal(core.isSafeEntryPath('popup.html'), true);
  assert.equal(core.isSafeEntryPath('sub/dir/file.js'), true);
  assert.equal(core.isSafeEntryPath('../evil.js'), false);
  assert.equal(core.isSafeEntryPath('/abs.js'), false);
  assert.equal(core.isSafeEntryPath('C:\\evil.js'), false);
});
test('crx header offsets', () => {
  assert.equal(core.crxZipOffset(Buffer.from('PK\x03\x04rest')), 0);
  const crx3 = Buffer.alloc(20); crx3.write('Cr24'); crx3.writeUInt32LE(3, 4); crx3.writeUInt32LE(100, 8);
  assert.equal(core.crxZipOffset(crx3), 112);
  assert.equal(core.crxZipOffset(Buffer.from('nope')), -1);
});
test('playlist next/prev really changes track and wraps', () => {
  assert.equal(core.nextIndex(0, 3, 'all'), 1);
  assert.equal(core.nextIndex(2, 3, 'all'), 0);
  assert.equal(core.nextIndex(1, 3, 'one'), 1);
  assert.equal(core.prevIndex(0, 3), 2);
  for (let i = 0; i < 20; i++) assert.notEqual(core.nextIndex(1, 4, 'shuffle'), 1);
});
test('extensionAction popup > sidePanel > options', () => {
  assert.equal(core.extensionAction({ action: { default_popup: 'p.html' }, side_panel: { default_path: 's.html' } }).kind, 'popup');
  assert.equal(core.extensionAction({ side_panel: { default_path: 's.html' } }).kind, 'sidePanel');
  assert.equal(core.extensionAction({ options_page: 'o.html' }).kind, 'options');
  assert.equal(core.extensionAction({}).kind, 'none');
});
test('resolveLocaleMessage + extensionCommands (Immersive Translate style)', () => {
  const messages = { brandName: { message: '沉浸式翻譯' }, toggle: { message: '翻譯頁面' } };
  assert.equal(core.resolveLocaleMessage('__MSG_brandName__', messages), '沉浸式翻譯');
  assert.equal(core.resolveLocaleMessage('plain', messages), 'plain');
  assert.equal(core.resolveLocaleMessage('__MSG_missing__', messages), '__MSG_missing__');
  const cmds = core.extensionCommands({ commands: { toggleTranslatePage: { suggested_key: { default: 'Alt+A' }, description: '__MSG_toggle__' }, noKey: {} } }, messages);
  assert.deepEqual(cmds[0], { name: 'toggleTranslatePage', description: '翻譯頁面', shortcut: 'Alt+A' });
  assert.equal(cmds[1].shortcut, '');
});
test('extensionIconPath picks suitable size', () => {
  assert.equal(core.extensionIconPath({ icons: { 16: 'a16.png', 48: 'a48.png', 128: 'a128.png' } }), 'a128.png');
  assert.equal(core.extensionIconPath({ action: { default_icon: 'icon.png' } }), 'icon.png');
  assert.equal(core.extensionIconPath({}), null);
});
