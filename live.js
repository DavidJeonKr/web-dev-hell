(() => {
  const input = document.getElementById('live-input');
  const events = document.getElementById('live-events');
  const clear = document.getElementById('live-clear');
  const keys = new Set([
    'Enter', 'Backspace', 'Delete', 'Tab', 'Escape', 'Home', 'End',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown',
  ]);
  const inputTypes = new Set([
    'insertText', 'insertCompositionText', 'insertFromComposition',
    'insertReplacementText', 'insertLineBreak', 'insertParagraph',
    'insertFromPaste', 'insertFromDrop', 'deleteByCut', 'deleteByDrag',
    'deleteCompositionText', 'deleteByComposition', 'deleteContentBackward',
    'deleteContentForward', 'deleteWordBackward', 'deleteWordForward',
    'deleteSoftLineBackward', 'deleteSoftLineForward', 'historyUndo', 'historyRedo',
  ]);

  function log(event) {
    const fields = [event.type];
    if (event.type === 'keydown') {
      if (event.key === ' ') fields.push('key=Space');
      if (keys.has(event.key)) fields.push(`key=${event.key}`);
      if (event.keyCode === 229) fields.push('keyCode=229');
    }
    if (typeof event.isComposing === 'boolean') {
      fields.push(`isComposing=${event.isComposing}`);
    }
    if (event.inputType) {
      fields.push(`inputType=${inputTypes.has(event.inputType) ? event.inputType : 'other'}`);
    }
    const row = document.createElement('li');
    row.textContent = fields.join(' · ');
    events.prepend(row);
    if (events.childElementCount > 20) events.lastElementChild.remove();
  }

  for (const type of ['compositionstart', 'compositionupdate', 'compositionend', 'keydown', 'beforeinput', 'input']) {
    input.addEventListener(type, log);
  }
  clear.addEventListener('click', () => {
    input.value = '';
    events.replaceChildren();
    input.focus();
  });
})();
