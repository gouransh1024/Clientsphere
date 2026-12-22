from __future__ import annotations
import csv
import io
import re
from typing import Any, List, Tuple
from .schemas import CsvProcessResponse, LeadScoreFactor, NormalizedLead

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
FREE_DOMAINS = {"gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "aol.com"}


def score_lead(email: str, company_name: str, phone: str, source: str) -> Tuple[int, List[LeadScoreFactor]]:
    factors: List[LeadScoreFactor] = []
    score = 35
    domain = email.split("@")[-1].lower() if "@" in email else ""

    if domain and domain not in FREE_DOMAINS:
        factors.append(LeadScoreFactor(factor="Corporate email domain", delta=22))
        score += 22
    else:
        factors.append(LeadScoreFactor(factor="Personal email provider", delta=-10))
        score -= 10

    if company_name and len(company_name.strip()) >= 2:
        factors.append(LeadScoreFactor(factor="Verified company name present", delta=15))
        score += 15

    if phone and len(re.sub(r"\D", "", phone)) >= 7:
        factors.append(LeadScoreFactor(factor="Valid direct phone number", delta=10))
        score += 10

    src = source.lower()
    if "partner" in src or "referral" in src:
        factors.append(LeadScoreFactor(factor="High-converting partner referral", delta=18))
        score += 18
    elif "webinar" in src or "demo" in src:
        factors.append(LeadScoreFactor(factor="Strong product intent event", delta=14))
        score += 14
    else:
        factors.append(LeadScoreFactor(factor="Standard inbound channel", delta=8))
        score += 8

    return max(0, min(100, score)), factors


def process_lead_csv(filename: str, csv_content: str) -> CsvProcessResponse:
    reader = csv.DictReader(io.StringIO(csv_content.strip()))
    seen_emails: dict[str, int] = {}
    normalized: List[NormalizedLead] = []
    duplicates: List[dict[str, Any]] = []
    errors: List[dict[str, Any]] = []
    total_rows = 0

    for idx, raw_row in enumerate(reader, start=2):
        total_rows += 1
        row = {k.strip().lower(): (v or "").strip() for k, v in raw_row.items() if k}
        first_name = row.get("first_name") or row.get("firstname") or ""
        last_name = row.get("last_name") or row.get("lastname") or ""
        email = row.get("email", "").lower()
        phone = re.sub(r"[^\d+\-()\s]", "", row.get("phone", "")).strip()
        company_name = row.get("company_name") or row.get("company") or ""
        source = row.get("source") or "csv_import"

        if not first_name or not last_name:
            errors.append({"row_number": idx, "field": "name", "message": "First and last name are required."})
            continue
        if not EMAIL_REGEX.match(email):
            errors.append({"row_number": idx, "field": "email", "message": f"Invalid email format: '{email}'"})
            continue

        if email in seen_emails:
            duplicates.append({
                "row_number": idx,
                "email": email,
                "duplicate_of_row": seen_emails[email],
                "reason": "Exact normalized email match within batch",
            })
            continue

        seen_emails[email] = idx
        score, factors = score_lead(email, company_name, phone, source)
        normalized.append(
            NormalizedLead(
                row_number=idx,
                first_name=first_name.title(),
                last_name=last_name.title(),
                email=email,
                phone=phone or None,
                company_name=company_name or None,
                source=source,
                score=score,
                score_factors=factors,
            )
        )

    return CsvProcessResponse(
        filename=filename,
        summary={
            "total_rows": total_rows,
            "valid_rows": len(normalized),
            "duplicate_rows": len(duplicates),
            "error_rows": len(errors),
        },
        normalized_leads=normalized,
        duplicates=duplicates,
        errors=errors,
    )
