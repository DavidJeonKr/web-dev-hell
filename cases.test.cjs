const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

const source = readFileSync(require.resolve('./cases.js'), 'utf8');
const window = {};
runInNewContext(source, { window });
const cases = new Map(window.inputCases.map(example => [example.id, example]));

test('each URL identifies a distinct replay with a useful final comparison', () => {
  assert.equal(window.inputCases.length, 8);
  assert.equal(cases.size, 8);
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
