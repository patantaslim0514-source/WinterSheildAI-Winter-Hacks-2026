"""Persistence (DynamoDB + local fallback) and notifications (Amazon SNS) for FogSafe."""

from datetime import datetime, timezone
from decimal import Decimal
import json
import os
from typing import Any, Dict, List, Optional
import uuid

from .config import (
    ALERTS_TABLE,
    AWS_REGION,
    COLD_WAVE_TABLE,
    LOCAL_STORAGE_PATH,
    SAVED_ROUTES_TABLE,
    SNS_TOPIC_ARN,
)

try:
    import boto3  # type: ignore
except ImportError:  # pragma: no cover - local env without boto3
    boto3 = None


def _to_dynamodb_safe(obj: Any) -> Any:
    """Convert floats recursively to Decimal for DynamoDB compatibility."""
    if isinstance(obj, float):
        return Decimal(str(obj))
    if isinstance(obj, dict):
        return {k: _to_dynamodb_safe(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_dynamodb_safe(v) for v in obj]
    return obj


def _from_dynamodb_safe(obj: Any) -> Any:
    """Convert Decimal values back to float/int for JSON responses."""
    if isinstance(obj, Decimal):
        return int(obj) if obj % 1 == 0 else float(obj)
    if isinstance(obj, dict):
        return {k: _from_dynamodb_safe(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_from_dynamodb_safe(v) for v in obj]
    return obj


class FogSafeStorage:
    """Storage abstraction supporting Amazon DynamoDB/SNS and local JSON dev storage."""

    def __init__(self) -> None:
        self.routes_table_name = SAVED_ROUTES_TABLE
        self.alerts_table_name = ALERTS_TABLE
        self.cold_wave_table_name = COLD_WAVE_TABLE
        self.sns_topic_arn = SNS_TOPIC_ARN
        self.local_path = LOCAL_STORAGE_PATH

    @property
    def using_aws_dynamodb(self) -> bool:
        return bool(boto3 and self.routes_table_name and self.alerts_table_name)

    @property
    def using_cold_wave_dynamodb(self) -> bool:
        return bool(boto3 and self.cold_wave_table_name)

    @property
    def using_aws_sns(self) -> bool:
        return bool(boto3 and self.sns_topic_arn)

    def _dynamodb(self):
        return boto3.resource("dynamodb", region_name=AWS_REGION)

    def _sns(self):
        return boto3.client("sns", region_name=AWS_REGION)

    def _read_local(self) -> Dict[str, List[Dict[str, Any]]]:
        if not os.path.exists(self.local_path):
            return {"routes": [], "alerts": [], "cold_checkins": []}
        try:
            with open(self.local_path, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            if isinstance(data, dict):
                return {
                    "routes": data.get("routes", []),
                    "alerts": data.get("alerts", []),
                    "cold_checkins": data.get("cold_checkins", []),
                }
        except (OSError, json.JSONDecodeError):
            pass
        return {"routes": [], "alerts": [], "cold_checkins": []}

    def _write_local(self, data: Dict[str, List[Dict[str, Any]]]) -> None:
        parent = os.path.dirname(self.local_path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        with open(self.local_path, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2)

    def save_route(self, route_payload: Dict[str, Any]) -> Dict[str, Any]:
        """Save a monitored travel route."""
        now_iso = datetime.now(timezone.utc).isoformat()
        route_id = str(uuid.uuid4())[:12]

        record = {
            "route_id": route_id,
            "start_name": str(route_payload.get("start_name", "")).strip()[:120],
            "destination_name": str(route_payload.get("destination_name", "")).strip()[:120],
            "start_lat": route_payload.get("start_lat"),
            "start_lon": route_payload.get("start_lon"),
            "dest_lat": route_payload.get("dest_lat"),
            "dest_lon": route_payload.get("dest_lon"),
            "distance_km": route_payload.get("distance_km"),
            "last_risk_level": route_payload.get("last_risk_level", "Unknown"),
            "last_visibility_m": route_payload.get("last_visibility_m"),
            "notify_on_risk": str(route_payload.get("notify_on_risk", "High")),
            "created_at": now_iso,
            "updated_at": now_iso,
        }

        if self.using_aws_dynamodb:
            table = self._dynamodb().Table(self.routes_table_name)
            table.put_item(Item=_to_dynamodb_safe(record))
        else:
            local = self._read_local()
            local["routes"].insert(0, record)
            local["routes"] = local["routes"][:50]
            self._write_local(local)

        return record

    def list_routes(self) -> List[Dict[str, Any]]:
        """List saved travel routes."""
        if self.using_aws_dynamodb:
            table = self._dynamodb().Table(self.routes_table_name)
            resp = table.scan(Limit=50)
            items = [_from_dynamodb_safe(item) for item in resp.get("Items", [])]
            items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
            return items

        local = self._read_local()
        return local["routes"]

    def create_alert(
        self,
        route_id: str,
        route_label: str,
        risk_level: str,
        visibility_m: Optional[float],
        message: str,
        publish_sns: bool = True,
    ) -> Dict[str, Any]:
        """Record a fog risk alert and optionally publish to Amazon SNS."""
        now_iso = datetime.now(timezone.utc).isoformat()
        alert_id = str(uuid.uuid4())[:12]

        alert_record = {
            "alert_id": alert_id,
            "route_id": route_id,
            "route_label": route_label,
            "risk_level": risk_level,
            "visibility_m": visibility_m,
            "message": message,
            "created_at": now_iso,
            "sns_notified": False,
        }

        if publish_sns and self.using_aws_sns:
            try:
                self._sns().publish(
                    TopicArn=self.sns_topic_arn,
                    Subject=f"FogSafe Alert: {risk_level} Fog Risk on {route_label}"[:100],
                    Message=(
                        f"FogSafe Advisory\n"
                        f"Route: {route_label}\n"
                        f"Estimated Risk: {risk_level}\n"
                        f"Visibility: {visibility_m if visibility_m is not None else 'Unavailable'} m\n"
                        f"Details: {message}\n"
                        f"Time (UTC): {now_iso}\n"
                    ),
                )
                alert_record["sns_notified"] = True
            except Exception:
                alert_record["sns_notified"] = False

        if self.using_aws_dynamodb:
            table = self._dynamodb().Table(self.alerts_table_name)
            table.put_item(Item=_to_dynamodb_safe(alert_record))
        else:
            local = self._read_local()
            local["alerts"].insert(0, alert_record)
            local["alerts"] = local["alerts"][:100]
            self._write_local(local)

        return alert_record

    def list_alerts(self, limit: int = 25) -> List[Dict[str, Any]]:
        """List recent fog safety alerts."""
        if self.using_aws_dynamodb:
            table = self._dynamodb().Table(self.alerts_table_name)
            resp = table.scan(Limit=limit)
            items = [_from_dynamodb_safe(item) for item in resp.get("Items", [])]
            items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
            return items[:limit]

        local = self._read_local()
        return local["alerts"][:limit]

    def save_cold_checkin(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        """Save a vulnerable-person cold-wave check-in reminder and notify SNS if cold alert is active."""
        now_iso = datetime.now(timezone.utc).isoformat()
        checkin_id = str(uuid.uuid4())[:12]

        record = {
            "checkin_id": checkin_id,
            "person_label": str(payload.get("person_label", "")).strip()[:100],
            "location_name": str(payload.get("location_name", "")).strip()[:120],
            "temp_threshold_c": payload.get("temp_threshold_c", 5.0),
            "check_interval_hours": payload.get("check_interval_hours", 4),
            "current_temp_c": payload.get("current_temp_c"),
            "alert_level": payload.get("alert_level", "Unknown"),
            "created_at": now_iso,
            "sns_notified": False,
        }

        current_t = payload.get("current_temp_c")
        threshold_t = float(record["temp_threshold_c"])
        should_notify = (
            current_t is not None and float(current_t) <= threshold_t
        ) or record["alert_level"] in ("Severe Cold Wave", "Cold Wave Alert")

        if should_notify and self.using_aws_sns:
            try:
                self._sns().publish(
                    TopicArn=self.sns_topic_arn,
                    Subject=f"Cold Wave Check-In Reminder: {record['person_label']}"[:100],
                    Message=(
                        f"FogSafe Cold Wave Assistance\n"
                        f"Check-in for: {record['person_label']}\n"
                        f"Location: {record['location_name']}\n"
                        f"Current Temp: {current_t} °C (Threshold: {threshold_t} °C)\n"
                        f"Alert Level: {record['alert_level']}\n"
                        f"Recommended Cadence: Every {record['check_interval_hours']} hours\n"
                    ),
                )
                record["sns_notified"] = True
            except Exception:
                record["sns_notified"] = False

        if self.using_cold_wave_dynamodb:
            table = self._dynamodb().Table(self.cold_wave_table_name)
            table.put_item(Item=_to_dynamodb_safe(record))
        else:
            local = self._read_local()
            local["cold_checkins"].insert(0, record)
            local["cold_checkins"] = local["cold_checkins"][:50]
            self._write_local(local)

        if should_notify:
            self.create_alert(
                route_id=checkin_id,
                route_label=f"Cold Wave: {record['person_label']} ({record['location_name']})",
                risk_level="High" if record["alert_level"] == "Cold Wave Alert" else "Very High",
                visibility_m=None,
                message=(
                    f"Cold-weather check-in reminder active for {record['person_label']} "
                    f"({current_t} °C, check every {record['check_interval_hours']}h)."
                ),
                publish_sns=False,
            )

        return record

    def list_cold_checkins(self) -> List[Dict[str, Any]]:
        """List saved vulnerable-person check-in reminders."""
        if self.using_cold_wave_dynamodb:
            table = self._dynamodb().Table(self.cold_wave_table_name)
            resp = table.scan(Limit=50)
            items = [_from_dynamodb_safe(item) for item in resp.get("Items", [])]
            items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
            return items

        local = self._read_local()
        return local["cold_checkins"]
