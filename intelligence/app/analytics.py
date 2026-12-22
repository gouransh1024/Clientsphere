from __future__ import annotations
from typing import Dict, List
from .schemas import ForecastRequest

STAGE_ORDER = ["qualification", "discovery", "proposal", "negotiation", "closed_won", "closed_lost"]


def compute_sales_forecast(req: ForecastRequest) -> dict:
    open_opps = [o for o in req.opportunities if o.status == "open"]
    won_opps = [o for o in req.opportunities if o.status == "won"]
    lost_opps = [o for o in req.opportunities if o.status == "lost"]

    total_pipeline = round(sum(o.amount for o in open_opps), 2)
    weighted_forecast = round(sum(o.amount * (o.probability / 100.0) for o in open_opps), 2)
    won_revenue = round(sum(o.amount for o in won_opps), 2)
    closed_total = len(won_opps) + len(lost_opps)
    win_rate = round((len(won_opps) / closed_total) * 100, 1) if closed_total > 0 else 33.3
    avg_deal_size = round(total_pipeline / len(open_opps), 2) if open_opps else 0.0

    # Standard SaaS Sales Velocity = (N_open * Avg_Deal * Win_Rate) / Sales_Cycle_Days
    sales_velocity = round((len(open_opps) * avg_deal_size * (win_rate / 100.0)) / req.avg_sales_cycle_days, 2)

    stage_buckets: Dict[str, List[float]] = {s: [] for s in STAGE_ORDER}
    for o in req.opportunities:
        if o.stage in stage_buckets:
            stage_buckets[o.stage].append(o.amount)

    stage_breakdown = [
        {
            "stage": s,
            "count": len(vals),
            "total_amount": round(sum(vals), 2),
            "share_percent": round((len(vals) / len(req.opportunities)) * 100, 1) if req.opportunities else 0.0,
        }
        for s, vals in stage_buckets.items()
    ]

    hot_leads = sum(1 for l in req.leads if l.score >= 75)
    qualified_leads = sum(1 for l in req.leads if l.status == "qualified")

    return {
        "total_pipeline": total_pipeline,
        "weighted_forecast": weighted_forecast,
        "won_revenue": won_revenue,
        "open_deal_count": len(open_opps),
        "win_rate_percent": win_rate,
        "avg_deal_size": avg_deal_size,
        "sales_velocity_per_day": sales_velocity,
        "avg_sales_cycle_days": req.avg_sales_cycle_days,
        "hot_leads_count": hot_leads,
        "qualified_leads_count": qualified_leads,
        "stage_breakdown": stage_breakdown,
        "assumptions": [
            "Weighted forecast multiplies each open deal amount by its stage probability.",
            "Sales Velocity = (Open Deals * Avg Deal Size * Win Rate) / Avg Sales Cycle Days.",
            "Win rate uses closed deals only; defaults to 33.3% benchmark when closed sample is empty.",
        ],
    }
