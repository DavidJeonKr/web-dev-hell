# Web Dev Hell: Input Hell

One press of Enter confirms a word. The next sends it. What happens if your chat app sends both?

**[Replay the first bug](https://davidjeonkr.github.io/web-dev-hell/#early-send)** or open `index.html` locally. No install, account, or special keyboard required.

[![A scripted Korean chat replay: the broken handler sends 안녕하세요 twice, while the fixed handler sends it once.](assets/replay.gif)](https://davidjeonkr.github.io/web-dev-hell/#early-send)

## Nine bugs you can step through

Pick a row in the event log to see exactly where the results diverge. Compare the JavaScript before and after the fix, or copy the example as a JSON fixture for your tests.

| Try it | What to look for |
| --- | --- |
| [Korean chat](https://davidjeonkr.github.io/web-dev-hell/#early-send) | An Enter shortcut sends the draft while the input method is still composing. |
| [Japanese conversion](https://davidjeonkr.github.io/web-dev-hell/#candidate) | The app sends にほんご before it sees 日本語. |
| [Pinyin search](https://davidjeonkr.github.io/web-dev-hell/#pinyin) | Four search requests instead of one for 北. |
| [Korean tag editor](https://davidjeonkr.github.io/web-dev-hell/#backspace) | Backspace should turn 안 into 아, not remove the previous tag. |
| [Unicode normalization](https://davidjeonkr.github.io/web-dev-hell/#normalization) | Two representations of 한글 look identical but compare unequal. |
| [Avatar initials](https://davidjeonkr.github.io/web-dev-hell/#graphemes) | A single code point can be just part of a flag or a joined emoji. |
| [Arabic-Indic digits](https://davidjeonkr.github.io/web-dev-hell/#digits) | Removing non-ASCII digits erases the entire code. |
| [Given names](https://davidjeonkr.github.io/web-dev-hell/#names) | A two-character minimum rejects 明. |
| [Pinyin character limit](https://davidjeonkr.github.io/web-dev-hell/#pinyin-limit) | A counter cuts `zho` back to `zh` before you can choose 中, even though 中国 fits. |

### Scripted replay vs. your keyboard

The gallery uses short, illustrative event sequences. They are not OS emulation or a record of every event a particular device emits. The snippets demonstrate a specific fix, not a universal keyboard handler.

Open **Live inspector** to see what your browser actually reports. Try composing a word, confirming it, and pressing Enter again. Compare the order of `keydown`, `input`, and `compositionend` with the replay.

The inspector listens only to its own text area. Its log holds the latest 20 events in memory, with metadata rather than typed text. The page does not send your input anywhere. **Clear** empties the field and the log.

## Run and test

The site is static HTML, CSS, and JavaScript. Open `index.html` directly, or serve the repository root for local links and clipboard testing:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Visit <http://127.0.0.1:8000/>. Run the tests with Node.js 20 or newer, without installing packages:

```sh
node --test cases.test.cjs live.test.cjs
```

## Share a case

Found another input bug? [Open an issue](https://github.com/DavidJeonKr/web-dev-hell/issues/new) with your browser, OS, input method, steps, expected result, and actual result. Use made-up text and remove identifying details. For a new replay, add a case to `cases.js` and a regression test in `cases.test.cjs`.

By [Yeongho Jeon (ZeroJ)](https://github.com/DavidJeonKr) · [MIT](LICENSE)
