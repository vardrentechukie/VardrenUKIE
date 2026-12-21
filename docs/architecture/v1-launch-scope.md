# Version 1 launch scope

Launch modules: Workforce, People, Operations, Clients & Sites, Communications and Reports, with Home and Settings as supporting workspaces.

## Deferred, and how it is enforced

Defined in `src/domain/launch-scope.ts`. A company on the default plan (`tenant_entitlements.apps` is null) holds every launch module and no deferred feature.

| Feature | Closed by |
| --- | --- |
| Intelligence, Recruitment, Assets, Client portal | `entitledApps` leaves the application out, so every collection, search, navigation, Theo tool and dashboard that checks entitlement refuses it |
| Advanced command (dispatch, escalations, major incidents, emergency activations, briefings) | `escalations` and `major-incidents` collections are refused by `requireCollection`; the other items are removed from the navigation the server returns |
| Recruitment actions (`recruitment.hire`, `recruitment.saveInterviewDraft`) | `suiteAction` refuses them. Candidate export and erasure stay open for data-protection duties |

A platform administrator can grant a deferred feature to one company in the console (Modules, "Outside the version 1 launch"). The grant is stored as `deferred:<feature>` in the same `apps` list, so no migration is needed.

## Not yet covered

- Standalone legacy sections (for example dispatch) are removed from navigation but their legacy endpoints are not individually gated; they sit behind the Command permissions only.
- Records, tables and code for deferred features are untouched. Nothing is deleted.
- Not yet changed: marketing pages, launcher copy and mobile navigation (later stages).
