import os
from collections.abc import Iterator
from typing import Annotated

import httpx
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer = HTTPBearer(auto_error=False)


class SupabaseSession:
    """Use the caller's access token so Postgres enforces row-level security."""

    def __init__(self, client: httpx.Client):
        self.client = client

    def request(self, method: str, path: str, **kwargs):
        try:
            response = self.client.request(method, path, **kwargs)
        except httpx.RequestError as exc:
            raise HTTPException(503, "Supabase is unavailable.") from exc
        if response.status_code == 401 or (
            path == "/auth/v1/user" and response.status_code == 403
        ):
            raise HTTPException(401, "Invalid or expired session.", headers={"WWW-Authenticate": "Bearer"})
        if response.status_code == 403:
            raise HTTPException(403, "Permission denied.")
        if not response.is_success:
            raise HTTPException(502, "Supabase could not complete the request.")
        return response.json()

    def role(self) -> str:
        return self.request("POST", "/rest/v1/rpc/current_app_role", json={})


def authenticated_session(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> Iterator[SupabaseSession]:
    if credentials is None:
        raise HTTPException(401, "Sign in to continue.", headers={"WWW-Authenticate": "Bearer"})
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY")
    if not url or not key:
        raise HTTPException(503, "Supabase is not configured.")
    with httpx.Client(
        base_url=url,
        headers={"apikey": key, "Authorization": f"Bearer {credentials.credentials}"},
        timeout=10,
    ) as client:
        session = SupabaseSession(client)
        session.request("GET", "/auth/v1/user")
        yield session


CurrentSession = Annotated[SupabaseSession, Depends(authenticated_session)]


def require_admin(session: CurrentSession) -> SupabaseSession:
    if session.role() != "admin":
        raise HTTPException(403, "Administrator access is required.")
    return session


AdminSession = Annotated[SupabaseSession, Depends(require_admin)]
