# WinterShield AI (FogSafe · ClearAir · Cold Wave Assistance)

**Tagline:** *See the Risk. Plan the Journey. Stay Safe All Winter.*

WinterShield AI is a winter safety platform combining three integrated modules:
- **FogSafe**: Route-based fog & visibility risk analysis, interactive route map, hourly forecasts, and driving safety recommendations.
- **ClearAir**: Winter air quality comparison (`US AQI`, `PM2.5`, `PM10`), freshness warnings, and student outdoor practice advisability.
- **Cold Wave Assistance**: Temperature monitoring, cold-weather alerts, layered clothing advice, vulnerable-person check-in reminders, and nearby shelter lookup.

---

## Architecture Overview

| Layer | Technology | Location |
|---|---|---|
| Frontend UI | React.js, CSS, Vite, Leaflet (OpenStreetMap) | `frontend/` |
| Backend API | Python 3.12 AWS Lambda (`GET /health`, `GET /weather`, `POST /analyze-route`, `GET /forecast`, `POST /save-route`, `GET /alerts`) | `backend/src/` |
| AWS Infrastructure | API Gateway (HTTP API), AWS Lambda, DynamoDB, Amazon SNS, Amazon EventBridge, AWS Amplify | `infrastructure/` |
| Weather & Routing | Open-Meteo Forecast & Geocoding APIs, OpenStreetMap Nominatim & OSRM | `backend/src/weather_client.py`, `backend/src/routing_client.py` |

---

## Fog-Risk Thresholds (Initial Project Design)

> **Disclaimer:** These thresholds are initial FogSafe project-design thresholds, **not** official road-safety standards. FogSafe uses weather model estimates and makes no claim of live roadside visibility sensors.

| Visibility | Estimated Risk |
|---|---|
| Above 2,000 metres | **Low** |
| 1,000 – 2,000 metres | **Moderate** |
| 500 – 1,000 metres | **High** |
| Below 500 metres | **Very High** |
| Missing / Unavailable | **Unavailable** (explicitly reported; never invented) |

FogSafe also checks relative humidity, WMO weather codes (e.g., fog/drizzle/rain), forecast time, and data freshness (`90` minutes default stale threshold).

---

## Local Development

### 1. Run the Python Backend (wraps the exact AWS Lambda handler)

```bash
cd backend
python local_server.py
```

The API listens on `http://127.0.0.1:8000` and uses local JSON storage (`.local_data.json`) when AWS DynamoDB/SNS environment variables are not set.

### 2. Run the React + Vite Frontend

```bash
cd frontend
npm install
npm run dev
```

Vite proxies `/api/*` requests to `http://127.0.0.1:8000`. To point directly to your deployed AWS API Gateway URL, copy `frontend/.env.example` to `frontend/.env` and set `VITE_API_BASE_URL`.

---

## Testing

### Frontend Tests (Vitest + React Testing Library)

```bash
cd frontend
npm test
```

Covers missing location validation, valid route & low risk, high-risk warning, stale-data warning, unavailable visibility handling, Weather API unavailable (`502`), and AWS/Backend API unavailable.

### Backend Unit & API Contract Tests (Pytest)

```bash
cd backend
pip install -r requirements.txt
pytest
```

---

## Deploying to AWS (SAM + Amplify)

1. Build and deploy the serverless backend (`API Gateway`, `Lambda`, `DynamoDB`, `SNS`, `EventBridge`):

```bash
cd infrastructure
sam build
sam deploy --guided
```

2. Note the `ApiBaseUrl` output from `sam deploy`.
3. Deploy `frontend/` using **AWS Amplify** (with `infrastructure/amplify.yml`) and set the environment variable `VITE_API_BASE_URL` to your `ApiBaseUrl`.
