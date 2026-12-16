(() => {
  'use strict';

  const mdn = 'https://developer.mozilla.org/en-US/docs/Web/';

  function canSend(event) {
    return event.key === 'Enter' && !event.shiftKey &&
      !event.isComposing && event.keyCode !== 229;
  }

  function chatSteps(draft, confirmed, confirmKey) {
    const sent = [];
    const safe = [];
    const output = messages => messages.length ? `Sent: ${messages.join(' · ')}` : 'Not sent';
    return [
      ['compositionupdate', draft, {}],
      ['Enter · confirm candidate', draft, confirmKey],
      ['input · committed text', confirmed, {}],
      ['Enter · send message', confirmed, { key: 'Enter', isComposing: false, keyCode: 13 }]
    ].map(([event, value, key]) => {
      if (key.key === 'Enter') sent.push(value);
      if (canSend(key)) safe.push(value);
      return { event, input: { value, ...key }, broken: output(sent), fixed: output(safe) };
    });
  }

  function watchQuery(field, search) {
    let last = field.value;
    function commit(event) {
      if (event.isComposing || field.value === last) return;
      last = field.value;
      search(last);
    }
    field.addEventListener('input', commit);
    field.addEventListener('compositionend', commit);
  }

  function searchSteps() {
    const drafts = ['b', 'be', 'bei', '北'];
    const steps = drafts.map((value, index) => ({
      event: `input · ${value} (composing)`,
      input: { type: 'input', isComposing: true, value },
      broken: drafts.slice(0, index + 1).join(' → '), fixed: 'No requests'
    }));
    steps.push({
      event: 'compositionend · 北', input: { type: 'compositionend', value: '北' },
      broken: drafts.join(' → '), fixed: '北'
    });
    return steps;
  }

  function trimDraft(field, counter) {
    field.addEventListener('input', () => {
      if (field.value.length > 2) field.value = field.value.slice(0, 2);
      counter.textContent = `${field.value.length}/2`;
    });
  }

  function watchLimit(field, counter) {
    const parts = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    function validate(event) {
      if (event?.isComposing) return;
      const count = Array.from(parts.segment(field.value)).length;
      const error = count > 2 ? 'Use at most two characters.' : '';
      counter.textContent = `${count}/2${error ? ' · ' + error : ''}`;
      field.setCustomValidity(error);
    }
    field.addEventListener('input', validate);
    field.addEventListener('compositionend', validate);
    validate();
  }

  function limitSteps() {
    function replayField() {
      const listeners = new Map();
      return {
        value: '',
        addEventListener(type, listener) { listeners.set(type, listener); },
        setCustomValidity() {},
        dispatch(input) {
          this.value = input.value;
          listeners.get(input.type)?.(input);
        }
      };
    }
    const broken = replayField();
    let trimmed = false;
    const editable = replayField();
    const draft = {};
    const committed = { textContent: '0/2' };
    trimDraft(broken, draft);
    if (Intl.Segmenter) watchLimit(editable, committed);
    return ['z', 'zh', 'zho', 'zhong', '中', '中guo', '中国'].map(value => {
      const isComposing = value !== '中' && value !== '中国';
      const type = isComposing ? 'input' : 'compositionend';
      const input = { type, isComposing, value };
      if (!trimmed) {
        broken.dispatch(input);
        trimmed = broken.value !== value;
      }
      if (Intl.Segmenter) editable.dispatch(input);
      else if (!isComposing) committed.textContent = `${value.length}/2`;
      return {
        event: `${type} · ${value}${isComposing ? ' (composing)' : ''}`, input,
        broken: `${broken.value} · ${draft.textContent}${trimmed ? ' · trimmed' : ''}`,
        fixed: `${value} · ${committed.textContent}`
      };
    });
  }

  function shouldRemoveTag(event, value) {
    return event.key === 'Backspace' && value === '' &&
      !event.isComposing && event.keyCode !== 229;
  }

  function tagSteps() {
    const input = { key: 'Backspace', isComposing: true, keyCode: 229, value: '' };
    const tag = '#서울';
    return [
      { event: 'Tag selected', input: { value: '' }, broken: tag, fixed: tag },
      { event: 'compositionupdate · 안', input: { data: '안' }, broken: `${tag}  안`, fixed: `${tag}  안` },
      { event: 'Backspace · editing 안', input, broken: '아', fixed: shouldRemoveTag(input, input.value) ? '아' : `${tag}  아` }
    ];
  }

  function matchingText(a, b) {
    return a.normalize('NFC') === b.normalize('NFC');
  }

  function firstCharacter(text) {
    if (!Intl.Segmenter) return text;
    const parts = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return parts.segment(text).containing(0)?.segment ?? '';
  }

  function asciiDigits(text) {
    return text.replace(/[٠-٩۰-۹]/g, digit => {
      const zero = digit < '۰' ? '٠' : '۰';
      return String(digit.charCodeAt(0) - zero.charCodeAt(0));
    });
  }

  function acceptName(text) {
    return text.trim().length > 0;
  }

  const searchTerm = '한글';
  const decomposed = searchTerm.normalize('NFD');
  const match = result => result ? 'Found: 한글' : 'No match';
  const imeSource = 'https://developer.chrome.com/docs/modern-web-guidance/guides/forms/ime-safe-enter-submit';

  window.inputCases = [
    {
      id: 'early-send', language: 'Korean', title: 'Enter sends too soon',
      description: 'A chat shortcut sends the draft while the keyboard is still composing it. Press Enter again and the message goes out twice.',
      cause: 'In this replay, the first Enter confirms the text while isComposing is true. The broken shortcut sends it without clearing the draft. Safari can deliver compositionend before the Enter keydown, so isComposing can already be false. The Japanese replay shows why the fix also checks keyCode 229.',
      before: `function canSend(event) {
    return event.key === 'Enter' && !event.shiftKey;
  }`,
      code: canSend.toString(), source: imeSource,
      steps: chatSteps('안녕하세요', '안녕하세요', { key: 'Enter', isComposing: true, keyCode: 229 })
    },
    {
      id: 'candidate', language: 'Japanese', title: 'A conversion leaks into chat',
      description: 'Enter should confirm 日本語, not send the previous reading にほんご. This trace models a shortcut reading stale app state.',
      cause: 'Safari can deliver compositionend before the confirming Enter keydown. That can happen with Korean input too. Here, isComposing is already false, so the fix checks for 229 in the deprecated keyCode property as a fallback. Test on your target keyboards.',
      before: `function canSend(event) {
    return event.key === 'Enter' && !event.shiftKey &&
      !event.isComposing;
  }`,
      code: canSend.toString(), source: imeSource,
      steps: chatSteps('にほんご', '日本語', { key: 'Enter', isComposing: false, keyCode: 229 })
    },
    {
      id: 'pinyin', language: 'Chinese', title: 'Search fires on every key',
      description: 'A search box sends unfinished Pinyin to the server. Only the committed query belongs in this search history.',
      cause: 'The final input event can still be part of composition. Listen for compositionend as well as ordinary input. Remember the last query so a second event for the same value does not repeat the search.',
      before: `function watchQuery(field, search) {
    field.addEventListener('input', () => search(field.value));
  }`,
      code: watchQuery.toString(), source: mdn + 'API/InputEvent/isComposing', steps: searchSteps()
    },
    {
      id: 'backspace', language: 'Korean', title: 'Backspace eats a tag',
      description: 'A tag editor sees an empty committed value while 안 is being composed. Removing the final consonant should leave 아 and the tag.',
      cause: 'The tag shortcut checks only the saved value, not the active composition. Let the input method edit the syllable before considering a tag deletion.',
      before: `function shouldRemoveTag(event, value) {
    return event.key === 'Backspace' && value === '';
  }`,
      code: shouldRemoveTag.toString(), source: 'https://github.com/microsoft/vscode/wiki/IME-Test', steps: tagSteps()
    },
    {
      id: 'normalization', language: 'Korean', title: 'Identical text fails to match',
      description: 'Both strings look like 한글. One uses two code points, the other six. A literal comparison misses the match.',
      cause: 'One copy uses precomposed syllables, the other uses six Hangul jamo. Normalize both sides to NFC for canonical text comparison, preserving the original for display.',
      before: `function matchingText(a, b) {
    return a === b;
  }`,
      code: matchingText.toString(), source: mdn + 'JavaScript/Reference/Global_Objects/String/normalize',
      steps: [
        { event: 'Save 한글 · NFC', input: searchTerm, broken: '한글 · 2 code points', fixed: '한글 · 2 code points' },
        { event: 'Paste 한글 · NFD', input: decomposed, broken: '한글 · 6 code points', fixed: '한글 · 6 code points' },
        { event: 'Compare text', input: [searchTerm, decomposed], broken: match(searchTerm === decomposed), fixed: match(matchingText(searchTerm, decomposed)) }
      ]
    },
    {
      id: 'graphemes', language: 'Unicode', title: 'An avatar loses its emoji',
      description: 'A profile uses the first visible character as an avatar. Taking one code point drops part of a flag or a joined emoji.',
      cause: 'A grapheme cluster can contain several Unicode code points. Segment the label before extracting the initial. Older browsers without Intl.Segmenter keep the full label instead of cutting it.',
      before: `function firstCharacter(text) {
    return Array.from(text)[0] ?? '';
  }`,
      code: firstCharacter.toString(), source: mdn + 'JavaScript/Reference/Global_Objects/Intl/Segmenter',
      steps: ['ZeroJ', 'e\u0301clair', '🇰🇷 Seoul', '👩🏽‍💻 Developer'].map(input => ({
        event: `Set name · ${input}`, input, broken: Array.from(input)[0], fixed: firstCharacter(input)
      }))
    },
    {
      id: 'digits', language: 'Arabic', title: 'A valid code disappears',
      description: 'A form accepts six digits. Its cleanup step strips Arabic-Indic digits and leaves an empty field.',
      cause: 'JavaScript’s digit shorthand matches ASCII only. Map Arabic-Indic and Extended Arabic-Indic digits to ASCII before validating all six digits. This form rejects spaces and hyphens. Remove them explicitly if your format allows them.',
      before: `function asciiDigits(text) {
    return text.replace(/\\D/g, '');
  }\n\nconst valid = text => /^[0-9]{6}$/.test(asciiDigits(text));`,
      code: `${asciiDigits.toString()}\n\nconst valid = text => /^[0-9]{6}$/.test(asciiDigits(text));`,
      source: mdn + 'JavaScript/Reference/Regular_expressions/Character_class_escape',
      steps: ['٠١', '٠١٢٣', '٠١٢٣٤٥'].map(input => ({
        event: `Type · ${input}`, input, broken: input.replace(/\D/g, '') || 'Empty', fixed: asciiDigits(input)
      }))
    },
    {
      id: 'names', language: 'Chinese', title: 'One character is a name',
      description: 'A profile asks for a given name. The form rejects 明 because it requires two characters.',
      cause: 'A minimum length of two excludes real names. For a required display field, check that it is not blank. This is not an identity check.',
      before: `function acceptName(text) {
    return text.trim().length >= 2;
  }`,
      code: acceptName.toString(), source: 'https://www.w3.org/International/questions/qa-personal-names',
      steps: ['Lin', '小明', '明'].map(input => ({
        event: `Submit · ${input}`, input, broken: input.length >= 2 ? `Welcome, ${input}` : 'Too short', fixed: acceptName(input) ? `Welcome, ${input}` : 'Required'
      }))
    },
    {
      id: 'pinyin-limit', language: 'Chinese', title: 'Pinyin hits the limit',
      description: 'A custom input handler trims zho back to zh before you can finish typing zhong for 中, even though 中国 fits.',
      cause: 'This replay models composition stopping at zho after the trim. Only the fixed trace continues. Browser behavior varies, and this is not native maxlength. The fix uses Intl.Segmenter to count committed graphemes on ordinary input and compositionend. Flag excess text as invalid without changing it or blocking edits.',
      before: trimDraft.toString(), code: watchLimit.toString(),
      source: mdn + 'API/Element/compositionend_event', steps: limitSteps()
    }
  ];
})();
