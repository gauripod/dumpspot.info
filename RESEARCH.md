# Research record

What the DumpSpot study asks, how it works, what is recorded, and what it can't tell you.

Run it: `#/research`. Code: `js/data/studydata.js` (design, checks, statistics), `js/views/study.js`
(the session), `js/views/research.js` and `js/views/studycharts.js` (results), `scripts/research.sql`
(storage).

## Where it stands

- Version 2 of the study is built and has been tested from start to finish.
- **There are no findings.** Nobody has taken it yet.
- Answers can be shared once `scripts/research.sql` has been run on the database. Until then they stay
  on the device they were given on, and are sent when the table exists and the person opens the
  research page again.

If you plan to take it, take it before reading on.

## The question

What makes people report trash?

| | Area | Question | How |
|---|---|---|---|
| RQ1 | HCI | Does the form of a report change how bad a spot seems, and whether people would report it? | The same real report as a photo, a map or words |
| RQ2 | Spatial | Do people report less when a spot is further from home? | "On your street", "a 10 minute walk", "across the city" |
| RQ3 | Behaviour | Do people step back once others have reported? | Nobody, 3 or 20 people before you |
| RQ4 | Spatial, HCI | Where do people send one crew, and does showing how bad each spot is move it? | Tap a map of six real Delhi reports. Half see equal dots, half see bigger dots for worse spots |
| RQ5 | Civic | Whose job is it, and what gets in the way? | Two questions |

## Design

- RQ1 to RQ3 are within people: everyone sees every condition. RQ4 is between people.
- Each person rates 12 reports: 6 for form, then 3 for distance and 3 for crowd, in random order.
  Form always comes first. Order inside each part is random.
- A Latin square decides which report is seen under which condition. Each person sees a report once
  within a part, and across groups every report appears under every condition. People are put in groups at random.
- Ratings go from 1 to 5. "How bad is it?" is asked in the form part only. "How likely are you to
  report it?" is asked every time.
- People don't see these questions before taking part, only what they'll do. Results are hidden until
  they've taken it or chosen to look, and looking first means their answers aren't counted.

## Reports used

Real reports, fixed by ID in `js/data/studydata.js`, so everyone sees the same ones: 12 for ratings and
6 in Delhi for the crew map (some are in both). 14 of 20 reports were usable when they were picked.
Left out: one with no working photo, four with a wrong saved location, and one whose photo is mainly
of people. If any of these reports can't be loaded, the study doesn't start.

## What is recorded

Nothing until the person presses Send. No name, email, location or device ID.

| CSV column | Meaning |
|---|---|
| `session` | Random ID, made for this session |
| `version` | Version of the study |
| `counted` | Whether the charts use it |
| `repeat` | Taken before on this device |
| `saw_results` | Had opened the results or the download first, on this device |
| `screen` | `phone` (under 720 px wide) or `wide` |
| `total_seconds` | Time from opening the first screen to the last answer |
| `part` | `form`, `dist`, `crowd`, `crew`, `prior`, `who` or `stop` |
| `position` | 1 to 16, in the order asked |
| `report` | The report shown |
| `condition` | What was varied |
| `how_bad`, `would_report` | Ratings, 1 to 5 |
| `answer` | Answers to the three questions. `stop` can have several, separated by spaces |
| `lat`, `lng` | Where the crew was sent |
| `ms` | Time from when the stimulus was ready to the last choice |
| `loaded` | Whether the photo or map had loaded. After 9 seconds people can answer anyway |

The database adds the date, with no time. The site lets people add and read answers, not change or
delete them.

## What the charts use

- Only complete sessions that fit the design. Anything else is ignored.
- Not repeats, people who saw the results first, or sessions with a median time under 0.8 s a report.
- Not ratings given before the photo or map had loaded.
- Each person is averaged first, so everyone counts once. Intervals are 95% t intervals, from 5 people
  up. Under 20 people the page says it's too few to conclude anything.
- The comparison point on the crew map is the one with the smallest average distance to the six reports.

Everything that fits the design is in the download, including what the charts leave out.

## What it can't tell you

1. It asks what people say they'd do, not what they do. Distance and crowd are imagined.
2. Few reports, all of kinds and places people happened to report. It may not hold for others.
3. Anyone can take it, so it's whoever turns up, not a sample of a city.
4. Repeats and seeing the results are only known per device.
5. Anyone can send made-up answers that look right. Check the data before relying on it.
6. Words show the kind of trash only, photos show much more. RQ1 compares these three as DumpSpot shows
   them, not the same facts in three forms.
7. Distance and crowd are always shown with a photo, after six ratings. Practice and tiredness are part
   of them.
8. On the crew map people can zoom, and don't see photos. The point nearest to all six isn't
   necessarily the best one for a crew.
9. Intervals treat the 1 to 5 scale as even steps, and don't account for the reports being a sample.

## Before relying on results

- Write down the expectations, how many people are needed, and the analysis. This hasn't been done.
- Pilot it with a few people. Four minutes is a guess until then.
- Check whether it needs ethics approval where it's run.
- Any change to the design needs a new `VERSION`. Versions can't be pooled.

## Log

| Date | What happened |
|---|---|
| 19 Nov 2026 | Version 1 (`b6d68af`): did a 3D view help people understand a city's reports, against a map and a dashboard? Made-up reports, answers kept in the browser |
| Dec 2026 | Version 1 checked. Its 2D map couldn't show what one task asked, the dashboard could be marked wrong for a correct reading, the clusters were too small, order was balanced only on one device, and answers never came back. Retired. It has no known participant data |
| Dec 2026 | Version 2: new questions, real reports, saved answers, open data and charts |
| Dec 2026 | Version 2 tested with simulated answers, on a stand-in for the database: balance of the design, intervals, rejection of bad rows, saving, sending later, 2,500 sessions. None of it was saved to the real database, and none of it is a finding |
