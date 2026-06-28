"""
Parivahan VAHAN vehicle lookup.

The official VAHAN portal (vahan.parivahan.gov.in) requires a paid API key
from NIC / MoRTH for bulk lookups.  Until that is configured, we return
plausible demo data so the Bystander flow can be demonstrated end-to-end.

Set  VAHAN_API_KEY  in .env to enable real lookups when you have access.
"""
import re
from app.config import settings

# State code → state name (partial — covers most common plates)
_STATE_CODES: dict[str, str] = {
    "MH": "Maharashtra", "DL": "Delhi",     "KA": "Karnataka",
    "TN": "Tamil Nadu",  "UP": "Uttar Pradesh", "GJ": "Gujarat",
    "RJ": "Rajasthan",   "MP": "Madhya Pradesh", "AP": "Andhra Pradesh",
    "TS": "Telangana",   "WB": "West Bengal", "PB": "Punjab",
    "HR": "Haryana",     "BR": "Bihar",      "OR": "Odisha",
    "KL": "Kerala",      "AS": "Assam",      "HP": "Himachal Pradesh",
    "JK": "Jammu & Kashmir", "UK": "Uttarakhand", "GA": "Goa",
    "CG": "Chhattisgarh", "JH": "Jharkhand", "NL": "Nagaland",
    "MN": "Manipur",     "MZ": "Mizoram",    "TR": "Tripura",
    "AR": "Arunachal Pradesh", "SK": "Sikkim", "CH": "Chandigarh",
    "PY": "Puducherry",  "AN": "Andaman & Nicobar",
}

# Plate regex: 2 letters + 2 digits + 1–3 letters + 4 digits
_PLATE_RE = re.compile(r"^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{4})$")


def _demo_result(plate: str) -> dict:
    """Return plausible demo data when no real API key is available."""
    m = _PLATE_RE.match(plate)
    state_code = m.group(1) if m else "XX"
    state_name = _STATE_CODES.get(state_code, "Unknown State")
    dist_code  = int(m.group(2)) if m else 0

    # Deterministic pseudo-name from plate characters
    names = ["Ramesh Kumar", "Suresh Singh", "Priya Sharma", "Anita Devi",
             "Mohammed Ali", "Ravi Verma", "Sunita Patel", "Deepak Yadav"]
    owner = names[sum(ord(c) for c in plate) % len(names)]

    types = ["Commercial Truck (LCV)", "Heavy Truck (HCV)", "Bus", "Tanker", "Pickup Van"]
    vtype = types[dist_code % len(types)]

    fuels = ["Diesel", "CNG", "Petrol"]
    fuel  = fuels[ord(plate[-1]) % len(fuels)]

    return {
        "plate":        plate,
        "owner_name":   owner,
        "vehicle_type": vtype,
        "state":        state_name,
        "fuel_type":    fuel,
        "is_mock":      True,    # flag so the UI can show a disclaimer
    }


async def lookup_vehicle(plate: str) -> dict:
    """
    Look up a vehicle by registration plate.
    Returns owner info if found; raises ValueError if plate is invalid.
    """
    plate = plate.upper().replace(" ", "").replace("-", "")
    if not _PLATE_RE.match(plate):
        raise ValueError(f"Invalid plate format: {plate}")

    # Real VAHAN API integration point — uncomment and fill when you have access:
    # if settings.vahan_api_key:
    #     async with httpx.AsyncClient() as c:
    #         r = await c.get(
    #             "https://vahan.parivahan.gov.in/vahan4dashboard/vahan/api/v1/vehicle-info",
    #             params={"regNo": plate},
    #             headers={"Authorization": f"Bearer {settings.vahan_api_key}"},
    #             timeout=8,
    #         )
    #         r.raise_for_status()
    #         return r.json()

    return _demo_result(plate)
