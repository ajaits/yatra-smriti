#!/usr/bin/env python3
"""Convert exported Yatras.csv and Places Extracted.csv into Yatra Smriti JSON.

Open-source helper for self-hosters who edit their pilgrimage log in a
spreadsheet and export CSVs to bundle into data/yatra-data.json.
"""

import argparse
import csv
import json
import os
import re
from urllib.parse import parse_qs, urlparse


def extract_youtube_id(url: str) -> str:
  if not url:
    return ""
  parsed = urlparse(url.strip())
  host = (parsed.hostname or "").lower()
  if "youtu.be" in host:
    vid = parsed.path.lstrip("/").split("/")[0]
    return vid if len(vid) == 11 else ""
  if "youtube.com" in host or "youtube-nocookie.com" in host:
    if parsed.path.startswith("/watch"):
      vid = parse_qs(parsed.query).get("v", [""])[0]
      return vid if len(vid) == 11 else ""
    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) >= 2 and parts[0] in ("shorts", "embed", "live"):
      return parts[1] if len(parts[1]) == 11 else ""
  m = re.search(r"([A-Za-z0-9_-]{11})", url)
  return m.group(1) if m else ""


def compute_tags(name: str, deity: str, location: str, use_3d: bool) -> list[str]:
  blob = f"{name} {deity} {location}".lower()
  tags = []
  if any(
      k in blob
      for k in (
          "char dham",
          "badrinath temple",
          "shree jagannath",
          "dwarkadhish",
          "rameswaram",
      )
  ):
    tags.append("char-dham")
  if "divya desham" in blob or "divya deshams" in blob:
    tags.append("divya-desham")
  if any(
      k in blob
      for k in (
          "shiva",
          "jyotirlinga",
          "kedarnath",
          "doleshwor",
          "pashupatinath",
          "kashi vishwanath",
          "lingaraj",
          "mahadeva",
          "vadakkunnathan",
          "brihadeeswarar",
          "rameswaram",
      )
  ):
    tags.append("shiva")
  if any(
      k in blob
      for k in (
          "vishnu",
          "krishna",
          "rama",
          "narasimha",
          "ranganatha",
          "sarangapani",
          "padmanabha",
          "guruvayur",
          "muktinath",
          "badrinath",
          "dwarka",
          "jagannath",
          "vishnupad",
          "budhanilkantha",
      )
  ):
    tags.append("vishnu")
  if any(
      k in blob
      for k in (
          "devi",
          "kali",
          "durga",
          "bhagavathy",
          "meenakshi",
          "vaishno",
          "manakamana",
          "bindhyabasini",
          "chottanikkara",
          "hadimba",
          "kanyakumari",
      )
  ):
    tags.append("devi")
  if use_3d or "himalaya" in blob:
    tags.append("himalaya")
  if any(
      k in blob
      for k in (
          "ganga",
          "godavari",
          "pamban",
          "triveni",
          "phewa",
          "lake",
          "sangam",
      )
  ):
    tags.append("river-sea")
  return tags or ["heritage"]


