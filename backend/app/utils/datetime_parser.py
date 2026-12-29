"""Date and time parsing for English, Hindi, and Hinglish natural language."""

from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

WEEKDAYS = {
    "monday": 0, "mon": 0, "somwar": 0, "somvaar": 0, "सोमवार": 0,
    "tuesday": 1, "tue": 1, "tues": 1, "mangalwar": 1, "mangalvaar": 1, "मंगलवार": 1,
    "wednesday": 2, "wed": 2, "budhwar": 2, "budhvaar": 2, "बुधवार": 2,
    "thursday": 3, "thu": 3, "thur": 3, "thurs": 3, "guruwar": 3, "guruvaar": 3, "गुरुवार": 3,
    "friday": 4, "fri": 4, "shukrawar": 4, "shukravaar": 4, "शुक्रवार": 4,
    "saturday": 5, "sat": 5, "shaniwar": 5, "shanivaar": 5, "शनिवार": 5,
    "sunday": 6, "sun": 6, "raviwar": 6, "ravivaar": 6, "itwar": 6, "रविवार": 6,
}

MONTHS = {
    "jan": 1, "january": 1, "जनवरी": 1,
    "feb": 2, "february": 2, "फरवरी": 2,
    "mar": 3, "march": 3, "मार्च": 3,
    "apr": 4, "april": 4, "अप्रैल": 4,
    "may": 5, "मई": 5,
    "jun": 6, "june": 6, "जून": 6,
    "jul": 7, "july": 7, "जुलाई": 7,
    "aug": 8, "august": 8, "अगस्त": 8,
    "sep": 9, "sept": 9, "september": 9, "सितंबर": 9,
    "oct": 10, "october": 10, "अक्टूबर": 10,
    "nov": 11, "november": 11, "नवंबर": 11,
    "dec": 12, "december": 12, "दिसंबर": 12,
}

TIME_PERIOD_DEFAULTS = {
    "subah": (9, 0), "morning": (9, 0), "सुबह": (9, 0),
    "dopahar": (13, 0), "afternoon": (13, 0), "noon": (12, 0), "दोपहर": (13, 0),
    "shaam": (17, 30), "sham": (17, 30), "evening": (17, 30), "शाम": (17, 30),
    "raat": (21, 0), "night": (21, 0), "tonight": (21, 0), "रात": (21, 0),
}


def get_tz(tz_name: str = "Asia/Kolkata") -> timezone | ZoneInfo:
    try:
        return ZoneInfo(tz_name)
    except Exception:
        if tz_name == "Asia/Kolkata":
            return timezone(timedelta(hours=5, minutes=30))
        return timezone.utc


def local_now(tz_name: str = "Asia/Kolkata") -> datetime:
    return datetime.now(get_tz(tz_name))


