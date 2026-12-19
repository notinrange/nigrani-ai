"""Public list of states/cities that have verified authority contacts.

Exposes only coverage (state codes, names, city names), never contact values.
"""

from fastapi import APIRouter, Depends

from app.api.deps import get_supabase_provider
from app.core.supabase import SupabaseClientProvider
from app.repositories.reports import SupabaseReportRepository
from app.schemas.authority import JurisdictionsResponse
from app.services.routing import list_jurisdictions


router = APIRouter(prefix="/jurisdictions", tags=["jurisdictions"])


@router.get(
    "",
    response_model=JurisdictionsResponse,
    summary="States and cities with verified authority contacts",
)
def get_jurisdictions(
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
) -> JurisdictionsResponse:
    repository = SupabaseReportRepository(supabase_provider.get_client())
    return list_jurisdictions(repository)
