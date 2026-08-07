from __future__ import annotations

import math
import json
import os
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
import requests

try:
    import joblib
except ImportError:  # pragma: no cover
    joblib = None


load_dotenv()
FRONTEND_ENV_PATH = Path(__file__).resolve().parents[2] / 'pilgrim-volunteer-app' / '.env.local'
if FRONTEND_ENV_PATH.exists():
    load_dotenv(FRONTEND_ENV_PATH)

ARTIFACTS_DIR = Path(__file__).resolve().parent / 'artifacts'
DEFAULT_HEALTH_MODEL = {
    'weights': {'hr': 0.29, 'temp': 0.31, 'chronic': 0.41},
    'thresholds': {'alpha1': 0.3, 'alpha2': 0.7},
    'ranges': {'heart_rate': {'min': 40.0, 'max': 180.0}, 'temperature': {'min': 35.0, 'max': 42.0}},
    'labels': {1: 'LOW', 2: 'MODERATE', 3: 'HIGH'},
}

ZONES = [
    {'id': 'mataf_ground', 'type': 'MATAF', 'label': 'G', 'name': 'Mataf Ground Floor', 'capacity': 30000, 'gates': ['79', '84', '89'], 'center': {'lat': 21.4225, 'lng': 39.8262}, 'shade': 0.45},
    {'id': 'mataf_first', 'type': 'MATAF', 'label': '1', 'name': 'Mataf First Floor', 'capacity': 40000, 'gates': ['12', '14', '18'], 'center': {'lat': 21.4229, 'lng': 39.8268}, 'shade': 0.65},
    {'id': 'mataf_roof', 'type': 'MATAF', 'label': '2', 'name': 'Mataf Roof', 'capacity': 37000, 'gates': ['Escalator 3', 'Stairs 5'], 'center': {'lat': 21.4233, 'lng': 39.8271}, 'shade': 0.20},
    {'id': 'safa_hill', 'type': 'ACCESS', 'label': 'S', 'name': 'Safa', 'capacity': 14000, 'gates': ['Safa Gate'], 'center': {'lat': 21.4235, 'lng': 39.8272}, 'shade': 0.58, 'bias': 12},
    {'id': 'marwa_hill', 'type': 'ACCESS', 'label': 'M', 'name': 'Marwa', 'capacity': 14000, 'gates': ['Marwah Gate'], 'center': {'lat': 21.4246, 'lng': 39.8274}, 'shade': 0.56, 'bias': 12},
    {'id': 'masaa_ground', 'type': 'MASAA', 'label': 'G', 'name': 'Masaa Ground Floor', 'capacity': 35000, 'gates': ['Safa Gate', 'Marwah Gate'], 'center': {'lat': 21.4237, 'lng': 39.8274}, 'shade': 0.55},
    {'id': 'masaa_first', 'type': 'MASAA', 'label': '1', 'name': 'Masaa First Floor', 'capacity': 40000, 'gates': ['Bridge A', 'Bridge B'], 'center': {'lat': 21.4239, 'lng': 39.8279}, 'shade': 0.70},
    {'id': 'masaa_second', 'type': 'MASAA', 'label': '2', 'name': 'Masaa Second Floor', 'capacity': 25000, 'gates': ['Bridge C', 'Lift 2'], 'center': {'lat': 21.4241, 'lng': 39.8282}, 'shade': 0.75},
    {'id': 'masaa_roof', 'type': 'MASAA', 'label': '3', 'name': 'Masaa Roof', 'capacity': 18000, 'gates': ['Roof Ramp', 'Lift 4'], 'center': {'lat': 21.4244, 'lng': 39.8286}, 'shade': 0.25},
    {'id': 'king_fahd_gate', 'type': 'ACCESS', 'label': 'KF', 'name': 'King Fahd Gate', 'capacity': 18000, 'gates': ['79', '80', '81'], 'center': {'lat': 21.4215, 'lng': 39.8255}, 'shade': 0.34, 'bias': 8},
    {'id': 'king_abdulaziz_gate', 'type': 'ACCESS', 'label': 'KA', 'name': 'King Abdulaziz Gate', 'capacity': 18000, 'gates': ['1', '2', '3'], 'center': {'lat': 21.4211, 'lng': 39.8266}, 'shade': 0.32, 'bias': 10},
]

PRAYER_TIMES = {'fajr': 5.0, 'dhuhr': 12.5, 'asr': 15.75, 'maghrib': 18.25, 'isha': 19.75}
MAX_PLANNER_DAYS = 7

