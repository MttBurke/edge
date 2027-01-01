"""Configuration loaded from environment variables.

Secrets (API key, ingestion token) live only in environment variables and are
never committed. This module reads them and raises a clear ConfigurationError
when something required is missing, rather than failing obscurely later.
"""

from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

from .errors import ConfigurationError

# Repo root is three levels up from this file:
#   .../edge/analysis/edge/data/config.py -> .../edge
_REPO_ROOT = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "..")
)


@dataclass(frozen=True)
class Settings:
    alpha_vantage_api_key: str
    alpha_vantage_base_url: str
    max_requests_per_day: int
    cache_dir: str
    rate_limit_path: str
    ingestion_api_url: str
    ingestion_api_fundamentals_url: str
    ingestion_api_token: str
    sec_user_agent: str  # required only by the SEC EDGAR provider


DEFAULT_BASE_URL = "https://www.alphavantage.co/query"


def load_settings(env: dict | None = None) -> Settings:
    """Build Settings from an env mapping (defaults to os.environ).

    When no explicit env mapping is given, a ``.env`` file (if present) is
    loaded via :func:`dotenv.load_dotenv` first, so secrets can live in a
    local ``.env`` without being committed. Existing environment variables
    take precedence over ``.env`` values.
    """
    if env is None:
        # Load .env from the repo root first, then from the cwd (so a
        # .env next to where the CLI is run takes precedence). Neither
        # overrides variables already present in the environment.
        load_dotenv(os.path.join(_REPO_ROOT, ".env"))
        load_dotenv(os.path.join(os.getcwd(), ".env"))
        env = dict(os.environ)

    api_key = env.get("ALPHA_VANTAGE_API_KEY", "").strip()
    if not api_key:
        raise ConfigurationError(
            "ALPHA_VANTAGE_API_KEY is not set. Get a free key at "
            "https://www.alphavantage.co/support/#api-key and export it."
        )

    return Settings(
        alpha_vantage_api_key=api_key,
        alpha_vantage_base_url=env.get("ALPHA_VANTAGE_BASE_URL", DEFAULT_BASE_URL).strip(),
        max_requests_per_day=int(env.get("ALPHA_VANTAGE_MAX_PER_DAY", "25")),
        cache_dir=env.get("EDGE_CACHE_DIR", ".cache"),
        rate_limit_path=env.get("EDGE_RATE_LIMIT_PATH", ".cache/alphavantage_rate.json"),
        ingestion_api_url=env.get("INGESTION_API_URL", "").strip(),
        ingestion_api_fundamentals_url=env.get("INGESTION_API_FUNDAMENTALS_URL", "").strip(),
        ingestion_api_token=env.get("INGESTION_API_TOKEN", "").strip(),
        sec_user_agent=env.get("EDGE_SEC_USER_AGENT", "").strip(),
    )
