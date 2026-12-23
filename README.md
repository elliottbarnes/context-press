# Context Press

[Open Context Press](https://elliottbarnes.ca/context-press/) · [Project index](https://elliottbarnes.ca/#context-press)

A local prompt builder and a small public benchmark for deciding how much evidence to include in a code review. The builder ranks whole files, rejects common sensitive inputs, removes exact duplicates and shows the final packet before export. The sample lab uses the same packing code on two fictional Newfoundland projects.

## Try a review

The first example asks why a ferry display misses the last departure. With a 300-token budget, **Review & export** shows the schedule and its tests. The failing boundary case uses the exact departure minute. The code checks for a strictly later sailing. You can see the mismatch without sending the full board, styling or duplicate source to a model.

1. Choose local UTF-8 files or paste a redacted excerpt. The first import replaces the example. The initial budget for your files is 4,000 estimated tokens unless you’ve set a different limit.
2. Type the question you plan to ask. Auto-fit gives each distinct search term five points for a filename match and one for a body match. It ignores common words, favours smaller files on ties and preserves input order when both match. Files that do not fit are skipped whole.
3. Check or uncheck a file for manual selection. **Left out** shows exclusions and reasons. **Auto-fit** resumes automatic selection. Export stays disabled while the estimate exceeds the budget.
4. Read the whole packet before copying or saving it. **Clear all** removes the working set and stops a pending batch after the current read returns.

The exact byte counts measure UTF-8. Source includes accepted duplicates and unselected files. Packet includes the question, a handling instruction, filenames, fences and whole selected files. A short input can grow because of this overhead. Token estimates divide bytes by four and round up. This can undercount code and multilingual text. It does not predict a provider’s bill.

## Run the full application

Use Node.js 24. There are no dependencies to install, API keys, environment files or accounts. On a machine with Git and Node installed, run the following commands.

```sh
git clone https://github.com/elliottbarnes/context-press.git
cd context-press
npm test
npm start
```

Open [the local app](http://127.0.0.1:8080/). Change the port with `PORT=8081 npm start`. The development server binds to IPv4 loopback, validates the Host header and serves only the app files and the read-only benchmark. Stop it with Ctrl+C.

## Newfoundland sample lab

Follow **Lab** and choose **Compare samples**. A separate control sets the same budget for both fictional projects. This leaves the builder and your working files untouched.

| Estimated budget | Harbour Loop ferry | St. John’s night market |
| --- | --- | --- |
| 160 | A test without its implementation | Implementation without the test |
| 300 | Both files, 960 B from 2,691 B | Both files, 826 B from 2,388 B |
| 500 | The stylesheet also fits | Same two files as at 300 |

The market groups listings by UTC day. A local Friday evening can already be Saturday in UTC. A useful review needs the code and its example with the local offset. The 300-token preset covers both cases at less than half of each original byte count. The listings and sailing times are synthetic.

## Architecture and API

| Component | Responsibility |
| --- | --- |
| `docs/app.js` | Local file selection, preview, explicit clipboard or text export and reset |
| `docs/press.js` | Reusable text checks, duplicate detection, ranking, packing and byte measurement |
| `docs/samples.js` | Public fixtures, three presets and a shared benchmark function |
| `docs/lab.js` | The only network caller, triggered by the comparison button. It reads just the lab’s preset. |
| `api/bench.js` and `server.mjs` | A read-only Node handler and a loopback development server |
| `build.mjs` and `site-files.mjs` | Validate the release list, copy the app and materialize six deterministic JSON responses |

The local live endpoint accepts GET with exactly two parameters in the order shown. Valid sample IDs are `ferry` and `market`. Valid budgets are `160`, `300` and `500`. There is no upload or custom prompt endpoint.

```sh
curl --fail 'http://127.0.0.1:8080/api/bench?sample=ferry&budget=300'
```

```json
{
  "sample": "ferry",
  "budget": 300,
  "sourceBytes": 2691,
  "packetBytes": 960,
  "sourceTokensEstimate": 673,
  "packetTokensEstimate": 240,
  "files": ["schedule.test.js", "schedule.js"]
}
```

Unexpected parameters, body indicators or unsupported values produce 400. Cross-origin browser fetches marked as same-site or cross-site produce 403. Other methods produce 405. Errors never echo submitted values.

The hosted app requests the equivalent [published JSON](https://elliottbarnes.ca/context-press/api/bench/ferry-300.json) at `./api/bench/{sample}-{budget}.json`. Only the loopback server marks its HTML for live queries. Static previews work at a subpath. If either response is unavailable, the tab recomputes both examples using built-in fixtures and labels the result accordingly.

## Privacy and security

- The private builder never uploads contents, questions, filenames, counts or budgets. The lab makes two same-origin GET requests only after a click. They include the public fixture IDs and lab preset. Requests omit cookies and referrers and reject redirects. The host can observe ordinary request metadata such as the visitor’s IP address.
- The app uses no model calls, analytics, persistent browser storage, service worker or third-party assets. A restrictive content security policy permits only same-origin scripts, styles, images and sample fetches. Preview text is inserted as plain text and never executed.
- Each session accepts 100 entries including rejected files, up to 256 KiB each and 3 MiB total readable input. Oversized, unsupported, hidden and commonly sensitive names are skipped before reading. Decoded text is screened for control characters and possible credentials. Browser file selectors usually omit parent directories. The app cannot enforce repository ignore rules it cannot see.
- Filters can miss secrets, personal material or malicious instructions. Only use trusted, redacted inputs. Clearing the page cannot remove exports, clipboard history or other copies outside the app.

## Verify and release

```sh
npm test
npm run build
python3 -m http.server 8082 --bind 127.0.0.1 --directory dist
```

The tests cover file screening, pending-read cancellation, ordering, Unicode byte counts, budgets, endpoint rejection, host restrictions and byte parity of all six static and live responses. The release contains seven app files and six public JSON files. Unexpected files or links stop the build. Generated output stays outside Git.

In [the static preview](http://127.0.0.1:8082/), try the sample lab at a narrow width and with a keyboard. The network panel should show no builder requests after page load. Compare samples and check that exactly the two preset JSON files are requested. Change the preset and confirm that the builder remains unchanged. Block the JSON requests after loading the page to test local fallback.

The [portfolio repository](https://github.com/elliottbarnes/my-website) publishes the reviewed `dist/` bundle under `/context-press/` through its checked pull request and Firebase Hosting release. No live function or separate hosting project is required. Verify the public page and both sample cards after deployment. To roll back, revert the portfolio bundle change through the same checks.
