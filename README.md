# SRT Keeplist

Turn the subtitles from a long recording into captions for a shorter edit. Give SRT Keeplist the sections you kept, in playback order. It moves the captions to the new timeline, preserves gaps inside those sections and flags words that might have been cut off.

![Source and output timelines, three kept sections and one caption marked for review](docs/editor.png)

## Try the example

Open [index.html](index.html) from a downloaded copy of this folder. It runs directly in a modern browser with no server, uploads, analytics or installation.

1. The example trims a 21-second lighting tutorial down to 14 seconds. Select **Review** to see the one caption that crosses an edit.
2. Click that row to correct its wording, then select **Export SRT** to download the new file. The original stays unchanged.
3. Use **Open SRT** or drop a UTF-8 subtitle file to start your own edit. Opening a file replaces the current ranges with one range up to the last caption. Paste your own ranges in the lower box.

The browser keeps changes in memory. Export before reloading, replacing a file or changing the ranges. Editing an output caption won't change the source SRT.

## How to list the cuts

Each line is one range **to keep** on the original timeline. A range ends just before its out point. Use decimal seconds or timestamps with up to three fractional digits.

```text
1.250 - 6.250                  # opening
00:00:08,500 --> 00:00:12,500
16 - 21
```

| Source | In the new cut |
| --- | --- |
| 1.250–6.250 s | 0–5 s |
| 8.500–12.500 s | 5–9 s |
| 16–21 s | 9–14 s |

Repeat a line to reuse a shot. Swap lines to change the order. Adjacent ranges with matching out and in points play continuously. Each kept range includes its silence. A caption crossing a removed section may appear on both sides of the cut. Its full text is retained so you can decide which words belong.

The timeline estimates source length from the furthest subtitle or range end. It shows up to 300 ranges. Longer lists still export. The editor handles straight cuts at normal speed. It does not read a video, detect speech, change playback speed or parse an editing project's frame-based timecode. Plain SRT with optional numeric IDs is supported. Positioning metadata is rejected. Text tags are preserved literally.

## Command line

With Node.js 20 or newer, run from this folder. There are no packages to install.

```sh
node cli.js examples/window-light.srt examples/keep.txt -o short.srt --report review.json
```

The example produces six captions. Review output cue 4 at 7.150–9.000 seconds. Without `-o`, the SRT goes to stdout and the summary goes to stderr. Named outputs must be new files. The optional JSON report contains counts, the edited duration in milliseconds and one-based review cue numbers with their timings. It omits caption text and paths.

## Use the library

```js
const { parseSrt, parseCuts, retime, formatSrt } = require('./core.js');
const input = parseSrt('1\n00:00:05,000 --> 00:00:07,000\nReady?');
const result = retime(input, parseCuts('4 - 6'));
console.log(formatSrt(result.cues)); // "Ready?" now spans 1–2 s
console.log(result.review);         // [0] because the end was clipped
```

Cue objects use `{ start, end, text }` and ranges use `{ start, end }`, all in integer milliseconds. `retime` returns new cues and these fields.

| Field | Meaning |
| --- | --- |
| `duration` | Total kept time in milliseconds |
| `dropped` | Source cues with no time in the edit |
| `trimmed` | Output cues shortened at either edge |
| `repeated` | Additional appearances of a source cue |
| `review` | Zero-based indices into the output cue array |

## Development

Run `node --test` for automated tests. Run `node scripts/build.js` for a single portable HTML file in `dist/`. The script embeds the same code used by the source page. See [CONTRIBUTING.md](CONTRIBUTING.md) for a short manual check and ways to help.

[MIT license](LICENSE).
