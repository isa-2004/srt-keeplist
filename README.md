# Trelline Caption Cut · SRT Keeplist

[Open the editor](https://trelline-keeplist.onrender.com/) · [Download the agent skill](https://trelline-keeplist.onrender.com/trelline-caption-cut.zip) · [Offline HTML](https://trelline-keeplist.onrender.com/SRT-Keeplist.html)

Turn transcript lines into a cut list, or use an existing LosslessCut CSV to retime external subtitles. Caption Cut runs locally in your browser. The same engine powers the SRT Keeplist command-line tool and the Trelline Caption Cut editing skill. No subscription, server or API key is required.

![Source and output timelines, three kept sections and one caption marked for review](docs/editor.png)

## Try the example

Open the editor above or open [index.html](index.html) from a downloaded copy of this folder. Caption processing runs directly in a modern browser with no uploads, analytics or installation.

1. The example trims a 21-second lighting tutorial down to 14 seconds. Select **Review** to see the one caption that crosses an edit.
2. Click that row to correct its wording, then select **Export SRT** to download the new file. The original stays unchanged.
3. Use **Open SRT** or drop a UTF-8 subtitle file to start your own edit. Drop your SRT and your CSV together to load both.

The browser keeps changes in memory. Export before reloading, replacing a file or changing the ranges. Editing an output caption won't change the source SRT.

## Cut by transcript

Try replacing the example ranges with `cues 2-3, 5, 8-9`. That keeps five captions in three clips and turns the 21-second source into a 12-second edit. Count positions from 1 in file order, even when the SRT IDs skip numbers. A span includes the silence inside it. A comma starts a new clip. Overlapping speakers can add captions to a clip.

**Export CSV** produces the original in and out points in seconds for import into LosslessCut. **Export SRT** produces the captions for the edited timeline. The CSV contains generic clip names. Text corrections are only saved in the SRT.

## Bring in a LosslessCut project

Export the **kept** segments from LosslessCut as a CSV in seconds. Open the original SRT here, then select **Import CSV**. If your project lists sections to delete, invert them in LosslessCut first. Compare the preview to the actual rendered duration and check sync across joins. Keyframe snapping or Smart Cut can change the actual boundaries.

The importer reads [LosslessCut CSV](https://losslesscut.app/docs#csv-files) with or without a Start,End header. Clock times are supported. Markers with blank end times are skipped. A missing start means zero. Sub-millisecond times round to the nearest millisecond. Avoid frame-number exports because their units look like integer seconds. Names and tag columns are ignored on import.

## Use the editing skill

Download the skill ZIP from the hosted editor or run `python scripts/pack_skill.py` with Python 3.9 or newer. Extract the `trelline-caption-cut` folder into your agent's skills directory. It contains [SKILL.md](SKILL.md), the local Node.js tools, example data and the MIT license. Node 20 or newer is required to run the tools.

Try asking your agent to “Keep captions 2–3, 5 and 8–9 from window-light.srt. Give me a LosslessCut CSV, retimed SRT and a list of captions to check.” The CLI processes files locally. Your agent's own data-handling settings still apply.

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
node cli.js examples/window-light.srt examples/losslesscut.csv -o short.srt --report review.json
node cli.js examples/window-light.srt examples/paper-edit.txt -o recut.srt --csv clips.csv
```

The first example produces six captions. Review output cue 4 at 7.150–9.000 seconds. The second builds a matching CSV and SRT from a transcript selection. Without `-o`, the SRT goes to stdout and the summary goes to stderr. Named outputs must be new files. The optional JSON report contains counts, the edited duration in milliseconds and one-based review cue numbers with their timings. It omits caption text and paths.

## Use the library

```js
const { parseSrt, parseCuts, retime, formatSrt } = require('./core.js');
const input = parseSrt('1\n00:00:05,000 --> 00:00:07,000\nReady?');
const result = retime(input, parseCuts('4 - 6'));
console.log(formatSrt(result.cues)); // "Ready?" now spans 1–2 s
console.log(result.review);         // [0] because the end was clipped
```

Cue objects use `{ start, end, text }` and ranges use `{ start, end }`, all in integer milliseconds. `parseCuts(text, { cues })` accepts time ranges, CSV or a `cues` selection. `parseLosslessCutCsv(text, { onMarker })` reports skipped markers as `{ line, start }` to the optional callback. Use `fromCueSelection('2-3, 5', cues)` and `formatLosslessCutCsv(ranges)` to create a new segment list. `retime` returns new cues and these fields.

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
