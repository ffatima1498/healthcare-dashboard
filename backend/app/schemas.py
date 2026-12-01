from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator

BloodType = Literal["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]
Status = Literal["active", "inactive", "critical"]


class PatientIn(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_name: str = Field(min_length=1, max_length=80)
    date_of_birth: date
    email: EmailStr
    phone: str = Field(pattern=r"^[0-9+()\-\s.]{7,20}$")
    address: str = Field(min_length=1, max_length=255)
    blood_type: BloodType
    allergies: list[str] = []
    conditions: list[str] = []
    status: Status = "active"
    last_visit: date | None = None

    @field_validator("first_name", "last_name", "address")
    @classmethod
    def strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be blank")
        return v

    @field_validator("date_of_birth")
    @classmethod
    def dob_not_future(cls, v: date) -> date:
        if v > date.today():
            raise ValueError("date of birth cannot be in the future")
        return v

    @field_validator("last_visit")
    @classmethod
    def visit_not_future(cls, v: date | None) -> date | None:
        if v and v > date.today():
            raise ValueError("last visit cannot be in the future")
        return v

    @field_validator("allergies", "conditions")
    @classmethod
    def clean_list(cls, v: list[str]) -> list[str]:
        return [s.strip() for s in v if s.strip()]


class PatientOut(PatientIn):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime

    @computed_field  # type: ignore[prop-decorator]
    @property
    def age(self) -> int:
        t = date.today()
        d = self.date_of_birth
        return t.year - d.year - ((t.month, t.day) < (d.month, d.day))


class PatientPage(BaseModel):
    items: list[PatientOut]
    total: int
    page: int
    page_size: int


class Stats(BaseModel):
    total: int
    by_status: dict[str, int]


class NoteIn(BaseModel):
    content: str = Field(min_length=1, max_length=5000)
    created_at: datetime | None = None  # optional timestamp; defaults to now

    @field_validator("content")
    @classmethod
    def strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("note cannot be blank")
        return v

    @field_validator("created_at")
    @classmethod
    def tz(cls, v: datetime | None) -> datetime | None:
        if v and v.tzinfo is None:
            return v.replace(tzinfo=timezone.utc)
        return v


class NoteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    patient_id: int
    content: str
    created_at: datetime


class Summary(BaseModel):
    patient_id: int
    headline: str
    narrative: str
    conditions: list[str]
    allergies: list[str]
    note_count: int
    generated_at: datetime
    method: str = "template"
