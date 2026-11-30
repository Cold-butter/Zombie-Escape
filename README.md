# Zombie Escape: Choose to Survive

A zombie survival road-trip game built on real Census, CDC, NOAA and road data, with an SEIR outbreak model.

**Play it:** (https://cold-butter.github.io/Zombie-Escape/)

You start in one of 7 U.S. cities in January and have 7 days (or 5 in the shorter mode) to reach a safe zone before its gates seal. Every stop is a real county with real population density, a real January climate and real road distances. Your choices, the weather and a spreading outbreak decide whether you make it.

ACC 380K (Predictive Analytics) group project.

## What's real and what's fictional

| Real data | Used for |
| --- | --- |
| U.S. Census population estimates and TIGERweb land area | County density, which drives how fast the outbreak spreads |
| CDC/ATSDR Social Vulnerability Index 2022 | Scarcity of supplies, traffic delays, age effects on spread |
| NOAA 1991–2020 January climate normals | Cold damage, driving speed, crash risk, spread |
| OpenStreetMap / OSRM road routing | Distances and drive times between stops |
| EPA fueleconomy.gov and maker specs | Vehicle mileage and tank sizes |
| Published R0 studies and CDC rabies reports | Calibrating the fictional disease |

The zombie disease, the SEIR rates and the game's balance numbers are assumptions, and each one is labeled in the code and in `docs/`. Full source notes are in `data/data_sources.md`, and `docs/Zombie_Escape_How_the_Game_Works.docx` explains every system in the game.

## How it works

- **Outbreak:** each county runs its own SEIR model (Susceptible, Exposed, Infectious, Removed), solved hourly with Runge–Kutta. The infectious share where you are sets the danger level, your infection risk and how scarce supplies are.
- **Choices:** every scene has options rated Best, Okay, Risky or Worst. The rating sets the injury chance, the points and the next mini game's difficulty. No choice ever loses points.
- **Stats:** health, food, water and fuel. Fuel burns at the car's EPA mpg.
- **Randomness:** every random event uses its own seeded roll, so the same seed replays the same run.
- **Mini games:** 18 mini games, picked after every second answer.

## Run it yourself

```bash
python server.py            # then open http://localhost:8000
python play.py              # console version
```

Opening `web/index.html` directly in a browser also works.

## Project layout

| Folder | Contents |
| --- | --- |
| `web/` | The browser game (HTML, JavaScript, music) |
| `zombie_sim/` | The Python version of the game engine and the SEIR model |
| `content/` | Scenes, routes, missions and rules (JSON) |
| `data/` | The real datasets and source notes |
| `tools/` | Build scripts and the Monte Carlo survival report |
| `tests/` | Python tests and browser tests |
| `docs/` | Math notes, architecture and game documentation |
| `reports/` | Survival report and charts |

## Tests

```bash
pip install -r requirements.txt
python tools/build_web.py         # rebuild web/data.js from content/
python -m pytest -q tests         # 128 tests, including Python vs. JavaScript parity
python tools/monte_carlo_report.py --runs 1000
```
