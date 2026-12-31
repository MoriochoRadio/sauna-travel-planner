<img src="docs/readme/banner_en.png" width="100%" alt="sauna-travel-planner — Day trips planned around a Korean sauna or hot spring. Solo personal project, July to December 2026, built with AI coding tools. 101 baths listed (TourAPI data, as of 2026-12-24), 21 of 24 scheduled weekly syncs succeeded, 277 unit tests plus 18 browser E2E tests">

<div align="center">

[![CI](https://github.com/MoriochoRadio/sauna-travel-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/MoriochoRadio/sauna-travel-planner/actions/workflows/ci.yml) ![Next.js](https://img.shields.io/badge/Next.js-15.5-000000?logo=nextdotjs&logoColor=white) ![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black) ![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)

**See it live → [sauna-travel-planner.vercel.app](https://sauna-travel-planner.vercel.app)**

[한국어](README.md) | **English**

</div>

> [!IMPORTANT]
> A personal project I made to plan my own sauna trips; the app itself is in Korean. Places, opening hours and fees are copied from the Korea Tourism Organization TourAPI, so they can differ from reality, and the app does not book or take payment. Most of the code was made with AI coding tools; what I did and what AI did are listed [below](#work-split-with-ai).

## At a glance

<table>
<tr><th width="130" align="left">Intent</th><td>Put a sauna or hot spring in the middle, and show a day course right away that adds only nearby restaurants, sights and lodging</td></tr>
<tr><th align="left">Period · Team</th><td>Jul – Dec 2026 · solo · personal project</td></tr>
<tr><th align="left">Stack</th><td>Next.js (App Router) · React · TypeScript · Tailwind CSS · Zod · Leaflet + OpenStreetMap · Korea Tourism Organization TourAPI · Kakao Local search · Vitest · Playwright · GitHub Actions · Vercel</td></tr>
<tr><th align="left">My role</th><td><b>Chose the topic and requirements, made the direction calls (keep the original app instead of the full rewrite I handed to AI in Aug 2026 · remove the AI course generation feature), obtained the API keys and deployed — the implementation was done with AI coding tools</b></td></tr>
<tr><th align="left">Key results</th><td><b>101 baths</b> (hot springs · jjimjilbang bathhouses · saunas) and the 891 restaurants, sights and lodgings used in courses, taken from TourAPI; rules build a day-trip to 4-day course for each bath (as of 2026-12-24)<br><b>21 of 24</b> scheduled weekly runs that fetch the regional restaurants, sights and lodgings (the weekly sync) succeeded (by GitHub Actions result), the latest 13 in a row<br><b>277 unit tests</b> · 18 browser E2E tests; the automated checks (CI) on main have passed 30 times in a row since the 21 failures on the first day</td></tr>
</table>

<p align="center">
<a href="#1-why-i-built-it">Why I built it</a> ·
<a href="#2-what-it-does">What it does</a> ·
<a href="#3-how-i-built-it">How I built it</a> ·
<a href="#4-results-and-limits">Results and limits</a> ·
<a href="#5-review">Review</a> ·
<a href="#code-and-running-it">Code and running it</a>
</p>

## 1. Why I built it

When I planned a sauna or hot spring trip, search gave me one place at a time, and I had to look up what to eat and see around it by going back and forth between a map app and blogs. Two baths in one day is tiring and a meal needs some distance from a bath, so I needed a tool that places the bath first and fills in around it.

| Problem | Today | This project |
|---|---|---|
| **Route** | Find a bath, then search restaurants and sights separately and join them by hand | Shows, right in the list, a course for each bath with nearby restaurants, sights and lodging |
| **Bathing&nbsp;rules** | Work out yourself how many baths a day and when | One bath a day in the morning; the rest only within 15 – 25 km in a straight line, left empty if there is none |
| **Closed&nbsp;days** | Check each place to see if it is open that day | Moves baths closed on the chosen date to the end of the list, leaves closed restaurants and sights out of the course, and shows the original text when it could not be read |

## 2. What it does

It opens with a nationwide bath list and a course for each bath, set to the coming Saturday, and builds them again when you change the region, date or length (day trip to 4 days). Tap a bath to open a timetable by hour and a map with numbered pins.

<img src="docs/readme/screens.png" width="100%" alt="Three mobile screens (app text in Korean). 1 First screen: region nationwide, date 2026-12-26, choices for day trip · 2 days · 3 days · 4 days, filters nearest first · open-air bath · 10,000 won or less · 24 hours, and the first row of the 101-bath list, 우리유황온천, a hot spring in Seoul (adult 15,000 won, 05:30~21:00, about 37 min · 3.8 km of travel). 2 Course: a route map with four numbered pins, Seoul day-trip course, travel about 37 min · bath fee 15,000 won · sunset 17:19. 3 Place detail: hours 05:30~21:00, open all year, adult fee 13,000 won on weekdays · 15,000 won on weekends, with the original Korea Tourism Organization text below">

<p align="center"><sub>Real screens captured on 2026-12-24 at mobile width (390px) from a local run of the same commit as the deployed site.</sub></p>

| User | What they can do |
|---|---|
| **Someone planning a sauna or hot spring trip** | Filter by open-air bath · 10,000 won or less · 24 hours · family bath · jjimjilbang · hot springs only, and swap just the slot they do not like for a nearby candidate |
| **Someone who wants to keep or send a course** | Save in the browser (up to 30) and share a link that carries the region, date and swapped slots |
| **Someone looking at one district** | Pick one of 230 districts to find more baths within 10 km through Kakao Local search (when the server has a key) |

## 3. How I built it

Places are fetched every week and stored in the repository, and courses are computed in the browser by rules that use no network. The server is asked only for districts that need live Kakao search.

```mermaid
flowchart LR
    R[Topic · requirements<br/>a day course around a bath] --> P
    T[Korea Tourism Org. TourAPI] --> S[Weekly sync<br/>GitHub Actions]
    S --> J[Stored as received<br/>data files in the repo]
    J --> X[Reading the text<br/>hours · closed days · fees]
    X --> P[Course rules<br/>shared by browser and server]
    K[Kakao Local search<br/>server adds live baths] --> P
    P --> U[List · timetable · route map<br/>Next.js · Leaflet]
    V[API keys · deploy<br/>Vercel] --> U
    classDef mine fill:#FFFFFF,stroke:#C8322B,stroke-width:3px,color:#C8322B
    classDef plain fill:#FFFFFF,stroke:#9AA0A8,stroke-width:1px,color:#2B3038
    class R,V mine
    class T,S,J,X,P,K,U plain
```

<p align="center"><sub>Thick red border = steps I decided or did myself · gray = automated steps built with AI coding tools</sub></p>

### Work split with AI

| | Work |
|---|---|
| **AI&nbsp;coding&nbsp;tools** | The app · course rules · weekly sync scripts · tests · docs, and three screen redesigns in Dec 2026. All 42 commits since 2026-07-14 (automatic data commits excluded) are recorded as co-authored by Claude, and 8,262 of today's 9,593 lines of code (86%, by git blame, the 3 generated data files excluded) come from those commits. In Aug 2026 I also handed a full rewrite to Manus once |
| **Me** | Chose the topic and requirements (a day course around a sauna), decided to keep the original app instead of the rewrite, decided to remove the feature that built courses with a language model (LLM), obtained the TourAPI and Kakao keys and deployed to Vercel |

<table>
<tr><th width="90" align="left">Situation</th><td>In Aug 2026 I handed a full rewrite to an AI agent (Manus). The screens and source labels got better, but it had only <b>6 places</b>. The original app covered 230 districts and had live Kakao search and rule-built courses.</td></tr>
<tr><th align="left">Action</th><td>I did not switch to the rewrite and kept the original app as the main line. From the rewrite I moved over only the 3 travel guides, the 6 verified places and the visual style (colors and first-screen graphic), and left the rewrite as it was on the <code>manus/ongihaeng-rebuild</code> branch (31 commits).</td></tr>
<tr><th align="left">Result</th><td>The original app is what is deployed today. The 3 travel guides are still in use; the 6 places were removed in Dec 2026 when every place moved to TourAPI, and rules now build every course for <b>101 baths</b>.</td></tr>
</table>

## 4. Results and limits

| Item | Result |
|---|---|
| Place&nbsp;data | **101 baths** (hot spring · spa 64 · jjimjilbang 23 · sauna 14) plus 311 restaurants · 308 sights · 272 lodgings used in courses, all from the Korea Tourism Organization TourAPI (as of 2026-12-24, synced weekly). Bath hours were read as values for 80, closed days for 92 and fees for 80; the rest show the original text |
| Weekly&nbsp;sync | **21 of 24** scheduled runs succeeded (by GitHub Actions result, 2026-07-13 to 12-21; failures on 08-03 · 08-17 · 09-21, then 13 in a row). These 24 runs synced the regional restaurants, sights and lodgings; the bath step was added on 2026-12-23 and the baths were fetched by 2 manual runs that day |
| Shrinking&nbsp;responses | Seoul sights received from TourAPI fell from 366 (09-30) to 183 (11-09). The run log said ok every time, so it was found in the Nov 2026 review; 494 on 11-16, when the query switched to legal-district codes |
| Tests · CI | **277 unit tests** pass (latest CI run on main, 2026-12-23; same result locally on 12-24). Of the 18 browser E2E tests, which click through the real screens, 1 passed on retry in that run. Of 60 CI runs on main, all 21 failures were on the first day (2026-07-09), and the 30 runs since the last failure all passed |
| Deployment | The Vercel address opens and shows 101 baths. The district search API returns 25 Kakao results for Jongno-gu, Seoul (checked 2026-12-24) |

> [!WARNING]
> **Limits** — Place data comes from the Korea Tourism Organization and can be wrong or out of date, and temporary closures and substitute holidays are not reflected. Travel time is an estimate: straight-line distance times 1.3. Nearby places are still missing for 66 baths, and in 31 of the 101 day-trip courses for 2026-12-26 at least one slot is left empty as "free meal" or "free time" (lunch 21 · dinner 26 · sight 8). The repository holds no record of real trips or user feedback, and live Kakao search was checked only through the API response for one district, Jongno-gu in Seoul.

## 5. Review

I had the app fall back to rules whenever LLM course generation failed, and the service looked fine, so I did not know the LLM had not run for weeks without a key: **a fallback path that works well hides the fault**. The full rewrite by an AI agent improved the screens but cut the places to 6, which taught me that moving over only the good parts beats replacing everything.

**If I did it again**, I would build it from the start so that a running fallback is recorded in the run log I check, not shown to users as a warning, and a feature that has quietly stopped is noticed at once.

## Code and running it

| Location | Contents |
|---|---|
| [`src/ai/`](src/ai/) | Course rules (`fallback.ts`) · computation shared by browser and server (`plan.ts`) · adding live Kakao baths (`engine.ts`). The folder name dates from Jul 2026, when an LLM was used |
| [`src/data/`](src/data/) | Places fetched by the weekly sync (`baths.generated.ts` · `seed.enriched.ts`) and the text reader (`tour-parse.ts`) |
| [`src/components/`](src/components/) · [`src/app/`](src/app/) | Screens (list · course · map) and API routes |
| [`scripts/`](scripts/) · [`.github/workflows/`](.github/workflows/) | TourAPI weekly sync scripts, CI and the scheduled run |
| [`e2e/`](e2e/) | Browser E2E tests (Playwright) |

```bash
npm ci
npm run dev      # http://localhost:3000
npm test         # unit tests (Vitest)
npm run build    # production build
```

Node.js 20 or later is enough (checked with Node 24 on 2026-12-24), and it works without keys on the places stored in the repository. Only live district search needs `KAKAO_REST_KEY` in `.env.local`.

## More

| Document | Contents |
|---|---|
| [Full&nbsp;project&nbsp;notes](docs/프로젝트_기록.md) | The entire previous README (features · data sources and terms of use · security status · key design decisions · retrospective, in Korean) |
| [TourAPI&nbsp;weekly&nbsp;sync](docs/프로젝트_기록.md#tourapi-주간-동기화) | What is synced · how places are picked · what happens on failure · how to renew the key (in Korean) |
| [Review&nbsp;log](docs/review.md) | Problems found and fixed in the Jul – Dec 2026 reviews, and what was deferred (from the verification summary down it dates from Jul 2026 and describes features that no longer exist; in Korean) |
| [Screen&nbsp;design](docs/design/ui-design.md) · [Deployment&nbsp;guide](docs/deployment.md) | The reference for the current screens, and the Vercel deployment steps (in Korean) |
| [Planning · design&nbsp;docs](docs/PRD.md) | Written at the first design in Jul 2026, so parts differ from today (`docs/IA.md` · `docs/analysis/` · `docs/design/`, in Korean) |

<sub>Place data · photos: Korea Tourism Organization TourAPI · Map: © OpenStreetMap contributors · Live bath search: Kakao Local · Opening hours and fees can change, so please check before you go · code under the [MIT License](LICENSE) · [third-party terms](THIRD_PARTY_NOTICES.md)</sub>
