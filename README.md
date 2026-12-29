# NUVYRA

**A personal longitudinal health-monitoring project built around everyday observations and multimodal signals.**

NUVYRA explores how repeated, structured observations collected between clinical visits can make changes in a person's day-to-day experience easier to review over time. It brings self-reported reflections together with experimental voice and face-video signal measurements, then organizes approved observations for longitudinal review.

NUVYRA is an observational software prototype. It is **not a diagnostic system, medical device, or substitute for professional medical care**.

> **Project status:** Actively developed prototype. The methods and derived features have not been clinically validated and should be treated as exploratory.

## Project overview

Many health-related changes are gradual. A single appointment or isolated measurement may not capture what has changed between visits. NUVYRA is built around a simple idea: repeated observations can provide context when they are considered against an individual's own history.

The workflow is designed to connect:

**Daily reflections → guided signal capture → quality checks → structured observations → personal trends and review**

The emphasis is on continuity, context, and making the limitations of each signal visible—not on making a diagnosis.

## What NUVYRA includes

### Daily check-in

The daily check-in combines a structured reflection with two guided recordings.

**Self-reported reflections**

The check-in collects five core ratings:

- Energy
- Fatigue
- Sleep quality
- Concentration
- Stress

It can also include optional context such as overall feeling, mood rating, sleep duration, number of awakenings, physical comfort, additional notes, and selected observations.

**Guided voice and face-video capture**

With the user's explicit consent, the check-in can capture a short voice recording and a short face video. The current workflow evaluates the recordings separately:

- Voice recording quality must meet the 80% acceptance threshold.
- Face-video recording quality must independently meet the 80% acceptance threshold.

These are technical recording-usability checks. They are **not health scores** and do not indicate whether a person is healthy or unwell.

**Combined pre-submission review**

Before saving, the review brings together the user's submitted reflections and the numerical voice and visual features returned by the server after a successful quality check. Available numeric features are shown as returned; unavailable measurements are not represented as zero.

The self-report index remains separate from the audio/video feature measurements. The multimodal measurements do not silently alter the self-report ratings or index.

### Longitudinal dashboard and trends

NUVYRA is designed to organize repeated check-ins into a personal timeline. The dashboard and history views help users review observations and changes over time instead of treating each entry as an isolated event.

Any derived status, score, or trend in the prototype is an exploratory summary—not a clinical conclusion.

### Multimodal signal exploration

The backend includes processing for experimental signal descriptors from supported inputs. Depending on the modality and the data available, these may include acoustic characteristics and visual observations related to facial movement or eye activity.

The presence of a feature does not establish that it is a validated digital biomarker. Recording conditions, hardware, environment, lighting, movement, and individual differences can affect the measurements.

### Reports and structured review

The application includes longitudinal review functionality intended to help organize a person's recorded observations and their context. These views are intended for information review and prototype evaluation, not diagnosis, triage, or treatment decisions.

### AI companion

NUVYRA includes an AI companion intended to explain parts of the product and help users understand platform concepts and their recorded information. It is not intended to diagnose conditions, prescribe treatment, or replace a qualified healthcare professional.

## How the check-in handles multimodal data

The current check-in flow is deliberately separated into stages:

1. The user completes the five required self-report reflections and may add optional context.
2. The user gives consent before voice and face-video capture.
3. The browser records the two modalities separately.
4. The backend evaluates each recording's technical quality. Both must meet the 80% threshold for the workflow to proceed.
5. The server returns the quality results and available numerical features for the pre-submission review.
6. The user can inspect the reflections and returned measurements before submitting the check-in.
7. The approved modality features are associated with the saved check-in through the existing backend workflow.

After explicit consent, the original audio and video files are uploaded to a private object-storage bucket and linked to the authenticated user's check-in. They are retained until the user deletes them. The backend stores file metadata, checksums, consent version, and private object keys; retrieval uses short-lived signed URLs after ownership verification. Deleting multimodal data removes the original objects, recording metadata, and associated experimental feature rows. The WAV audio used for signal extraction is a derived analysis copy; the browser also uploads the original captured audio container separately.

## Technology and architecture

NUVYRA uses a separate frontend and backend.

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite, React Router, Tailwind CSS, Axios |
| Backend | Python, FastAPI, Uvicorn, Pydantic |
| Data layer | PostgreSQL-compatible database, SQLAlchemy, Alembic |
| Authentication | JWT-based authentication |
| Signal processing | OpenCV, Pillow, scikit-learn, and application-specific processing services |
| Deployment configuration | Render |

### Repository layout

