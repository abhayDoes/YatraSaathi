"""
Parivahan proxy + SOS logging router.

Endpoints:
  GET  /parivahan/lookup?plate=MH01AB1234   — vehicle info
  POST /sos/log                             — log SOS event (crash / high fatigue)
  POST /sos/bystander                       — log bystander proxy alert
  POST /sos/register_contact                — victim registers emergency contact keyed to their plate
"""
import uuid
from datetime import datetime

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.services.parivahan_client import lookup_vehicle

router = APIRouter(tags=["parivahan", "sos"])


# ── Parivahan lookup ──────────────────────────────────────────────────────────

@router.get("/parivahan/lookup")
async def vehicle_lookup(plate: str = Query(..., min_length=8, max_length=11)):
    try:
        result = await lookup_vehicle(plate)
        return result
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Lookup failed: {e}")


# ── SOS log ───────────────────────────────────────────────────────────────────

class SosLogPayload(BaseModel):
    vehicle_id:    str
    trigger:       str          # "crash" | "manual_contact" | "auto" | "manual"
    crash_g:       float | None = None
    fatigue_score: int   | None = None
    lat:           float | None = None
    lng:           float | None = None


# In-memory log (swap for DB insert in production)
_sos_events: list[dict] = []


@router.post("/sos/log", status_code=201)
async def log_sos(payload: SosLogPayload):
    event = {
        "id":            str(uuid.uuid4()),
        "at":            datetime.utcnow().isoformat(),
        "vehicle_id":    payload.vehicle_id,
        "trigger":       payload.trigger,
        "crash_g":       payload.crash_g,
        "fatigue_score": payload.fatigue_score,
        "lat":           payload.lat,
        "lng":           payload.lng,
    }
    _sos_events.append(event)
    print(f"[SOS] {event}")
    return {"status": "logged", "id": event["id"]}


# ── Emergency contact registry (victim → plate → contact) ─────────────────────

# In-memory store: normalised plate → {phone, name}
# In production, swap for a DB row in VehicleProfile.
_vehicle_contacts: dict[str, dict] = {}


class ContactRegisterPayload(BaseModel):
    vehicle_id:    str
    contact_phone: str
    contact_name:  str | None = None


@router.post("/sos/register_contact", status_code=200)
async def register_contact(payload: ContactRegisterPayload):
    """Victim calls this when they save their emergency contact.
    Keyed by normalised plate so bystanders can look it up."""
    plate = payload.vehicle_id.upper().replace(" ", "")
    _vehicle_contacts[plate] = {
        "phone": payload.contact_phone,
        "name":  payload.contact_name,
    }
    print(f"[CONTACT REG] {plate} → {payload.contact_phone}")
    return {"status": "registered", "plate": plate}


# ── Bystander SOS ─────────────────────────────────────────────────────────────

class BystanderPayload(BaseModel):
    plate:      str
    owner_name: str | None = None
    lat:        float | None = None
    lng:        float | None = None


_bystander_events: list[dict] = []


@router.post("/sos/bystander", status_code=201)
async def bystander_sos(payload: BystanderPayload):
    plate = payload.plate.upper().replace(" ", "")
    # Look up the victim's registered emergency contact
    contact = _vehicle_contacts.get(plate)

    event = {
        "id":            str(uuid.uuid4()),
        "at":            datetime.utcnow().isoformat(),
        "plate":         plate,
        "owner_name":    payload.owner_name,
        "lat":           payload.lat,
        "lng":           payload.lng,
        "type":          "bystander",
        "contact_found": contact is not None,
    }
    _bystander_events.append(event)
    print(f"[BYSTANDER SOS] {event}")
    return {
        "status":  "logged",
        "id":      event["id"],
        "contact": contact,   # None if the victim never registered a contact
    }


@router.get("/sos/events")
async def list_sos_events():
    return {"sos": _sos_events, "bystander": _bystander_events}
