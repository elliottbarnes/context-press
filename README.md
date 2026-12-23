# Context Press

[Open the tool](https://elliottbarnes.github.io/context-press/) · [Portfolio](https://elliottbarnes.ca/#context-press)

Fit whole files into one review prompt. The example asks why a ferry board misses its last departure. A 300-token estimate brings in the schedule and its tests. The duplicate, departure data and stylesheet stay out. Open **Review & export** to inspect the exact packet before you copy it or save a text file.

## Use your own files

1. Add UTF-8 source files or paste a short excerpt. The first import replaces the example. The default for your files is 4,000 estimated tokens unless you set a budget.
2. Enter the question you plan to ask. Auto-fit gives each distinct term five points for a filename match and one for a body match. Ties favour the smaller file, then input order. Files that do not fit are skipped whole.
3. Check or uncheck any file to select manually. **Left out** shows exclusions and reasons. **Auto-fit** returns to automatic selection. Export stays disabled while the estimate exceeds the budget.
4. Review the full packet, including its filenames and question. Share only material you are allowed to share. **Clear all** removes the working set and stops pending imports after the current read.

Byte counts measure UTF-8 exactly. Source counts all accepted bytes, including identical copies and unselected files. Packet counts the question, a short handling instruction, filenames, fences and selected contents. For the example, 2,691 source bytes become 960 packet bytes. A short input can grow because of the framing.

The estimate divides packet bytes by four and rounds up. This rough convention can undercount code and multilingual text. Your model has its own tokenizer. Check usage with the provider before relying on a particular cost or context limit.

## Privacy and limits

- The static app makes no model calls, file uploads or analytics requests. It has no dependencies, accounts, browser storage or service worker. The hosting provider serves the app assets. Source and portfolio links navigate only when you follow them.
- Choose up to 100 individual files or snippets per session, including rejected entries. A single file can be at most 256 KiB. The combined readable input limit is 3 MiB. The interface reports files it leaves unread.
- The app skips common generated and sensitive names before reading. It checks UTF-8 decoding, unsafe control characters, possible credential patterns and exact duplicate text. The browser usually supplies only a basename, so the app cannot inspect unseen parent paths or apply your repository's ignore rules.
- Filters can miss secrets, personal material and misleading instructions. Use trusted, redacted inputs. A prompt warning cannot guarantee how a model will handle file content. File text is displayed as text and never executed.
- Copy and save explicitly move data outside the tab. Clipboard history, saved files, extensions and system backups are outside the app's control. Clearing the working set does not erase those copies.

## Run locally

Use Node 24 to test. No install step is required. Serve only the release directory on loopback for development.

```sh
node --check docs/app.js
node --test
python3 -m http.server 8080 --bind 127.0.0.1 --directory docs
```

Open [the local page](http://127.0.0.1:8080/). Try a keyboard-only selection, a 64-token limit, duplicate text, an intentionally oversized file and a text download. Check that the downloaded size matches the packet bytes. On a narrow screen, scroll through the file list and open the review dialog.

## Release

Run the checks above and review the change before merging. GitHub Pages serves only `/docs` on `main`. The release test checks that the five expected files are the only files in that directory. No application server, deployment key or custom Actions workflow is required. Revert the merge and check the live files again to roll back.
