"""Writes src/lib/airportData.ts from mwgg/Airports' airports.json (MIT licence).

  python3 -I scripts/make-airports.py path/to/airports.json

Kept for each airport: its code, its time zone, its position to the nearest degree.
"""
import collections
import json
import sys

zones = collections.defaultdict(list)
for a in json.load(open(sys.argv[1])).values():
    code = (a.get('iata') or '').strip()
    if len(code) == 3 and code.isalnum() and code == code.upper() and a.get('tz') and code != '000':
        # Two zones browsers may not know under these names.
        zone = {'Asia/Choibalsan': 'Asia/Ulaanbaatar'}.get(a['tz'], a['tz'])
        zones[zone].append(f"{code}{round(a['lat'])},{round(a['lon'])}")
with open('src/lib/airportData.ts', 'w') as f:
    f.write('// Made by scripts/make-airports.py from github.com/mwgg/Airports (MIT licence, (c) mwgg). Don\'t edit.\n')
    f.write('// A line per time zone: its name, then each airport (code, latitude,longitude).\n')
    f.write('export const AIRPORT_DATA = `\n')
    for z in sorted(zones):
        f.write(f"{z} {' '.join(sorted(zones[z]))}\n")
    f.write('`\n')
