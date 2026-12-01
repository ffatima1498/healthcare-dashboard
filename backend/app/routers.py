from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .db import get_db
from .models import Note, Patient, utcnow
from .schemas import NoteIn, NoteOut, PatientIn, PatientOut, PatientPage, Stats, Status, Summary
from .summary import build_summary

router = APIRouter(prefix="/patients", tags=["patients"])

SORTS = {
    "name": (Patient.last_name, Patient.first_name),
    "last_visit": (Patient.last_visit,),
    "status": (Patient.status, Patient.last_name),
    "age": (Patient.date_of_birth,),
}


def get_patient_or_404(db: Session, patient_id: int) -> Patient:
    patient = db.get(Patient, patient_id)
    if not patient:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Patient {patient_id} not found")
    return patient


@router.get("", response_model=PatientPage)
def list_patients(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    q: str | None = Query(None, max_length=100),
    status_filter: Status | None = Query(None, alias="status"),
    blood_type: str | None = Query(None, alias="blood_type"),
    age_min: int | None = Query(None, ge=0, le=150),
    age_max: int | None = Query(None, ge=0, le=150),
    condition: str | None = Query(None, max_length=100),
    sort_by: Literal["name", "last_visit", "status", "age"] = "name",
    order: Literal["asc", "desc"] = "asc",
    db: Session = Depends(get_db),
):
    if age_min is not None and age_max is not None and age_min > age_max:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Minimum age cannot be greater than maximum age",
        )
    stmt = select(Patient)
    if q and q.strip():
        like = f"%{q.strip()}%"
        full_name = func.concat(Patient.first_name, " ", Patient.last_name)
        stmt = stmt.where(full_name.ilike(like) | Patient.email.ilike(like))
    if status_filter:
        stmt = stmt.where(Patient.status == status_filter)
    if blood_type:
        stmt = stmt.where(Patient.blood_type == blood_type)
    if age_min is not None:
        max_birth_date = date.today() - timedelta(days=age_min * 365)
        stmt = stmt.where(Patient.date_of_birth <= max_birth_date)
    if age_max is not None:
        min_birth_date = date.today() - timedelta(days=(age_max + 1) * 365)
        stmt = stmt.where(Patient.date_of_birth > min_birth_date)
    if condition and condition.strip():
        stmt = stmt.where(
            func.array_to_string(Patient.conditions, " ").ilike(f"%{condition.strip()}%")
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0

    # Older age == earlier birth date, so flip direction for "age".
    desc = (order == "desc") != (sort_by == "age")
    cols = [(c.desc() if desc else c.asc()) for c in SORTS[sort_by]]
    if sort_by == "last_visit":
        cols = [cols[0].nulls_last()]
    cols.append(Patient.id.asc())

    items = db.scalars(stmt.order_by(*cols).offset((page - 1) * page_size).limit(page_size)).all()
    return PatientPage(items=items, total=total, page=page, page_size=page_size)


@router.get("/stats", response_model=Stats)
def stats(db: Session = Depends(get_db)):
    rows = db.execute(select(Patient.status, func.count()).group_by(Patient.status)).all()
    by_status = {s: c for s, c in rows}
    return Stats(total=sum(by_status.values()), by_status=by_status)


@router.get("/{patient_id}", response_model=PatientOut)
def get_patient(patient_id: int, db: Session = Depends(get_db)):
    return get_patient_or_404(db, patient_id)


@router.post("", response_model=PatientOut, status_code=status.HTTP_201_CREATED)
def create_patient(body: PatientIn, db: Session = Depends(get_db)):
    patient = Patient(**body.model_dump())
    db.add(patient)
    db.commit()
    return patient


@router.put("/{patient_id}", response_model=PatientOut)
def update_patient(patient_id: int, body: PatientIn, db: Session = Depends(get_db)):
    patient = get_patient_or_404(db, patient_id)
    for key, value in body.model_dump().items():
        setattr(patient, key, value)
    db.commit()
    return patient


@router.delete("/{patient_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_patient(patient_id: int, db: Session = Depends(get_db)):
    db.delete(get_patient_or_404(db, patient_id))
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{patient_id}/notes", response_model=list[NoteOut])
def list_notes(patient_id: int, db: Session = Depends(get_db)):
    get_patient_or_404(db, patient_id)
    return db.scalars(
        select(Note).where(Note.patient_id == patient_id).order_by(Note.created_at.desc())
    ).all()


@router.post("/{patient_id}/notes", response_model=NoteOut, status_code=status.HTTP_201_CREATED)
def add_note(patient_id: int, body: NoteIn, db: Session = Depends(get_db)):
    get_patient_or_404(db, patient_id)
    note = Note(patient_id=patient_id, content=body.content, created_at=body.created_at or utcnow())
    db.add(note)
    db.commit()
    return note


@router.delete("/{patient_id}/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(patient_id: int, note_id: int, db: Session = Depends(get_db)):
    note = db.get(Note, note_id)
    if not note or note.patient_id != patient_id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Note {note_id} not found for patient {patient_id}")
    db.delete(note)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{patient_id}/summary", response_model=Summary)
def summary(patient_id: int, db: Session = Depends(get_db)):
    patient = get_patient_or_404(db, patient_id)
    return build_summary(patient, list(patient.notes))
