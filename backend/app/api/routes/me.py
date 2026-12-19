"""Signed-in resident endpoints (D-011)."""

from datetime import datetime

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict

from app.api.deps import get_supabase_provider
from app.core.auth import AuthUser, get_required_user
from app.core.errors import ReportRetrievalError
from app.core.jurisdictions import state_name
from app.core.supabase import SupabaseClientProvider
from app.repositories.reports import SupabaseReportRepository


router = APIRouter(prefix="/me", tags=["me"])


class MyReportItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    report_id: str
    reference: str
    status: str
    locality: str
    state_name: str | None
    city: str | None
    submitted_at: datetime


class MyReportsResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: str | None
    reports: list[MyReportItem]


@router.get("/reports", response_model=MyReportsResponse, summary="The signed-in resident's own reports")
def list_my_reports(
    user: AuthUser = Depends(get_required_user),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
) -> MyReportsResponse:
    repository = SupabaseReportRepository(supabase_provider.get_client())
    try:
        items = [
            MyReportItem(
                report_id=str(row["id"]),
                reference=str(row["reference"]),
                status=str(row["status"]),
                locality=str(row["locality"]),
                state_name=state_name(row.get("state_code")),
                city=row.get("city"),
                submitted_at=row["created_at"],
            )
            for row in repository.list_by_user(user.id)
        ]
    except (KeyError, TypeError, ValueError) as exc:
        raise ReportRetrievalError() from exc
    return MyReportsResponse(email=user.email, reports=items)
