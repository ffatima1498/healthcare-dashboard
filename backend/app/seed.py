import random
from datetime import date, datetime, time, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .models import Note, Patient, SeedHistory

# first, last, dob, blood, conditions, allergies, status, days since last visit
PATIENTS = [
    ("Amelia", "Hartman", "1984-03-12", "O+", ["Hypertension"], ["Penicillin"], "active", 12),
    ("Marcus", "Okafor", "1971-11-02", "A+", ["Type 2 diabetes", "Hyperlipidemia"], [], "active", 5),
    ("Priya", "Raman", "1992-07-25", "B+", ["Asthma"], ["Pollen", "Dust mites"], "active", 31),
    ("Daniel", "Whitfield", "1958-01-30", "AB-", ["Coronary artery disease", "Hypertension"], ["Sulfa drugs"], "critical", 2),
    ("Sofia", "Martinez", "2001-09-14", "O-", [], [], "active", 90),
    ("Henry", "Lindqvist", "1946-05-08", "A-", ["COPD", "Atrial fibrillation"], ["Latex"], "critical", 1),
    ("Grace", "Nakamura", "1989-12-19", "B-", ["Migraine"], ["Shellfish"], "active", 47),
    ("Omar", "Haddad", "1977-04-03", "O+", ["Hypothyroidism"], [], "active", 21),
    ("Chloe", "Bennett", "1995-02-27", "A+", ["Anxiety disorder"], [], "inactive", 210),
    ("Walter", "Briggs", "1950-08-16", "AB+", ["Osteoarthritis", "Type 2 diabetes"], ["Aspirin"], "active", 9),
    ("Naomi", "Eze", "1983-06-21", "O+", ["Gestational diabetes (resolved)"], ["Peanuts"], "active", 60),
    ("Lucas", "Fernandes", "2008-10-05", "B+", ["Eczema"], ["Eggs"], "active", 40),
    ("Ingrid", "Solberg", "1966-03-29", "A-", ["Osteoporosis"], [], "active", 75),
    ("Tariq", "Mahmood", "1980-09-09", "O-", ["Sleep apnea"], [], "inactive", 330),
    ("Elena", "Petrova", "1975-12-01", "AB+", ["Rheumatoid arthritis"], ["Methotrexate"], "active", 18),
    ("Jamal", "Washington", "1962-07-07", "A+", ["Chronic kidney disease stage 3", "Hypertension"], ["Ibuprofen"], "critical", 3),
    ("Hannah", "Cohen", "1998-05-15", "B+", ["Celiac disease"], ["Gluten"], "active", 55),
    ("Rafael", "Soto", "1990-01-22", "O+", [], ["Codeine"], "inactive", 400),
    ("Yuki", "Tanaka", "1987-11-11", "A+", ["Iron-deficiency anemia"], [], "active", 26),
    ("Beatrice", "Oyelaran", "1953-04-18", "B-", ["Heart failure", "Type 2 diabetes"], ["Penicillin", "Contrast dye"], "critical", 7),
    ("Victor", "Lang", "1969-08-30", "O+", ["Gout"], [], "active", 120),
    ("Maya", "Singh", "2003-03-03", "A+", ["Seasonal allergies"], ["Pollen"], "active", 15),
]

NOTE_POOL = [
    "Routine follow-up. Vitals stable; patient reports no new complaints.",
    "Medication adherence reviewed. Patient taking prescriptions as directed.",
    "Reported mild fatigue over the past two weeks. Labs ordered.",
    "Blood pressure slightly elevated at visit; advised on diet and exercise.",
    "Lab results reviewed and within expected range. Continue current plan.",
    "Discussed lifestyle changes and referred to nutrition counselling.",
    "Patient called with a medication question; dosage clarified.",
    "Referred to specialist for further evaluation; appointment scheduled.",
]


def seed(db: Session) -> None:
    # Atomically claim the one-time seed. Concurrent starts block on the unique row and the
    # loser gets nothing back. If seeding fails, the marker rolls back with it. Because the
    # marker (not "table is empty") decides, deleting every patient never brings the demo data back.
    claimed = db.execute(
        insert(SeedHistory).values(id=1).on_conflict_do_nothing().returning(SeedHistory.id)
    ).first()
    if not claimed:
        return
    if db.scalar(select(func.count()).select_from(Patient)):  # database predates the marker
        db.commit()
        return
    rng = random.Random(42)
    today = date.today()
    for i, (first, last, dob, blood, conds, allergies, status, days) in enumerate(PATIENTS):
        visit = today - timedelta(days=days)
        patient = Patient(
            first_name=first,
            last_name=last,
            date_of_birth=date.fromisoformat(dob),
            email=f"{first}.{last}@example.com".lower(),
            phone=f"(555) 01{i:02d}-{rng.randint(1000, 9999)}",
            address=f"{rng.randint(100, 999)} {rng.choice(['Maple', 'Oak', 'Cedar', 'Elm', 'Lake'])} St, Springfield",
            blood_type=blood,
            conditions=conds,
            allergies=allergies,
            status=status,
            last_visit=visit,
        )
        for n, text in enumerate(rng.sample(NOTE_POOL, rng.randint(1, 3))):
            when = datetime.combine(visit - timedelta(days=n * 30), time(9, 30), tzinfo=timezone.utc)
            patient.notes.append(Note(content=text, created_at=when))
        db.add(patient)
    db.commit()
