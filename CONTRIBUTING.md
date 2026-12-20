# Contributing to SRT Keeplist

Bug reports from editors are especially useful. Share a tiny invented SRT, the ranges you kept, the expected timing and the actual result. Include your browser or Node version. Please keep client files, real transcripts, personal details and credentials out of issues and pull requests.

## Make a change

1. Fork the repository and make a branch for one change. For a new format or a change in timing behavior, explain the workflow in an issue first.
2. Edit `core.js` for timing, `cli.js` for command-line behavior, or `index.html` and `web/` for the editor. Keep the offline build usable from disk.
3. Add a regression test in `test/` for a bug. Run `node --test` and `node scripts/build.js` with Node 20 or newer. No install step is needed.
4. Explain what changed and how you tested it in the pull request. If you used an AI tool, describe which parts it helped with and check its work. Keep generated builds and private footage out of the repository.

## Check the editor by hand

Open the built file without a network connection. The sample should show three ranges, a 14-second result, six output cues and one clipped caption. Filter to Review, edit that caption and export. Reopen the result and check the wording. Try an invalid range such as `7 - 2` and confirm that the app points to the line and disables export.

## Useful first contributions

- Bring an anonymized, minimal example of SRT formatting that your editor exports differently and propose a test.
- Improve keyboard navigation or screen reader feedback in the output list, with steps to verify the change.
- Document a reproducible workflow for getting source in and out times from an editor you use, with a synthetic example.
