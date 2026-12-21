# Communications rebuild: progress

Plan: [audit-and-plan.md](audit-and-plan.md). One PR per phase. A phase is only "applied" once its SQL has been run in the live project and the verify rows checked.

## Phase 1: workspace shell and conversation management

Built:
- Conversation list with categories (All, Unread, Direct, Teams, Sites, Incidents, Announcements; Control and Support appear once they have conversations), archived view, pinned section, ordering by last activity.
- Per-person pin, archive and mute (1 hour, 24 hours, 7 days, until turned on). Mute silences ordinary and urgent pushes and mentions only; critical messages, emergency alerts and broadcasts always notify.
- Details panel: people, pinned messages, shared files, linked incident, personal settings, record notes. Third pane on wide screens, full overlay on narrower ones.
- Mobile list: 72 px rows, 44 px tabs, swipe left for Pin and Archive (always also available from the row menu), "Contact a supervisor or control" shortcut (lists supervisors, managers and control staff; it does not know who is on duty yet).
- Connection banner: offline, queued, failed and "live updates unavailable" states in plain words; hidden when connected.
- Fixed: new direct and group conversations wrote `notify: true`, which the column check rejects. They now write `all`.
- Migration `20261221010000_chat_conversation_prefs.sql` (additive). The server falls back gracefully until it is applied: the list still loads, pin, archive and mute report an error.

Already existed and kept: local drafts per conversation, outbox with retry, search, edits with history, reactions, pins.

Not in phase 1 (planned later): delivered and read-by ticks, typing, presence, thread panel, dynamic groups, role mentions, media, control room, cards, announcements, Theo, calling. Server-side drafts across devices are not built; drafts are stored on the device.

Not verified: push and offline behaviour on real iOS and Android devices; swipe on a real touch device (written with touch events, checked only in a desktop browser at phone size, where swipe cannot be exercised).