JOURNEY_TEMPLATES = {
    'UMRAH': {
        'title': 'Complete Umrah',
        'stages': {'before_ihram': [], 'in_ihram': ['ihram'], 'at_haram': ['ihram', 'travel_haram'], 'tawaf_done': ['ihram', 'travel_haram', 'tawaf'], 'sai_done': ['ihram', 'travel_haram', 'tawaf', 'sai']},
        'steps': [
            {'key': 'ihram', 'title': 'Confirm Ihram and intention', 'kind': 'ritual', 'location': 'Accommodation / Miqat preparation point', 'duration': 25},
            {'key': 'travel_haram', 'title': 'Travel to Al-Haram', 'kind': 'transport', 'location': 'Al-Haram outer gate', 'duration': 35},
            {'key': 'tawaf', 'title': 'Perform Tawaf', 'kind': 'ritual', 'zoneType': 'MATAF', 'duration': 90},
            {'key': 'sai', 'title': "Perform Sa'i", 'kind': 'ritual', 'zoneType': 'MASAA', 'duration': 45},
            {'key': 'trim', 'title': 'Trim hair and exit Ihram', 'kind': 'ritual', 'location': 'Licensed barber / service point', 'duration': 20},
            {'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30},
        ],
    },
    'CONTINUE_UMRAH': {
        'title': 'Continue Umrah',
        'stages': {'in_ihram': ['ihram'], 'at_haram': ['ihram', 'travel_haram'], 'tawaf_done': ['ihram', 'travel_haram', 'tawaf'], 'sai_done': ['ihram', 'travel_haram', 'tawaf', 'sai']},
        'steps': [
            {'key': 'ihram', 'title': 'Confirm Ihram and intention', 'kind': 'ritual', 'location': 'Accommodation / Miqat preparation point', 'duration': 25},
            {'key': 'travel_haram', 'title': 'Travel to Al-Haram', 'kind': 'transport', 'location': 'Al-Haram outer gate', 'duration': 35},
            {'key': 'tawaf', 'title': 'Perform Tawaf', 'kind': 'ritual', 'zoneType': 'MATAF', 'duration': 90},
            {'key': 'sai', 'title': "Perform Sa'i", 'kind': 'ritual', 'zoneType': 'MASAA', 'duration': 45},
            {'key': 'trim', 'title': 'Trim hair and exit Ihram', 'kind': 'ritual', 'location': 'Licensed barber / service point', 'duration': 20},
            {'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30},
        ],
    },
    'RAMI_DAY': {
        'title': 'Rami Day',
        'stages': {'hotel': [], 'on_route': ['leave_hotel'], 'at_mina': ['leave_hotel', 'travel_mina'], 'rami_done': ['leave_hotel', 'travel_mina', 'rami']},
        'steps': [
            {'key': 'leave_hotel', 'title': 'Leave accommodation', 'kind': 'departure', 'location': 'Accommodation lobby', 'duration': 15},
            {'key': 'travel_mina', 'title': 'Transfer to Mina / Jamarat', 'kind': 'transport', 'location': 'Jamarat Bridge', 'duration': 40},
            {'key': 'rami', 'title': 'Complete Rami at Jamarat', 'kind': 'ritual', 'location': 'Jamarat Bridge', 'duration': 120},
            {'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30},
        ],
    },
    'ZIYARAT_DAY': {
        'title': 'Ziyarat Day',
        'stages': {'hotel': [], 'on_route': ['leave_hotel'], 'at_site': ['leave_hotel', 'travel_ziyarat'], 'ziyarat_done': ['leave_hotel', 'travel_ziyarat', 'ziyarat']},
        'steps': [
            {'key': 'leave_hotel', 'title': 'Leave accommodation', 'kind': 'departure', 'location': 'Accommodation lobby', 'duration': 15},
            {'key': 'travel_ziyarat', 'title': 'Transfer to Ziyarat route', 'kind': 'transport', 'location': 'Historic Makkah Ziyarat Circuit', 'duration': 35},
            {'key': 'ziyarat', 'title': 'Follow the Ziyarat visit route', 'kind': 'ritual', 'location': 'Historic Makkah Ziyarat Circuit', 'duration': 180},
            {'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30},
        ],
    },
    'PRAYER_RECOVERY': {
        'title': 'Prayer and Recovery Window',
        'stages': {'before_prayer': [], 'after_prayer': ['leave_hotel', 'prayer'], 'recovery_done': ['leave_hotel', 'prayer', 'recovery']},
        'steps': [
            {'key': 'leave_hotel', 'title': 'Leave accommodation', 'kind': 'departure', 'location': 'Accommodation lobby', 'duration': 15},
            {'key': 'prayer', 'title': 'Attend the next congregational prayer', 'kind': 'prayer', 'location': 'Prayer area near Al-Haram', 'duration': 30},
            {'key': 'recovery', 'title': 'Cooling, hydration, and recovery break', 'kind': 'rest', 'location': 'Shaded rest zone', 'duration': 45},
            {'key': 'return_hotel', 'title': 'Return to accommodation', 'kind': 'return', 'location': 'Accommodation', 'duration': 30},
        ],
    },
}


class HealthRiskRequest(BaseModel):
    heart_rate: float
    temperature: float
    has_chronic: bool | int = False


class PlannerRequest(BaseModel):
    journeyType: str = 'UMRAH'
    currentStage: Optional[str] = None
    currentLocation: str = 'hotel'
    planningStyle: str = 'balanced'
    rituals: List[str] = Field(default_factory=list)
    preferences: List[str] = Field(default_factory=list)
    days: Optional[int] = None
    planDate: Optional[str] = None
    hotelName: str = 'Your Hotel'
    transportMode: str = 'shuttle'
    disruption: Optional[str] = None


class GroqProxyRequest(BaseModel):
    messages: List[Dict[str, Any]] = Field(default_factory=list)
    model: Optional[str] = None
    temperature: Optional[float] = None
    max_tokens: Optional[int] = None


def round_value(value: float, places: int = 0) -> float:
    factor = 10 ** places
    return math.floor((value * factor) + 0.5) / factor


def clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def format_time(hour_float: float) -> str:
    hour_float %= 24
    hours = int(math.floor(hour_float))
    minutes = int(round((hour_float - hours) * 60))
    if minutes == 60:
        hours = (hours + 1) % 24
        minutes = 0
    base = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    return (base + timedelta(hours=hours, minutes=minutes)).strftime('%I:%M %p')


def format_duration(minutes: int) -> str:
    if minutes >= 60:
        hours = minutes // 60
        remaining = minutes % 60
        return f'{hours}h {remaining}m' if remaining else f'{hours}h'
    return f'{minutes}m'


def normalize_hour(hour: float) -> float:
    return hour % 24


def parse_planner_date(value: Optional[str]) -> datetime:
    if value:
        try:
            return datetime.strptime(value, '%Y-%m-%d')
        except ValueError:
            pass
    return datetime.now()


def solar_hour_angle(latitude_rad: float, declination_rad: float, altitude_deg: float) -> float:
    altitude_rad = math.radians(altitude_deg)
    denominator = math.cos(latitude_rad) * math.cos(declination_rad)
    if abs(denominator) < 1e-6:
        return math.pi / 2

    numerator = math.sin(altitude_rad) - (math.sin(latitude_rad) * math.sin(declination_rad))
    return math.acos(clamp(numerator / denominator, -1.0, 1.0))


def estimate_makkah_prayer_hours(plan_date: datetime) -> Dict[str, float]:
    latitude_rad = math.radians(21.3891)
    longitude = 39.8579
    timezone_offset = 3
    day_of_year = plan_date.timetuple().tm_yday

    b = math.radians((360 / 365) * (day_of_year - 81))
    equation_of_time = (9.87 * math.sin(2 * b)) - (7.53 * math.cos(b)) - (1.5 * math.sin(b))
    declination_rad = math.radians(23.45 * math.sin(math.radians((360 / 365) * (284 + day_of_year))))

    solar_noon = 12 + timezone_offset - (longitude / 15) - (equation_of_time / 60)
    sunrise_angle = solar_hour_angle(latitude_rad, declination_rad, -0.833)
    fajr_angle = solar_hour_angle(latitude_rad, declination_rad, -18)
    isha_angle = solar_hour_angle(latitude_rad, declination_rad, -17)
    asr_altitude_deg = math.degrees(math.atan(1 / (1 + math.tan(abs(latitude_rad - declination_rad)))))
    asr_angle = solar_hour_angle(latitude_rad, declination_rad, asr_altitude_deg)

    sunrise = solar_noon - (math.degrees(sunrise_angle) / 15)
    sunset = solar_noon + (math.degrees(sunrise_angle) / 15)
    prayer_hours = {
        'fajr': normalize_hour(solar_noon - (math.degrees(fajr_angle) / 15)),
        'dhuhr': normalize_hour(solar_noon + 0.08),
        'asr': normalize_hour(solar_noon + (math.degrees(asr_angle) / 15)),
        'maghrib': normalize_hour(sunset),
        'isha': normalize_hour(solar_noon + (math.degrees(isha_angle) / 15)),
        'sunrise': normalize_hour(sunrise),
    }

    if prayer_hours['asr'] <= prayer_hours['dhuhr']:
        prayer_hours['asr'] = normalize_hour(prayer_hours['dhuhr'] + 3.1)
    if prayer_hours['isha'] <= prayer_hours['maghrib']:
        prayer_hours['isha'] = normalize_hour(prayer_hours['maghrib'] + 1.25)
    if prayer_hours['fajr'] >= sunrise:
        prayer_hours['fajr'] = normalize_hour(sunrise - 1.3)

    return prayer_hours


def build_prayer_schedule(plan_date: datetime) -> List[Dict[str, Any]]:
    prayer_hours = estimate_makkah_prayer_hours(plan_date)
    ordered_keys = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']
    return [
        {
            'key': key,
            'label': key.capitalize(),
            'hour': prayer_hours[key],
            'time': format_time(prayer_hours[key]),
        }
        for key in ordered_keys
    ]


def planner_default_days(planning_style: str) -> int:
    if planning_style == 'gentle':
        return 2
    return 1


def split_planner_steps(steps: List[Dict[str, Any]], requested_days: int) -> List[List[Dict[str, Any]]]:
    if not steps:
        return [[] for _ in range(max(1, int(requested_days)))]

    day_count = max(1, int(requested_days))
    buckets: List[List[Dict[str, Any]]] = [[] for _ in range(day_count)]
    split_index = max(1, math.ceil(len(steps) / day_count))

    for index, step in enumerate(steps):
        bucket_index = min(day_count - 1, index // split_index)
        buckets[bucket_index].append(step)

    return rebalance_planner_buckets(buckets)


def rebalance_planner_buckets(buckets: List[List[Dict[str, Any]]]) -> List[List[Dict[str, Any]]]:
    normalized = [list(bucket) for bucket in buckets]
    lightweight_keys = {'trim', 'return_hotel'}
    lead_in_kinds = {'departure', 'transport'}
    anchor_keys = {'tawaf', 'sai', 'rami', 'ziyarat', 'prayer'}

    for index in range(len(normalized) - 1):
        bucket = normalized[index]
        if len(bucket) != 1 or bucket[0].get('kind') not in lead_in_kinds:
            continue

        next_index = index + 1
        while next_index < len(normalized) and not normalized[next_index]:
            next_index += 1

        if next_index < len(normalized) and normalized[next_index] and normalized[next_index][0].get('key') in anchor_keys:
            normalized[index].extend(normalized[next_index])
            normalized[next_index] = []

    for index in range(1, len(normalized)):
        bucket = normalized[index]
        if len(bucket) != 1 or bucket[0].get('key') not in lightweight_keys:
            continue

        previous_index = index - 1
        while previous_index >= 0 and not normalized[previous_index]:
            previous_index -= 1

        if previous_index >= 0:
            normalized[previous_index].extend(bucket)
            normalized[index] = []

    filled_buckets = [bucket for bucket in normalized if bucket]
    empty_bucket_count = len(normalized) - len(filled_buckets)
    return filled_buckets + ([[]] * empty_bucket_count)


def find_prayer_near_hour(hour: float, prayer_schedule: Optional[List[Dict[str, Any]]] = None) -> Optional[Dict[str, Any]]:
    prayer_schedule = prayer_schedule or [{'key': key, 'label': key.capitalize(), 'hour': prayer_hour, 'time': format_time(prayer_hour)} for key, prayer_hour in PRAYER_TIMES.items()]
    return next((prayer for prayer in prayer_schedule if abs(prayer['hour'] - hour) <= 1.25), None)


def find_prayers_in_window(start_hour: float, end_hour: float, used_keys: Optional[set[str]] = None, prayer_schedule: Optional[List[Dict[str, Any]]] = None) -> List[Dict[str, Any]]:
    prayer_schedule = prayer_schedule or [{'key': key, 'label': key.capitalize(), 'hour': prayer_hour, 'time': format_time(prayer_hour)} for key, prayer_hour in PRAYER_TIMES.items()]
    used = used_keys or set()
    prayers = []

    for prayer in prayer_schedule:
        if prayer['key'] in used:
            continue
        if end_hour >= start_hour:
            in_window = start_hour <= prayer['hour'] <= end_hour
        else:
            in_window = prayer['hour'] >= start_hour or prayer['hour'] <= end_hour
        if in_window:
            prayers.append(prayer)

    return prayers


def build_prayer_block(prayer: Dict[str, Any], day: int, location: str, status: str = 'pending') -> Dict[str, Any]:
    return {
        'id': f"prayer-{prayer['key']}-{day}",
        'ritual_key': prayer['key'],
        'kind': 'prayer',
        'status': status,
        'title': f"{prayer['label']} Prayer",
        'time': prayer['time'],
        'recommendedWindow': f"{prayer['time']} - {format_time(prayer['hour'] + 0.5)}",
        'location': location,
        'duration': '30m',
        'crowdLevel': 'Prayer Peak',
        'density': 70,
        'riskLevel': 'MEDIUM',
        'prayerKey': prayer['key'],
        'aiReason': f"Reserved around {prayer['label']} prayer so your movement blocks do not collide with worship time.",
        '_startHour': prayer['hour'],
        '_endHour': prayer['hour'] + 0.5,
    }


def build_recovery_block(day: int, hour: float, location: str, duration_minutes: int = 45) -> Dict[str, Any]:
    return {
        'id': f"recovery-{day}-{round(hour * 100)}",
        'ritual_key': 'recovery',
        'kind': 'rest',
        'status': 'pending',
        'title': 'Cooling, hydration, and recovery break',
        'time': format_time(hour),
        'recommendedWindow': f"{format_time(hour)} - {format_time(hour + (duration_minutes / 60))}",
        'location': location,
        'duration': format_duration(duration_minutes),
        'crowdLevel': 'Low',
        'density': 24,
        'riskLevel': 'LOW',
        'aiReason': 'Added because the safest useful next action is to pause, cool down, and rehydrate before moving again.',
        '_startHour': hour,
        '_endHour': hour + (duration_minutes / 60),
    }


def build_support_day(
    day_number: int,
    hotel_name: str,
    departure_hour: float,
    prayer: Optional[Dict[str, Any]] = None,
    prayer_schedule: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    prayer_schedule = prayer_schedule or [{'key': key, 'label': key.capitalize(), 'hour': prayer_hour, 'time': format_time(prayer_hour)} for key, prayer_hour in PRAYER_TIMES.items()]
    prayer_block = prayer or find_prayer_near_hour(max(10.5, departure_hour + 1), prayer_schedule) or {'key': 'dhuhr', 'label': 'Dhuhr', 'hour': max(10.5, departure_hour + 1), 'time': format_time(max(10.5, departure_hour + 1))}
    prayer_location = choose_zone('MATAF', ['crowd'])
    prayer_site = prayer_location['zone']['name'] if prayer_location else 'Prayer area near Al-Haram'
    recovery_hour = max(prayer_block['hour'] + 0.75, departure_hour + 1.5)
    return_hour = recovery_hour + 1.25
    support_prayers = find_prayers_in_window(departure_hour, return_hour, set(), prayer_schedule)

    items = []
    if support_prayers:
        for index, support_prayer in enumerate(support_prayers):
            items.append(build_prayer_block(support_prayer, day_number, prayer_site, 'current' if day_number == 1 and index == 0 else 'pending'))
    else:
        items.append(build_prayer_block(prayer_block, day_number, prayer_site, 'current' if day_number == 1 else 'pending'))

    items.append(build_recovery_block(day_number, recovery_hour, f'{prayer_site} shaded rest zone'))
    items.append({
        'id': f'return-support-{day_number}',
        'ritual_key': 'return',
        'kind': 'return',
        'status': 'pending',
        'title': 'Return to accommodation',
        'time': format_time(return_hour),
        'recommendedWindow': f"{format_time(return_hour)} - {format_time(return_hour + 0.5)}",
        'location': hotel_name,
        'duration': '30m',
        'crowdLevel': 'Low',
        'density': 18,
        'riskLevel': 'LOW',
        'aiReason': 'The day closes with a clear return window so your plan has a realistic finish.',
        '_startHour': return_hour,
        '_endHour': return_hour + 0.5,
    })

    return {
        'day': day_number,
        'title': f'Day {day_number}',
        'accommodation': hotel_name,
        'departureTime': format_time(departure_hour),
        'returnBy': format_time(return_hour + 0.5),
        'items': items,
    }


def relative_hour(hour: float, day_start: float) -> float:
    return hour if hour >= day_start else hour + 24


def hour_in_window(hour: float, start_hour: float, end_hour: float) -> bool:
    if end_hour >= start_hour:
        return start_hour <= hour <= end_hour
    return hour >= start_hour or hour <= end_hour


def resolve_prayer_location(items: List[Dict[str, Any]], prayer_hour: float, fallback_location: str, day_start: float) -> str:
    for item in items:
        item_start = item.get('_startHour')
        item_end = item.get('_endHour', item_start)
        if item_start is None or item_end is None:
            continue
        if hour_in_window(prayer_hour, item_start, item_end):
            return item.get('location') or fallback_location

    previous_items = [
        item for item in items
        if item.get('_startHour') is not None
        and item.get('kind') != 'return'
        and relative_hour(item['_startHour'], day_start) <= relative_hour(prayer_hour, day_start)
    ]
    if previous_items:
        return previous_items[-1].get('location') or fallback_location
    return fallback_location


def attach_day_prayers(
    items: List[Dict[str, Any]],
    day_number: int,
    day_start: float,
    day_end: float,
    fallback_location: str,
    used_keys: set[str],
    prayer_schedule: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    for prayer in find_prayers_in_window(day_start, day_end, used_keys, prayer_schedule):
        location = resolve_prayer_location(items, prayer['hour'], fallback_location, day_start)
        items.append(build_prayer_block(prayer, day_number, location, 'pending'))
        used_keys.add(prayer['key'])

    return sorted(items, key=lambda item: (relative_hour(item.get('_startHour', day_start), day_start), item.get('kind') == 'prayer'))


def move_return_after_prayers(items: List[Dict[str, Any]], day_start: float) -> List[Dict[str, Any]]:
    return_item = next((item for item in items if item.get('kind') == 'return'), None)
    if not return_item or return_item.get('_startHour') is None:
        return items

    return_start = relative_hour(return_item['_startHour'], day_start)
    prayers_after_return = [
        item for item in items
        if item.get('kind') == 'prayer' and item.get('_endHour') is not None and relative_hour(item['_startHour'], day_start) >= return_start
    ]
    if not prayers_after_return:
        return items

    latest_prayer_end = max(relative_hour(item['_endHour'], day_start) for item in prayers_after_return)
    moved_start = latest_prayer_end + 0.25
    moved_start_hour = moved_start if moved_start < 24 else moved_start - 24
    return_item['_startHour'] = moved_start_hour
    return_item['_endHour'] = moved_start_hour + 0.5
    return_item['time'] = format_time(moved_start_hour)
    return_item['recommendedWindow'] = f"{format_time(moved_start_hour)} - {format_time(moved_start_hour + 0.5)}"
    return_item['aiReason'] = 'The return leg is kept after the nearby prayer window so you do not head back just before worship time.'
    return sorted(items, key=lambda item: (relative_hour(item.get('_startHour', day_start), day_start), item.get('kind') == 'prayer'))


def should_add_recovery(step: Dict[str, Any], next_step: Optional[Dict[str, Any]], planning_style: str, preferences: List[str]) -> bool:
    exertion_keys = {'tawaf', 'sai', 'rami', 'ziyarat'}
    if step.get('key') not in exertion_keys:
        return False

    if next_step and (next_step.get('kind') == 'return' or next_step.get('key') == 'trim'):
        return False

    if planning_style == 'gentle' or 'heat' in preferences or 'walking' in preferences:
        return True

    return int(step.get('duration', 0)) >= 75


def load_health_model() -> Dict[str, Any]:
    artifact_path = ARTIFACTS_DIR / 'health_risk.joblib'
    json_path = ARTIFACTS_DIR / 'health_risk.json'
    if joblib is not None and artifact_path.exists():
        return joblib.load(artifact_path)
    if json_path.exists():
        return json.loads(json_path.read_text(encoding='utf-8'))
    return DEFAULT_HEALTH_MODEL


def get_groq_api_key() -> str:
    return os.getenv('GROQ_API_KEY') or os.getenv('VITE_GROQ_API_KEY') or ''


def groq_chat_completion(payload: GroqProxyRequest, default_model: str, default_temperature: float, default_max_tokens: int) -> Dict[str, Any]:
    api_key = get_groq_api_key()
    if not api_key:
        raise HTTPException(
            status_code=500,
            detail='Groq API key is missing. Set GROQ_API_KEY or keep VITE_GROQ_API_KEY in the frontend .env.local file.',
        )

    if not payload.messages:
        raise HTTPException(status_code=400, detail='messages array is required')

    response = requests.post(
        'https://api.groq.com/openai/v1/chat/completions',
        headers={
            'Content-Type': 'application/json',
            'Authorization': f'Bearer {api_key}',
        },
        json={
            'model': payload.model or default_model,
            'messages': payload.messages,
            'temperature': payload.temperature if payload.temperature is not None else default_temperature,
            'max_tokens': payload.max_tokens if payload.max_tokens is not None else default_max_tokens,
        },
        timeout=30,
    )

    try:
        data = response.json()
    except ValueError:
        data = {'error': response.text[:300]}

    if not response.ok:
        detail = data.get('error') if isinstance(data, dict) else data
        if isinstance(detail, dict):
            detail = detail.get('message') or detail.get('type') or str(detail)
        raise HTTPException(status_code=response.status_code, detail=detail or 'Groq request failed')

    content = ''
    if isinstance(data, dict):
        content = (((data.get('choices') or [{}])[0].get('message') or {}).get('content')) or ''

    return {
        'content': content,
        'model': data.get('model') if isinstance(data, dict) else payload.model or default_model,
        'usage': data.get('usage') if isinstance(data, dict) else None,
    }


def weather_snapshot(moment: Optional[datetime] = None) -> Dict[str, Any]:
    current = moment or datetime.now()
    hour = current.hour + (current.minute / 60)
    solar_peak = max(0.0, math.sin(((hour - 6) / 12) * math.pi))
    temp_c = round_value(26 + (17 * solar_peak), 1)
    feels_like_c = round_value(temp_c + (solar_peak * 2.5), 1)
    humidity = round_value(58 - (solar_peak * 18))
    risk = 'EXTREME' if feels_like_c >= 42 else 'HIGH' if feels_like_c >= 38 else 'MODERATE' if feels_like_c >= 33 else 'LOW'
    return {
        'timestamp': current.isoformat(),
        'tempC': temp_c,
        'feelsLikeC': feels_like_c,
        'humidity': humidity,
        'windKph': round_value(11 + (math.cos((hour / 24) * math.pi * 2) * 4), 1),
        'risk': risk,
        'summary': 'Heat-aware routing recommended.' if risk in {'HIGH', 'EXTREME'} else 'Conditions are manageable right now.',
    }


def prayer_intensity(hour: float) -> float:
    best = 0.0
    for prayer_hour in PRAYER_TIMES.values():
        diff = abs(hour - prayer_hour)
        if diff <= 2:
            best = max(best, 1 - (diff / 2))
    return best


def zone_density(zone: Dict[str, Any], hour: float) -> float:
    weather = weather_snapshot(datetime.now().replace(hour=int(hour % 24), minute=int((hour % 1) * 60), second=0, microsecond=0))
    floor_bias = 16 if zone['label'] == 'G' else 6 if zone['label'] == '1' else -6
    type_bias = 9 if zone['type'] == 'MATAF' else 0
    zone_bias = zone.get('bias', 0)
    heat_shift = (weather['feelsLikeC'] - 30) * (1 - zone['shade']) * 0.9
    return clamp(28 + (prayer_intensity(hour) * 42) + type_bias + floor_bias + zone_bias + heat_shift, 8, 98)


def density_risk(density: float) -> str:
    return 'CRITICAL' if density >= 95 else 'HIGH' if density >= 88 else 'MEDIUM' if density >= 70 else 'LOW'


def crowd_status(moment: Optional[datetime] = None) -> Dict[str, Any]:
    current = moment or datetime.now()
    hour = current.hour + (current.minute / 60)
    weather = weather_snapshot(current)
    data = []
    for zone in ZONES:
        density = round_value(zone_density(zone, hour), 1)
        next_density = round_value(zone_density(zone, hour + 1), 1)
        data.append({
            'zoneId': zone['id'],
            'count': round(zone['capacity'] * (density / 100)),
            'capacity': zone['capacity'],
            'density': density,
            'riskLevel': density_risk(density),
            'lastUpdated': current.isoformat(),
            'trend': 'increasing' if next_density >= density + 4 else 'decreasing' if next_density <= density - 4 else 'stable',
            'estimatedTime': int(round((48 if zone['type'] == 'MATAF' else 42) * (1 + (density / 100)))),
            'accessGates': zone['gates'],
            'weatherRisk': weather['risk'],
            'recommendation': 'Avoid this zone unless necessary.' if density >= 90 else 'Suitable for smoother movement right now.',
        })
    return {'zones': ZONES, 'weather': weather, 'data': data}


def choose_zone(zone_type: str, preferences: List[str]) -> Optional[Dict[str, Any]]:
    hour = datetime.now().hour + (datetime.now().minute / 60)
    candidates = [zone for zone in ZONES if zone['type'] == zone_type]
    if not candidates:
        return None
    scored = []
    for zone in candidates:
        density = zone_density(zone, hour)
        weather_penalty = (weather_snapshot()['feelsLikeC'] - 28) * (1 - zone['shade']) if 'heat' in preferences else 0
        crowd_penalty = density if 'crowd' in preferences else density * 0.5
        scored.append((crowd_penalty + weather_penalty, zone, density))
    scored.sort(key=lambda item: item[0])
    best = scored[0]
    return {'zone': best[1], 'density': round_value(best[2], 1)}


def health_prediction(payload: HealthRiskRequest) -> Dict[str, Any]:
    model = load_health_model()
    hr_norm = clamp((payload.heart_rate - model['ranges']['heart_rate']['min']) / (model['ranges']['heart_rate']['max'] - model['ranges']['heart_rate']['min']), 0.0, 1.0)
    temp_norm = clamp((payload.temperature - model['ranges']['temperature']['min']) / (model['ranges']['temperature']['max'] - model['ranges']['temperature']['min']), 0.0, 1.0)
    chronic_flag = 1 if payload.has_chronic else 0
    score = (model['weights']['hr'] * hr_norm) + (model['weights']['temp'] * temp_norm) + (model['weights']['chronic'] * chronic_flag)
    if payload.heart_rate < 50 or payload.temperature < 35.5 or payload.heart_rate > 150 or payload.temperature > 39.5:
        score = max(score, 0.85)
    risk_level = 1 if score < model['thresholds']['alpha1'] else 2 if score < model['thresholds']['alpha2'] else 3
    advice = 'Your health indicators look normal. Stay hydrated and continue with your pilgrimage.' if risk_level == 1 else 'Some indicators are elevated. Take a break, drink water, and rest in shade. Monitor again in 30 minutes.' if risk_level == 2 else 'Your health indicators show high risk. Please seek medical assistance immediately or use the SOS feature.'
    return {
        'healthScore': round_value(score, 4),
        'riskLevel': risk_level,
        'riskLabel': model['labels'][risk_level],
        'normalized': {'hr': round_value(hr_norm, 2), 'temp': round_value(temp_norm, 2)},
        'advice': advice,
    }


def build_planner(payload: PlannerRequest) -> Dict[str, Any]:
    template = JOURNEY_TEMPLATES.get(payload.journeyType, JOURNEY_TEMPLATES['UMRAH'])
    completed_keys = set(template['stages'].get(payload.currentStage or next(iter(template['stages'])), []))
    preferences = list(dict.fromkeys(payload.preferences + ([payload.disruption] if payload.disruption in {'crowd', 'heat'} else [])))
    planning_date = parse_planner_date(payload.planDate)
    prayer_schedule = build_prayer_schedule(planning_date)
    current_moment = datetime.now()
    if planning_date.date() == current_moment.date():
        base_hour = max((current_moment.hour + (current_moment.minute / 60)) + 0.25, 7.0)
    else:
        base_hour = 8.5
    weather_reference = planning_date.replace(hour=int(base_hour % 24), minute=int((base_hour % 1) * 60), second=0, microsecond=0)
    weather = weather_snapshot(weather_reference)
    if 'heat' in preferences and 11 < base_hour < 16 and weather['risk'] != 'LOW':
        base_hour = 17.0
        weather_reference = planning_date.replace(hour=17, minute=0, second=0, microsecond=0)
        weather = weather_snapshot(weather_reference)

    completed_items = []
    remaining_items = []
    itinerary_days = []
    transport_items = []
    completed_steps = [step for step in template['steps'] if step['key'] in completed_keys]
    remaining_steps = [step for step in template['steps'] if step['key'] not in completed_keys]
    requested_days = int(clamp(payload.days or planner_default_days(payload.planningStyle), 1, MAX_PLANNER_DAYS))
    remaining_buckets = split_planner_steps(remaining_steps, requested_days)
    stage_label_map = {
        'before_ihram': 'Before Ihram',
        'in_ihram': 'Already in Ihram',
        'at_haram': 'At Al-Haram and ready',
        'tawaf_done': 'Tawaf already done',
        'sai_done': "Sa'i already done",
        'hotel': 'Still at the hotel',
        'on_route': 'Already on the way',
        'at_mina': 'Already at Mina / Jamarat',
        'rami_done': 'Rami already done',
        'at_site': 'Already at the site',
        'ziyarat_done': 'Visit already done',
        'before_prayer': 'Need the next prayer plan',
        'after_prayer': 'Prayer already done',
        'recovery_done': 'Recovery already done',
    }

    for step in completed_steps:
        zone_pick = choose_zone(step.get('zoneType', ''), preferences) if step.get('zoneType') else None
        location = zone_pick['zone']['name'] if zone_pick else step.get('location', payload.hotelName)
        density = zone_pick['density'] if zone_pick else 35 if step['kind'] in {'departure', 'return'} else 48
        ai_reason = f"{step['title']} is placed here based on your stage, transport, and safer movement window."
        if 'crowd' in preferences:
            ai_reason += f" Projected density is about {density}%."
        if 'heat' in preferences:
            ai_reason += f" Feels-like temperature is around {weather['feelsLikeC']}C."

        item = {
            'id': f"{step['key']}-1",
            'ritual_key': step['key'],
            'kind': step['kind'],
            'status': 'completed',
            'title': step['title'],
            'time': 'Done',
            'recommendedWindow': 'Already completed',
            'location': location,
            'duration': format_duration(step['duration']),
            'crowdLevel': 'High' if density >= 85 else 'Moderate' if density >= 65 else 'Low',
            'density': density,
            'riskLevel': density_risk(density),
            'transportMode': payload.transportMode if step['kind'] == 'transport' else None,
            'meetingPoint': payload.hotelName if step['kind'] == 'transport' else None,
            'aiReason': ai_reason,
        }

        completed_items.append(item)
        if step['kind'] == 'transport':
            transport_items.append(item)

    current_assigned = False
    for day_index, bucket in enumerate(remaining_buckets):
        day_number = day_index + 1
        day_cursor = base_hour if day_index == 0 else 8.5 + day_index
        day_departure = day_cursor
        day_items = []
        day_prayer_keys = set()

        if not bucket:
            if payload.journeyType != 'PRAYER_RECOVERY':
                continue
            support_prayer = find_prayer_near_hour(day_cursor + 2, prayer_schedule) or {'key': 'dhuhr', 'label': 'Dhuhr', 'hour': max(10.5, day_cursor + 2), 'time': format_time(max(10.5, day_cursor + 2))}
            support_day = build_support_day(day_number, payload.hotelName, day_departure, support_prayer, prayer_schedule)
            itinerary_days.append(support_day)
            remaining_items.extend(support_day['items'])
            continue

        for step_index, step in enumerate(bucket):
            next_step = bucket[step_index + 1] if step_index + 1 < len(bucket) else None
            status = 'current' if not current_assigned else 'pending'
            current_assigned = True
            if step['kind'] == 'prayer' or step['key'] == 'prayer':
                prayer = find_prayer_near_hour(day_cursor, prayer_schedule) or {'key': 'dhuhr', 'label': 'Dhuhr', 'hour': day_cursor, 'time': format_time(day_cursor)}
                zone_pick = choose_zone('MATAF', preferences)
                prayer_location = zone_pick['zone']['name'] if zone_pick else step.get('location', 'Prayer area near Al-Haram')
                item = build_prayer_block(prayer, day_number, prayer_location, status)
                day_items.append(item)
                day_prayer_keys.add(prayer['key'])
                day_cursor = item['_endHour'] + 0.25
                continue

            if step['kind'] == 'rest' or step['key'] == 'recovery':
                item = build_recovery_block(day_number, day_cursor, step.get('location', 'Shaded rest zone'), step.get('duration', 45))
                day_items.append(item)
                day_cursor = item['_endHour'] + 0.25
                continue

            step_start = day_cursor
            step_duration_hours = max(0.5, (step['duration'] / 60))
            step_end = step_start + step_duration_hours
            zone_pick = choose_zone(step.get('zoneType', ''), preferences) if step.get('zoneType') else None
            location = zone_pick['zone']['name'] if zone_pick else step.get('location', payload.hotelName)
            density = zone_pick['density'] if zone_pick else 35 if step['kind'] in {'departure', 'return'} else 48
            ai_reason = f"{step['title']} is placed here based on your stage, transport, and safer movement window."
            if 'crowd' in preferences:
                ai_reason += f" Projected density is about {density}%."
            if 'heat' in preferences:
                ai_reason += f" Feels-like temperature is around {weather['feelsLikeC']}C."

            item = {
                'id': f"{step['key']}-{day_number}",
                'ritual_key': step['key'],
                'kind': step['kind'],
                'status': status,
                'title': step['title'],
                'time': format_time(step_start),
                'recommendedWindow': f"{format_time(step_start)} - {format_time(step_end)}",
                'location': location,
                'duration': format_duration(step['duration']),
                'crowdLevel': 'High' if density >= 85 else 'Moderate' if density >= 65 else 'Low',
                'density': density,
                'riskLevel': density_risk(density),
                'transportMode': payload.transportMode if step['kind'] == 'transport' else None,
                'meetingPoint': payload.hotelName if step['kind'] == 'transport' else None,
                'aiReason': ai_reason,
                '_startHour': step_start,
                '_endHour': step_end,
            }

            day_items.append(item)
            if step['kind'] == 'transport':
                transport_items.append(item)

            if should_add_recovery(step, next_step, payload.planningStyle, preferences):
                recovery_hour = step_end + 0.25
                recovery_item = build_recovery_block(day_number, recovery_hour, f"{item['location']} shaded rest zone", 30 if payload.planningStyle == 'fast' else 45)
                day_items.append(recovery_item)
                remaining_items.append(recovery_item)
                day_cursor = recovery_item['_endHour'] + (0.25 if payload.planningStyle == 'fast' else 0.5)
                continue

            day_cursor = step_end + (0.5 if payload.planningStyle != 'fast' else 0.25)

        day_items = attach_day_prayers(day_items, day_number, day_departure, day_cursor, payload.hotelName, day_prayer_keys, prayer_schedule)
        day_items = move_return_after_prayers(day_items, day_departure)
        day_end = max((item.get('_endHour', item.get('_startHour', day_cursor)) for item in day_items), default=day_cursor)
        remaining_items.extend(day_items)

        itinerary_days.append({
            'day': day_number,
            'title': f'Day {day_number}',
            'accommodation': payload.hotelName,
            'departureTime': format_time(day_departure),
            'returnBy': format_time(day_end),
            'items': day_items,
        })

    plan = completed_items + remaining_items
    next_action = next((item for item in remaining_items if item['status'] == 'current'), remaining_items[0] if remaining_items else None)

    return {
        'success': True,
        'planningDate': planning_date.strftime('%Y-%m-%d'),
        'weather': weather,
        'prayerSchedule': prayer_schedule,
        'disruption': 'Crowd surge reported' if payload.disruption == 'crowd' else 'Extreme heat advisory' if payload.disruption == 'heat' else 'Operational disruption nearby' if payload.disruption == 'incident' else None,
        'guide': {
            'goalTitle': template['title'],
            'stageLabel': stage_label_map.get(payload.currentStage or next(iter(template['stages'])), payload.currentStage or next(iter(template['stages']))),
            'completedCount': len(completed_items),
            'remainingCount': len([item for item in remaining_items if item['kind'] != 'rest']),
            'nextAction': {'title': next_action['title'], 'time': next_action['time'], 'location': next_action['location'], 'why': next_action['aiReason']} if next_action else None,
            'completedTitles': [item['title'] for item in completed_items],
            'remainingTitles': [item['title'] for item in remaining_items],
            'summary': f"Next, {next_action['title'].lower()} at {next_action['location']} around {next_action['time']}." if next_action else 'Your main journey steps are already completed.',
        },
        'itineraryDays': itinerary_days,
        'transportPlan': transport_items,
        'plan': plan,
    }


app = FastAPI(title='Mulabbi AI Service', version='1.0.0')
app.add_middleware(
    CORSMiddleware,
    allow_origins=['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5173', 'http://127.0.0.1:5173'],
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)


@app.get('/')
def root() -> Dict[str, str]:
    return {'status': 'Mulabbi AI Service Running'}


@app.get('/health')
def health() -> Dict[str, str]:
    return {'status': 'ok'}


@app.post('/v1/health/risk')
def predict_health_risk(payload: HealthRiskRequest) -> Dict[str, Any]:
    return health_prediction(payload)


@app.post('/v1/ai/chat')
def proxy_ai_chat(payload: GroqProxyRequest) -> Dict[str, Any]:
    return groq_chat_completion(payload, 'llama-3.3-70b-versatile', 0.7, 300)


@app.post('/v1/ai/vision')
def proxy_ai_vision(payload: GroqProxyRequest) -> Dict[str, Any]:
    return groq_chat_completion(payload, 'meta-llama/llama-4-scout-17b-16e-instruct', 0.6, 500)


@app.get('/v1/crowd/status')
def get_crowd_status() -> Dict[str, Any]:
    return crowd_status()


@app.get('/v1/crowd/heatmap')
def get_crowd_heatmap() -> Dict[str, Any]:
    status = crowd_status()['data']
    points = [{'lat': next(zone for zone in ZONES if zone['id'] == item['zoneId'])['center']['lat'], 'lng': next(zone for zone in ZONES if zone['id'] == item['zoneId'])['center']['lng'], 'w': round_value(item['density'] / 100, 2), 'zoneId': item['zoneId']} for item in status]
    return {'points': points}


@app.get('/v1/crowd/summary')
def get_crowd_summary(lat: Optional[float] = Query(default=None), lng: Optional[float] = Query(default=None)) -> Dict[str, Any]:
    if lat is None or lng is None:
        return {'risk': 'MEDIUM', 'score': 0.5, 'weather': weather_snapshot(), 'note': 'No location provided; returning default crowd summary.'}
    nearest = None
    for item in crowd_status()['data']:
        zone = next(zone for zone in ZONES if zone['id'] == item['zoneId'])
        distance = math.hypot(zone['center']['lat'] - lat, zone['center']['lng'] - lng)
        if nearest is None or distance < nearest['distance']:
            nearest = {'distance': distance, 'item': item}
    return {'risk': nearest['item']['riskLevel'], 'score': nearest['item']['density'] / 100, 'nearestZone': nearest['item']['zoneId'], 'weather': weather_snapshot()}


@app.get('/v1/crowd/forecast/{zone_id}')
def get_zone_forecast(zone_id: str) -> Dict[str, Any]:
    zone = next((zone for zone in ZONES if zone['id'] == zone_id), None)
    if zone is None:
        raise HTTPException(status_code=404, detail='Zone not found')
    now = datetime.now()
    history = []
    forecast = []
    for offset in range(-12, 1):
        point = now + timedelta(hours=offset)
        density = round_value(zone_density(zone, point.hour + (point.minute / 60)))
        history.append({'time': point.strftime('%I:%M %p'), 'timestamp': int(point.timestamp() * 1000), 'value': density})
    for offset in range(1, 7):
        point = now + timedelta(hours=offset)
        density = round_value(zone_density(zone, point.hour + (point.minute / 60)))
        forecast.append({'time': point.strftime('%I:%M %p'), 'timestamp': int(point.timestamp() * 1000), 'value': density})
    all_points = history + forecast
    peak = max(all_points, key=lambda item: item['value'])
    return {'zoneId': zone_id, 'currentDensity': history[-1]['value'], 'trend': 'increasing' if forecast[0]['value'] >= history[-1]['value'] + 4 else 'decreasing' if forecast[0]['value'] <= history[-1]['value'] - 4 else 'stable', 'history': history, 'forecast': forecast, 'peakTime': peak['time'], 'weather': weather_snapshot(), 'recommendation': 'Consider delaying your route or choosing an upper level.' if history[-1]['value'] >= 85 else 'Conditions are currently manageable.'}


@app.post('/v1/planner/generate')
def generate_planner(payload: PlannerRequest) -> Dict[str, Any]:
    return build_planner(payload)


@app.post('/v1/planner/replan')
def replan_planner(payload: PlannerRequest) -> Dict[str, Any]:
    if payload.disruption is None:
        payload.disruption = 'crowd'
    return build_planner(payload)
