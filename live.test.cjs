const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

function setup() {
  const rows = [];
  const input = new EventTarget();
  const clear = new EventTarget();
  input.focus = () => { input.focused = true; };
  const events = {
    prepend: row => rows.unshift(row),
    get childElementCount() { return rows.length; },
    get lastElementChild() { return rows.at(-1); },
    replaceChildren: () => { rows.length = 0; },
  };
  const elements = { 'live-input': input, 'live-clear': clear, 'live-events': events };
  const document = {
    getElementById: id => elements[id],
    createElement(tag) {
      assert.equal(tag, 'li');
      return { remove() { rows.splice(rows.indexOf(this), 1); } };
    },
  };
  runInNewContext(readFileSync(require.resolve('./live.js'), 'utf8'), { document });
  function emit(type, fields) {
    const event = Object.assign(new Event(type, { cancelable: true }), fields);
    assert.equal(input.dispatchEvent(event), true);
    return rows[0].textContent;
  }
  return { input, clear, rows, emit };
}

test('composition and paste expose metadata only, without changing input', () => {
  const { input, rows, emit } = setup();
  input.value = 'private';
  for (const type of ['compositionstart', 'compositionupdate', 'compositionend']) {
    assert.equal(emit(type, { data: '한글' }), type);
  }
  assert.match(emit('keydown', { key: '한', keyCode: 229, isComposing: true }), /keyCode=229.*isComposing=true/);
  assert.equal(emit('keydown', { key: 'Z', keyCode: 90 }), 'keydown');
  assert.match(emit('beforeinput', { inputType: 'insertCompositionText', data: '한글' }), /inputType=insertCompositionText/);
  assert.match(emit('input', { inputType: 'insertFromPaste', data: 'clipboard', isComposing: false }), /isComposing=false.*inputType=insertFromPaste/);
  emit('input', { inputType: 'private' });
  assert.doesNotMatch(rows.map(row => row.textContent).join('\n'), /private|한|clipboard/);
  assert.equal(input.value, 'private');
});

test('keeps only the newest 20 rows and clears both fields before refocusing', () => {
  const { input, clear, rows, emit } = setup();
  input.value = 'text';
  emit('compositionstart');
  for (let i = 0; i < 16; i++) emit('input');
  for (const key of ['Enter', ' ', 'Backspace', 'ArrowLeft']) {
    assert.equal(emit('keydown', { key }), `keydown · key=${key === ' ' ? 'Space' : key}`);
  }
  assert.equal(rows.length, 20);
  assert.equal(rows.at(-1).textContent, 'input');
  clear.dispatchEvent(new Event('click'));
  assert.equal(input.value, '');
  assert.equal(rows.length, 0);
  assert.equal(input.focused, true);
});
