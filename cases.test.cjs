const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = readFileSync(require.resolve('./cases.js'), 'utf8');
const window = {};
runInNewContext(source, { window });
const cases = new Map(window.inputCases.map(example => [example.id, example]));

test('each URL identifies a distinct replay with a useful final comparison', () => {
  assert.equal(window.inputCases.length, 9);
  assert.equal(cases.size, 9);
  for (const [id, example] of cases) {
    assert.match(id, /^[a-z-]+$/);
    assert.equal(new URL(example.source).protocol, 'https:');
    assert.ok(example.steps.length >= 3);
    for (const step of example.steps) {
      assert.ok(step.event && step.broken && step.fixed && step.input);
    }
    const last = example.steps.at(-1);
    assert.notEqual(last.broken, last.fixed);
    assert.ok(example.before);
    assert.notEqual(example.before, example.code);
    runInNewContext(example.before);
    runInNewContext(example.code);
  }
});

test('broken recipes reproduce the mistakes shown beside the fixes', () => {
  const before = (id, fn) => runInNewContext(`${cases.get(id).before}; ${fn}`);
  for (const id of ['early-send', 'candidate']) {
    assert.equal(before(id, 'canSend')(cases.get(id).steps[1].input), true);
  }
  assert.equal(before('backspace', 'shouldRemoveTag')({ key: 'Backspace', isComposing: true }, ''), true);
  assert.equal(before('normalization', 'matchingText')('한글', '한글'.normalize('NFD')), false);
  assert.equal(before('graphemes', 'firstCharacter')('👩🏽‍💻'), '👩');
  assert.equal(before('digits', 'asciiDigits')('٠١٢٣٤٥'), '');
  assert.equal(before('names', 'acceptName')('明'), false);
  const field = new EventTarget();
  const queries = [];
  before('pinyin', 'watchQuery')(field, text => queries.push(text));
  field.value = 'bei';
  field.dispatchEvent(Object.assign(new Event('input'), { isComposing: true }));
  assert.deepEqual(queries, ['bei']);
});

test('Pinyin draft trimming starts beyond two characters and still allows deletion', () => {
  const { before } = cases.get('pinyin-limit');
  const trimDraft = runInNewContext(`${before}; trimDraft`);
  const field = Object.assign(new EventTarget(), { readOnly: false });
  const writes = [];
  let value = 'zh';
  Object.defineProperty(field, 'value', {
    get() { return value; },
    set(text) { writes.push(text); value = text; }
  });
  const counter = {};
  trimDraft(field, counter);
  field.dispatchEvent(Object.assign(new Event('input'), { isComposing: true }));
  assert.deepEqual(writes, []);
  assert.equal(counter.textContent, '2/2');
  assert.equal(field.readOnly, false);
  value = 'zho';
  field.dispatchEvent(Object.assign(new Event('input'), { isComposing: true }));
  assert.deepEqual(writes, ['zh']);
  assert.equal(counter.textContent, '2/2');
  assert.equal(field.readOnly, false);
  value = 'z';
  field.dispatchEvent(new Event('input'));
  assert.equal(field.value, 'z');
  assert.equal(counter.textContent, '1/2');
});

test('Pinyin replay ends the broken trace at zho while the fixed trace reaches 中国', () => {
  const { steps } = cases.get('pinyin-limit');
  assert.equal(steps[0].broken, 'z · 1/2');
  assert.equal(steps[1].broken, 'zh · 2/2');
  assert.equal(steps[2].input.value, 'zho');
  assert.ok(steps.slice(2).every(step => step.broken === 'zh · 2/2 · trimmed'));
  assert.deepEqual(Array.from(steps, step => step.fixed), [
    'z · 0/2', 'zh · 0/2', 'zho · 0/2', 'zhong · 0/2', '中 · 1/2', '中guo · 1/2', '中国 · 2/2'
  ]);
});

