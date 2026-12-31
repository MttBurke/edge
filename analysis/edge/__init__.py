"""EDGE analysis package — data ingestion, calculations, scans, backtesting.

The investment analysis engine lives here and is deliberately independent of
the database and hosting provider. Market-data providers plug in through the
MarketDataProvider interface (edge.data.provider) and can be replaced without
changing the analysis engine.
"""