def convert(yatras_csv: str, places_csv: str, out_json: str, include_companions: bool = False):
  with open(places_csv, "r", encoding="utf-8-sig", newline="") as f:
    places_reader = list(csv.DictReader(f))
  with open(yatras_csv, "r", encoding="utf-8-sig", newline="") as f:
    yatras_reader = list(csv.DictReader(f))

  places_by_trip = {}
  places = []
  for row in places_reader:
    yatra_id = (row.get("Yatra ID") or "").strip()
    if not yatra_id:
      continue
    stop_num = int((row.get("Stop #") or "1").strip() or "1")
    name = (row.get("Sacred Place Name") or "").strip()
    location = (row.get("City / State") or "").strip()
    deity = (row.get("Deity / Tradition") or "").strip()
    lat = float((row.get("Latitude") or "0").strip() or "0")
    lng = float((row.get("Longitude") or "0").strip() or "0")
    use_3d = (row.get("Use 3D Terrain?") or "").strip().lower() == "yes"
    photo_url = (row.get("Verified Photo URL") or "").strip()
    video_url = (row.get("YouTube Travel Video URL") or "").strip()

    place_obj = {
        "id": f"{yatra_id}-{stop_num}",
        "yatraId": yatra_id,
        "dayLabel": (row.get("Day / Visit Date") or "").strip(),
        "stopNumber": stop_num,
        "name": name,
        "location": location,
        "deity": deity,
        "lat": lat,
        "lng": lng,
        "use3DTerrain": use_3d,
        "elevationMeters": 1200 if use_3d else 50,
        "seasonContext": (row.get("Season & Time Context") or "").strip(),
        "story": (row.get("Short Story / Sthala Purana") or "").strip(),
        "photoUrl": photo_url,
        "videoUrl": video_url,
        "youtubeId": extract_youtube_id(video_url),
        "tags": compute_tags(name, deity, location, use_3d),
    }
    places.append(place_obj)
    places_by_trip.setdefault(yatra_id, []).append(place_obj)

  trips = []
  for row in yatras_reader:
    yatra_id = (row.get("Yatra ID") or "").strip()
    if not yatra_id:
      continue
    trip_places = places_by_trip.get(yatra_id, [])
    year_month = (row.get("Year-Month (YYYY-MM)") or "").strip()
    trip_obj = {
        "id": yatra_id,
        "name": (row.get("Yatra Name") or "").strip(),
        "yearMonth": year_month,
        "startDate": (row.get("Start Date") or "").strip(),
        "endDate": (row.get("End Date") or "").strip(),
        "dated": year_month.lower() != "date tbd",
        "operator": (row.get("Operator / Booking Email") or "").strip(),
        "websiteUrl": (row.get("Trip Website / Itinerary URL") or "").strip(),
        "region": (row.get("Region / State") or "").strip(),
        "notes": (row.get("Notes for Agent") or "").strip(),
        "placeCount": len(trip_places),
        "has3DTerrain": any(p["use3DTerrain"] for p in trip_places),
        "heroPhotoUrl": next((p["photoUrl"] for p in trip_places if p["photoUrl"]), ""),
        "featuredVideoUrl": next((p["videoUrl"] for p in trip_places if p["videoUrl"]), ""),
        "badges": [],
    }
    if include_companions and row.get("Who Went (Companions)"):
      trip_obj["companions"] = row["Who Went (Companions)"].strip()
    trips.append(trip_obj)

  trip_map = {t["id"]: t for t in trips}
  for p in places:
    p["yatraName"] = trip_map[p["yatraId"]]["name"]
    if not p["photoUrl"]:
      p["fallbackPhotoUrl"] = trip_map[p["yatraId"]]["heroPhotoUrl"]

  os.makedirs(os.path.dirname(os.path.abspath(out_json)), exist_ok=True)
  with open(out_json, "w", encoding="utf-8") as f:
    json.dump(
        {
            "schemaVersion": 1,
            "appName": "Yatra Smriti",
            "subtitle": "Personal Pilgrimage Memory Book",
            "trips": trips,
            "places": places,
            "recommendations": [],
        },
        f,
        indent=2,
        ensure_ascii=False,
    )
  print(f"Wrote {out_json}: {len(trips)} trips, {len(places)} places")


if __name__ == "__main__":
  parser = argparse.ArgumentParser(description="Build yatra-data.json from exported CSVs")
  parser.add_argument("--yatras", required=True, help="Path to Yatras CSV")
  parser.add_argument("--places", required=True, help="Path to Places Extracted CSV")
  parser.add_argument("--out", default="data/yatra-data.json", help="Output JSON path")
  parser.add_argument(
      "--include-companions",
      action="store_true",
      help="Include Who Went column (off by default for public static builds)",
  )
  args = parser.parse_args()
  convert(args.yatras, args.places, args.out, args.include_companions)
