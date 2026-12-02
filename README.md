# ClinicFlow Cursor Rules

Copy the `.cursor` directory into the root of your ClinicFlow repository.

Expected structure:
```text
ClinicFlow/
  .cursor/
    rules/
      project.mdc
      frontend.mdc
      backend.mdc
  frontend/
  backend/
```

## Rule behavior
- `project.mdc`: always applied.
- `frontend.mdc`: applies to files under `frontend/`.
- `backend.mdc`: applies to files under `backend/`.

## Starter prompt for Cursor Agent

Read and follow all applicable ClinicFlow rules in `.cursor/rules`.

First inspect the entire existing repository and package files. Do not modify anything yet. Report:
- Existing frontend/backend structure.
- Existing frameworks and package versions.
- Existing implemented features that must be preserved.
- Missing folders and dependencies.
- Conflicts between existing code and these rules.

Then propose a concise scaffold plan. After I approve it, build the responsive frontend MVP UI using realistic mock data, set up Arabic/English with RTL/LTR, and prepare only the backend foundation (Express app, MongoDB connection, health endpoint, middleware, and `.env.example`). Install only missing dependencies. Do not implement full business APIs yet. Do not delete or rewrite working code without explaining why and getting approval.
