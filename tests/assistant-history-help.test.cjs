const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

function execute(file, imports) {
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/features/assistant', file), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(code, { module, exports: module.exports, Date,
    require: name => { assert.ok(Object.hasOwn(imports, name), name); return imports[name]; },
  });
  return module.exports;
}

const message = (text, fields = {}) => ({ id: 'message', role: 'assistant', parts: [{ type: 'text', text }], ...fields });

function history({ failWrite = () => false } = {}) {
  const storage = new Map();
  const context = execute('context.ts', {});
  const origin = 'https://fixture.example.test';
  const key = owner => 'hamad.history.' + crypto.createHash('sha256').update(`${origin}:${owner}`).digest('hex');
  const api = execute('history.ts', {
    './context': context,
    '../../core/api': { getApiBaseUrl: () => origin },
    'expo-crypto': { CryptoDigestAlgorithm: { SHA256: 'sha256' },
      digestStringAsync: async (_algorithm, text) => crypto.createHash('sha256').update(text).digest('hex') },
    'expo-secure-store': { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'this-device',
      getItemAsync: async name => storage.get(name) ?? null,
      setItemAsync: async (name, value) => {
        if (failWrite(name)) throw new Error('interrupted write');
        storage.set(name, value);
      },
      deleteItemAsync: async name => storage.delete(name) },
  });
  return { ...api, ...context, storage, key };
}


test('support history keeps text and excludes former attachments and action metadata', async () => {
  const h = history();
  await h.writeAssistantHistory('owner-a', {
    conversationId: 'conversation-owner-a',
    messages: [message('تعليمات النشر', { metadata: { historicalAction: true },
      parts: [{ type: 'text', text: 'تعليمات النشر' }, { type: 'file', mediaType: 'image/jpeg', url: 'private-photo' }] })],
  });
  const saved = await h.readAssistantHistory('owner-a');
  assert.equal(saved.messages[0].parts.length, 1);
  assert.equal(saved.messages[0].parts[0].text, 'تعليمات النشر');
  assert.equal(saved.messages[0].metadata, undefined);
  assert.equal(await h.readAssistantHistory('owner-b'), null);
});

test('an interrupted write keeps the previous support transcript', async () => {
  let fail = false;
  const h = history({ failWrite: name => fail && name.includes('.slot-1.') });
  const record = { conversationId: 'conversation-owner-a', messages: [message('قبل الانقطاع')] };
  await h.writeAssistantHistory('owner-a', record);
  fail = true;
  await assert.rejects(h.writeAssistantHistory('owner-a', { ...record, messages: [message('بعد الانقطاع')] }));
  assert.equal((await h.readAssistantHistory('owner-a')).messages[0].parts[0].text, 'قبل الانقطاع');
});
