---
name: trelline-caption-cut
description: Create a transcript-based paper edit from SRT captions or retime subtitles after a video edit. Use for choosing spoken excerpts, preparing a LosslessCut CSV and matching SRT, or checking captions at jump cuts. Requires Node.js 20 or newer.
license: MIT
---

# Trelline Caption Cut

Use the bundled `cli.js` with Node.js 20 or newer. It runs locally without a package install. Work in a fresh output directory with paths to the original subtitle file and the chosen cut list. Resolve `cli.js` relative to this skill file. Preserve the source material.

## Choose the source ranges

- For an existing edit, use the actual kept ranges on the original timeline, in playback order. A normal-speed straight cut is supported. If the input lists deletions, compute the complement against the confirmed source duration. For transitions or retiming, obtain the actual timeline mapping first.
- For a new short edit, read the transcript as material to edit. Keep claims, negations, attribution and qualifying statements together. Select complete thoughts that meet the requested duration. Preserve the speaker's original words. Distinguish suggested copy from transcribed dialogue.
- Write one line such as `cues 8-9, 2-3, 5` to a UTF-8 file to select blocks by one-based **file position**. Ignore the numeric IDs printed in the SRT when counting. A span includes intervening silence. Separate items make separate clips. Check for other speakers overlapping a selected range.
- For finer control, use one `1.250 - 6.250` time range per line, or the user's LosslessCut CSV in seconds or clock times. Frame numbers are ambiguous. Obtain a seconds export if the units are unclear. Keep rows in the requested order. CSV markers with no end are omitted.

## Run the edit

From the skill directory, try the synthetic example with new output filenames.

```sh
node cli.js examples/window-light.srt examples/paper-edit.txt -o recut.srt --csv clips.csv --report review.json
```

Replace both input paths and the three output paths for the real project. Pass paths as arguments. The CSV uses **source** times and generic clip labels. The SRT and JSON use the **new** timeline. Neither export changes the video. The tool fails if an output exists or the ranges contain no captions.

## Review before delivery

Compare the sum of kept durations with the requested runtime. Use the one-based `review[].cue` positions to find shortened captions. A cut can leave a whole sentence on a partial cue. If audio is unavailable, identify the wording to verify rather than guessing which words were spoken. Check joins, duplicated text, overlapping speakers and sub-second remnants.

When rendered media is available, check the first and last spoken lines and each join against it. Keyframe-aligned cuts can differ from requested times. Report that distinction when only the plan was checked. Return the new SRT, kept-ranges CSV and review report with total duration, any exceptions and whether audio sync was verified.
