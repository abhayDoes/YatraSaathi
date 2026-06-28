"""
Accident reporting router.

Endpoints:
  POST /accident/report   — submit an accident report with other vehicle details
  GET  /accident/reports  — list all reports (admin / debug)
"""
import uuid
from datetime import datetime

from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter(prefix="/accident", tags=["accident"])

# In-memory store (swap for DB in production)
_reports: list[dict] = []


class OtherVehicle(BaseModel):
    plate:      str | None = None
    type:       str | None = None   # car | truck | bus | auto | bike | other
    color:      str | None = None
    make_model: str | None = None


class AccidentReport(BaseModel):
    my_vehicle_id:  str
    lat:            float | None = None
    lng:            float | None = None
    other_vehicle:  OtherVehicle
    description:    str | None = None
    fault:          str | None = None   # me | them | both | unclear
    injuries:       bool = False
    severity:       str = "minor"       # minor | moderate | severe


@router.post("/report", status_code=201)
async def report_accident(payload: AccidentReport):
    report = {
        "id":           str(uuid.uuid4()),
        "at":           datetime.utcnow().isoformat(),
        "my_vehicle":   payload.my_vehicle_id,
        "lat":          payload.lat,
        "lng":          payload.lng,
        "other_plate":  payload.other_vehicle.plate,
        "other_type":   payload.other_vehicle.type,
        "other_color":  payload.other_vehicle.color,
        "other_model":  payload.other_vehicle.make_model,
        "description":  payload.description,
        "fault":        payload.fault,
        "injuries":     payload.injuries,
        "severity":     payload.severity,
    }
    _reports.append(report)
    print(f"[ACCIDENT] {report}")
    return {"status": "reported", "id": report["id"], "report": report}


@router.get("/reports")
async def list_reports():
    return {"total": len(_reports), "reports": _reports}