test('Pinyin counter validates commits and ordinary edits without locking or trimming', () => {
  const { code } = cases.get('pinyin-limit');
  const watchLimit = runInNewContext(`${code}; watchLimit`);
  const field = Object.assign(new EventTarget(), {
    value: '', readOnly: false, setCustomValidity(error) { this.error = error; }
  });
  const counter = {};
  watchLimit(field, counter);
  field.value = 'zhong';
  field.dispatchEvent(Object.assign(new Event('input'), { isComposing: true }));
  assert.equal(counter.textContent, '0/2');
  field.value = '中国人';
  field.dispatchEvent(new Event('compositionend'));
  assert.match(counter.textContent, /^3\/2/);
  assert.equal(field.value, '中国人');
  assert.equal(field.readOnly, false);
  assert.ok(field.error);
  assert.equal(counter.textContent, `3/2 · ${field.error}`);
  field.value = '中👩🏽‍💻';
  field.dispatchEvent(new Event('input'));
  assert.equal(counter.textContent, '2/2');
  assert.equal(field.error, '');
  assert.equal(field.readOnly, false);
});

test('Pinyin replay finishes without Intl.Segmenter when the gallery loads', () => {
  const window = {};
  runInNewContext(source, { window, Intl: {} });
  assert.equal(window.inputCases.length, 9);
  const last = window.inputCases.find(example => example.id === 'pinyin-limit').steps.at(-1);
  assert.equal(last.broken, 'zh · 2/2 · trimmed');
  assert.equal(last.fixed, '中国 · 2/2');
});

test('Enter confirms composition before sending, including the 229 fallback', () => {
  for (const [id, text] of [['early-send', '안녕하세요'], ['candidate', '日本語']]) {
    const { code, steps } = cases.get(id);
    assert.equal(steps[1].input.keyCode, 229);
    assert.equal(steps[1].fixed, 'Not sent');
    assert.equal(steps.at(-1).fixed, `Sent: ${text}`);
    const canSend = runInNewContext(`${code}; canSend`);
    assert.equal(canSend({ key: 'Enter', shiftKey: true }), false);
    assert.equal(canSend({ key: 'Enter' }), true);
    assert.equal(canSend({ key: 'Tab' }), false);
  }
});

test('only committed input drives shortcuts and network examples', () => {
  const search = cases.get('pinyin').steps;
  assert.ok(search.slice(0, -1).every(step => step.fixed === 'No requests'));
  assert.equal(search.at(-1).fixed, '北');
  const tags = cases.get('backspace');
  assert.equal(tags.steps.at(-1).fixed, '#서울  아');
  const remove = runInNewContext(`${tags.code}; shouldRemoveTag`);
  assert.equal(remove({ key: 'Backspace' }, ''), true);
  assert.equal(remove({ key: 'Backspace' }, '안'), false);
});

test('compositionend commits even without another input; equal follow-up events do not repeat', () => {
  const { code, steps } = cases.get('pinyin');
  const watchQuery = runInNewContext(`${code}; watchQuery`);
  const handlers = new Map();
  const field = { value: '', addEventListener: (type, fn) => handlers.set(type, fn) };
  const requests = [];
  watchQuery(field, query => requests.push(query));
  for (const value of ['b', 'be', 'bei', '北']) {
    field.value = value;
    handlers.get('input')({ isComposing: true });
  }
  assert.deepEqual(requests, []);
  handlers.get('compositionend')({});
  assert.deepEqual(requests, ['北']);
  handlers.get('input')({ isComposing: false });
  assert.deepEqual(requests, ['北']);
  field.value = '';
  handlers.get('input')({ isComposing: false });
  assert.deepEqual(requests, ['北', '']);
  assert.equal(steps.at(-1).input.type, 'compositionend');
});

test('recipes handle canonical equivalence, joined emoji, digits and names', () => {
  assert.equal(cases.get('normalization').steps.at(-1).fixed, 'Found: 한글');
  assert.equal(cases.get('graphemes').steps.at(-1).fixed, '👩🏽‍💻');
  const valid = runInNewContext(`${cases.get('digits').code}; valid`);
  assert.equal(valid('۰۱۲۳۴۵'), true);
  assert.equal(valid('٠١2٣٤٥'), true);
  assert.equal(valid('1٢a3456'), false);
  assert.equal(valid('123 456'), false);
  assert.equal(valid('123-456'), false);
  const accept = runInNewContext(`${cases.get('names').code}; acceptName`);
  assert.equal(accept('明'), true);
  assert.equal(accept('   '), false);
});
