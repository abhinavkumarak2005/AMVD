from pydantic import BaseModel, Field, field_validator, model_validator
from datetime import date
from typing import Optional, List
import re

_EMAIL_RE = re.compile(r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$")


class DevoteePersonInput(BaseModel):
    fullName: str
    age: int = Field(..., ge=1, le=110)
    phone: str
    email: str
    relation: Optional[str] = None

    @field_validator("fullName")
    @classmethod
    def validate_full_name(cls, v: str) -> str:
        val = (v or "").strip()
        if not val:
            raise ValueError("Full Name is required for every devotee.")
        if any(ch.isdigit() for ch in val):
            raise ValueError("Full Name cannot contain numbers.")
        if not any(ch.isalpha() for ch in val):
            raise ValueError("Full Name must contain valid letters.")
        return val

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        val = (v or "").strip()
        if not val:
            raise ValueError("Phone Number is required for every devotee.")
        digits = re.sub(r"\D", "", val)
        if not (8 <= len(digits) <= 15):
            raise ValueError("Phone Number must contain 8 to 15 digits.")
        return val

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        val = (v or "").strip()
        if not val:
            raise ValueError("Email Address is required for every devotee.")
        if not _EMAIL_RE.match(val):
            raise ValueError("Invalid Email Address format.")
        return val


class HoldRequest(BaseModel):
    service_id: str
    user_id: str
    date: date
    session: str
    slot_capacity: int = 1

class HoldResponse(BaseModel):
    hold_id: str
    expires_at: str
    server_now: Optional[str] = None

class CreateBookingRequest(BaseModel):
    service_id: str
    user_id: str
    hold_id: str
    date: date
    session: str
    num_persons: int = Field(..., ge=1, le=50)
    persons: List[DevoteePersonInput]

    @model_validator(mode="after")
    def validate_persons_list(self):
        if len(self.persons) != self.num_persons:
            raise ValueError("Devotee details must match the selected number of devotees.")
        for idx, person in enumerate(self.persons):
            if idx > 0 and not (person.relation or "").strip():
                raise ValueError(f"Relation to primary devotee is required for Devotee {idx + 1}.")
        return self

class ExtendHoldRequest(BaseModel):
    hold_id: str

class ReleaseHoldRequest(BaseModel):
    hold_id: str

class CreateBookingResponse(BaseModel):
    booking_id: str
    razorpay_order_id: str
    amount_rupees: int

class WebhookRequest(BaseModel):
    pass