```text
NUVYRA/
├── frontend/                 # React + TypeScript application
│   └── src/
│       ├── components/       # Shared UI and check-in components
│       ├── pages/            # Dashboard, check-in, reports, and review pages
│       ├── services/         # API clients and frontend services
│       └── ...
├── backend/                  # FastAPI application
│   ├── app/
│   │   ├── api/              # API routes
│   │   ├── services/         # Application and signal-processing services
│   │   ├── db/               # Database/session layer
│   │   └── ...
│   ├── alembic/              # Database migrations
│   ├── main.py               # FastAPI entry point
│   └── requirements.txt
└── render.yaml               # Render service configuration
```

## Run locally

### Requirements

- Node.js and npm
- Python 3.11 (the deployment configuration specifies Python 3.11.8)
- A PostgreSQL-compatible database
- The environment variables required by the backend configuration

### 1. Clone the repository

```bash
git clone https://github.com/Prapti-429/NUVYRA.git
cd NUVYRA
```

### 2. Configure and run the backend

Create a virtual environment:

```bash
cd backend
python -m venv .venv
```

Activate it.

**Windows**

```powershell
.venv\\Scripts\\Activate.ps1
```

**macOS/Linux**

```bash
source .venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the backend environment variables for your local database, authentication secret, CORS origins, and any other enabled integrations. Do not commit secrets or production credentials.

Apply database migrations and start the API:

```bash
python -m alembic upgrade head
python -m uvicorn main:app --reload
```

The API documentation is available at `/docs` while the local backend is running.

### 3. Configure and run the frontend

In a second terminal:

```bash
cd frontend
npm install
```

Set `VITE_API_BASE_URL` to the base URL of the backend API, including its API prefix. For example, if the backend is running locally on port 8000 and uses the `/api/v1` prefix:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Start the development server:

```bash
npm run dev
```

To run the frontend's TypeScript check and production build:

```bash
npm run build
```

The build script runs the TypeScript check before creating the Vite production bundle.

## Deployment

The repository includes a Render Blueprint configuration in `render.yaml` for separate frontend and backend services. The backend service installs the Python requirements, applies Alembic migrations, and starts FastAPI with Uvicorn. The frontend service builds the Vite application and publishes the generated static files.

Set environment variables and secrets in the deployment environment. In particular, configure the frontend API base URL and backend database, authentication, and allowed-origin settings for the actual deployed service URLs.

A successful source-code merge does not by itself establish that a deployment has completed. Check the hosting provider's deployment status before treating a change as live.

## Privacy, consent, and limitations

NUVYRA works with information that can be sensitive in a real-world health setting. The current implementation is a prototype and should be evaluated accordingly.

- Voice and face-video capture requires explicit in-product consent covering private retention until user deletion.
- Original recordings are stored in a private Neon Object Storage bucket, not public URLs.
- The backend requires `MEDIA_STORAGE_ENDPOINT`, `MEDIA_STORAGE_REGION`, `MEDIA_STORAGE_ACCESS_KEY_ID`, `MEDIA_STORAGE_SECRET_ACCESS_KEY`, and `MEDIA_STORAGE_BUCKET` environment variables.
- Authenticated recording retrieval verifies check-in ownership and returns signed URLs valid for 60 seconds.
- User deletion removes the private objects and associated recording metadata and experimental measurements.
- The two modalities are checked separately for technical recording quality.
- Recording quality is not a measure of health, diagnostic accuracy, or clinical usefulness.
- Extracted values are experimental signal descriptors, not established clinical biomarkers.
- Features may be affected by device differences, lighting, background noise, recording position, environment, user behavior, and processing limitations.
- A change in a feature does not establish a medical cause.
- The self-report index and multimodal measurements are kept distinct in the current check-in workflow.
- The prototype has not been clinically validated and is not intended for diagnosis, triage, treatment, or emergency decisions.

Any real-world clinical deployment would require substantial additional work, including clinical validation, privacy and security review, informed-consent design, data governance, bias and reliability evaluation, and assessment of applicable regulatory requirements.

Do not use NUVYRA to make medical decisions or delay seeking professional care.

## Development direction

Areas being explored include:

- More robust personal-baseline methods
- Better signal-quality feedback and uncertainty reporting
- Evaluation of individual audio and visual features
- More complete longitudinal reporting and exports
- Clearer consent, privacy, and data-management controls
- Clinician-informed review workflows
- Testing across devices, recording environments, and diverse users

These are development directions, not claims that every capability is complete or clinically established.

## Project authorship

**Created and developed by Prapti Sharma.**

NUVYRA is an independently developed project. Product direction, design, implementation, and ongoing development are led by its creator.

## Disclaimer

NUVYRA is a software prototype for development and exploratory use. It is **not a medical device** and does not provide medical diagnosis, treatment, triage, or emergency advice. Its outputs should not be used as a substitute for advice from a qualified healthcare professional.

## License

No license has currently been specified in this repository. Unless and until a license is added, no permission to reuse, modify, or redistribute this code should be assumed.
