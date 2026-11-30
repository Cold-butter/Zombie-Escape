# Zombie Escape: plan for the next version (on hold)

Status: BUILT as v6 on 2026-11-24 together with the group's feedback list (see docs/word/Zombie_Escape_New_Storylines_*.docx, section 2). Scene visuals (colored-pencil drawings) were discussed but not built.
Current live game: v5, https://claude.ai/artifact/C8PgdVvShiCYeKfxDkfT68

## 1. New storylines (both modes)
Source docs: docs/word/Zombie_Escape_New_Storylines_7Day.docx and _5Day.docx
Builders and data: scenario_revisions/v6_storylines/ (content.py, build_v6_doc.js, stops.json)

- Faster or safer route choice before every leg (interstate / back roads / convoy, night drive or wait for a plow)
- Outbreak news line on arrival at each county ("Lucas County, Ohio: High and rising fast")
- Surprise scenes; odds rise with the county's modeled infectious share (14 in the pool)
- Helping scenes at stops where 65+ share is 18% or more; bonus points and items (10)
- Supplies shrink with infection share, day and SVI; scarcity scenes below 45% (7)
- Cold damage per hour outdoors or asleep without heat at stops with a January normal of 32°F or colder; coat, shelter or heater stops it (8)
- Player travels alone; each rider makes food and water drain ×1.5 (two riders ×2); companion scenes (5)
- 5-day only: 3 final-push scenes
- Scene text 30 words max, choices 10 words max, 3 choices, at most 2 new scenes per stop (20-second timer)

- Added Nov 24 (now in the docs): rain and freezing rain (NOAA precipitation), mountain passes (station elevation), people on foot (SVI no-vehicle share), callbacks to earlier choices, daily safe zone radio and gate scenes, 7 endings, 6 side missions, "what other players chose" at forks, daily challenge seed, fatigue and car condition meters

## 2. Simpler end screen
- Verdict headline with the cause in one sentence
- Three numbers: score, days lasted, distance
- "You beat X% of players on this route" + three bars (score, days survived, times injured) showing you vs the route average, and one tip from what survivors did
- Under ~5 runs on a route: "You're one of the first to try this route"
- One outbreak line: infectious share at each stop reached, plus one plain sentence
- Three key moments (two worst, one best) from the health/supply log
- Buttons: Play again, Try a different route, Show all details
- Current charts, tables and SEIR curves move behind "Show all details" (open by default in developer mode)

## 3. Mini games
- Team dislikes the code-guessing games (Keypad Hack, Crack the Supply Locker, Decode the Radio): hard, sometimes no hint. Replacement ideas proposed Nov 24; waiting on the team's pick.

## 4. Group feedback
(add here)