def parse_date(text: str, reference: datetime | None = None, tz_name: str = "Asia/Kolkata") -> tuple[date | None, str | None]:
    """Extract a date from English/Hindi/Hinglish text. Returns (date, matched_phrase)."""
    ref_dt = reference or local_now(tz_name)
    today = ref_dt.date()
    lower = text.lower()

    # Relative keywords (Hindi / Hinglish / English)
    if re.search(r"\b(parso|parson|day after tomorrow)\b", lower) or "परसों" in text:
        return today + timedelta(days=2), "day after tomorrow"

    if re.search(r"\b(tomorrow|tmrw|kal)\b", lower) or "कल" in text:
        # Check if past tense suggests yesterday for "kal"
        if re.search(r"\b(tha|thi|the|kiya|boli|bola|diya|gaya|gayi|hua|hui|bataya)\b", lower) and "tomorrow" not in lower:
            return today - timedelta(days=1), "yesterday"
        return today + timedelta(days=1), "tomorrow"

    if re.search(r"\b(yesterday)\b", lower):
        return today - timedelta(days=1), "yesterday"

    if re.search(r"\b(today|aaj|aj|tonight)\b", lower) or "आज" in text:
        return today, "today"

    # "in X days" / "X din baad"
    m_in_days = re.search(r"\b(?:in\s+)?(\d{1,2})\s*(?:days?|din)\s*(?:baad|later)?\b", lower)
    if m_in_days and ("in " in m_in_days.group(0) or "baad" in m_in_days.group(0) or "later" in m_in_days.group(0)):
        days = int(m_in_days.group(1))
        return today + timedelta(days=days), m_in_days.group(0).strip()

    # Explicit ISO date YYYY-MM-DD
    m_iso = re.search(r"\b(\d{4})-(\d{1,2})-(\d{1,2})\b", lower)
    if m_iso:
        try:
            d = date(int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3)))
            return d, m_iso.group(0)
        except ValueError:
            pass

    # Explicit DD/MM/YYYY or DD/MM
    m_slash = re.search(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{2,4}))?\b", lower)
    if m_slash:
        day_i = int(m_slash.group(1))
        mon_i = int(m_slash.group(2))
        yr_raw = m_slash.group(3)
        yr_i = int(yr_raw) if yr_raw else today.year
        if yr_i < 100:
            yr_i += 2000
        try:
            d = date(yr_i, mon_i, day_i)
            return d, m_slash.group(0)
        except ValueError:
            pass

    # Month + day (e.g. "25 December", "December 25", "25 dec")
    month_pattern = "|".join(sorted(MONTHS.keys(), key=len, reverse=True))
    m_dm = re.search(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?({month_pattern})(?:\s+(\d{{4}}))?\b", lower)
    if m_dm:
        day_i = int(m_dm.group(1))
        mon_i = MONTHS[m_dm.group(2)]
        yr_i = int(m_dm.group(3)) if m_dm.group(3) else today.year
        try:
            d = date(yr_i, mon_i, day_i)
            if not m_dm.group(3) and d < today - timedelta(days=30):
                d = date(yr_i + 1, mon_i, day_i)
            return d, m_dm.group(0)
        except ValueError:
            pass

    m_md = re.search(rf"\b({month_pattern})\s+(\d{{1,2}})(?:st|nd|rd|th)?(?:,?\s+(\d{{4}}))?\b", lower)
    if m_md:
        mon_i = MONTHS[m_md.group(1)]
        day_i = int(m_md.group(2))
        yr_i = int(m_md.group(3)) if m_md.group(3) else today.year
        try:
            d = date(yr_i, mon_i, day_i)
            if not m_md.group(3) and d < today - timedelta(days=30):
                d = date(yr_i + 1, mon_i, day_i)
            return d, m_md.group(0)
        except ValueError:
            pass

    # Weekday names (supports "next Monday", "Friday ko", "somwar")
    is_next = bool(re.search(r"\b(next|agle|agli)\b", lower))
    for word, target_wd in WEEKDAYS.items():
        if word.isascii():
            matched = bool(re.search(rf"\b{word}\b", lower))
        else:
            matched = word in text
        if matched:
            delta = (target_wd - today.weekday()) % 7
            if delta == 0:
                delta = 7 if is_next else 7
            elif is_next and delta < 3:
                delta += 7
            return today + timedelta(days=delta), word

    if re.search(r"\b(this week|is week|is hafte)\b", lower):
        return today + timedelta(days=min(2, max(0, 6 - today.weekday()))), "this week"

    if re.search(r"\b(next week|agle hafte)\b", lower):
        return today + timedelta(days=7), "next week"

    return None, None


def parse_time(text: str) -> tuple[time | None, str | None]:
    """Extract time from English/Hindi/Hinglish text (e.g. '11 baje', '5:30 PM', 'shaam ko')."""
    lower = text.lower()

    # HH:MM AM/PM or HH AM/PM
    m_ampm = re.search(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)\b", lower)
    if m_ampm:
        hr = int(m_ampm.group(1))
        mn = int(m_ampm.group(2) or 0)
        mer = m_ampm.group(3).replace(".", "")
        if 1 <= hr <= 12 and 0 <= mn <= 59:
            if mer == "pm" and hr != 12:
                hr += 12
            if mer == "am" and hr == 12:
                hr = 0
            return time(hr, mn), m_ampm.group(0)

    # Hinglish "11 baje", "subah 9 baje", "shaam 5 baje", "11:30 baje", "बजे"
    m_baje = re.search(
        r"(?:(subah|morning|dopahar|afternoon|shaam|sham|evening|raat|night)\s+)?(\d{1,2})(?::(\d{2}))?\s*(?:baje|बजे)",
        lower,
    )
    if m_baje:
        period = m_baje.group(1) or ""
        hr = int(m_baje.group(2))
        mn = int(m_baje.group(3) or 0)
        if 0 <= hr <= 23 and 0 <= mn <= 59:
            if period in {"shaam", "sham", "evening", "raat", "night", "dopahar", "afternoon"} and 1 <= hr < 12:
                hr += 12
            elif not period and 1 <= hr <= 7:
                # In everyday Hinglish, "5 baje" without period typically means 5 PM unless "subah" is nearby
                if "subah" not in lower and "morning" not in lower:
                    hr += 12
            return time(hr, mn), m_baje.group(0).strip()

    # "at 14:30" or bare 24h HH:MM
    m_24 = re.search(r"\b([01]?\d|2[0-3]):([0-5]\d)\b", lower)
    if m_24:
        return time(int(m_24.group(1)), int(m_24.group(2))), m_24.group(0)

    # Fallback period words
    for period, (hr, mn) in TIME_PERIOD_DEFAULTS.items():
        if period.isascii():
            if re.search(rf"\b{period}\b", lower):
                return time(hr, mn), period
        else:
            if period in text:
                return time(hr, mn), period

    return None, None


def combine_to_utc(d: date, t: time | None, tz_name: str = "Asia/Kolkata") -> datetime:
    tz = get_tz(tz_name)
    resolved_time = t or time(9, 0)
    local_dt = datetime.combine(d, resolved_time, tzinfo=tz)
    return local_dt.astimezone(timezone.utc)


def format_human_date(d_str: str | None, reference: date | None = None) -> str:
    if not d_str:
        return "Unscheduled"
    try:
        d = date.fromisoformat(d_str)
    except ValueError:
        return d_str
    ref = reference or date.today()
    if d == ref:
        return "Today"
    if d == ref + timedelta(days=1):
        return "Tomorrow"
    if d == ref - timedelta(days=1):
        return "Yesterday"
    return d.strftime("%A, %b %d")
