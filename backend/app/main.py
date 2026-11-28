from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .kiwi_client import KiwiRPCError
from .routers import cases, dashboard, health, plans, products, runs, sync

app = FastAPI(
    title="Kiwi Studio API",
    version="0.1.0",
    description="Kiwi TCMS JSON-RPC 2.0 をラップする専用フロントエンド向け BFF API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(KiwiRPCError)
async def kiwi_rpc_error_handler(_request: Request, exc: KiwiRPCError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"detail": str(exc)},
    )


app.include_router(health.router, prefix="/api", tags=["health"])
app.include_router(dashboard.router, prefix="/api", tags=["dashboard"])
app.include_router(products.router, prefix="/api", tags=["products"])
app.include_router(plans.router, prefix="/api", tags=["plans"])
app.include_router(cases.router, prefix="/api", tags=["cases"])
app.include_router(runs.router, prefix="/api", tags=["runs"])
app.include_router(sync.router, prefix="/api", tags=["tools"])
