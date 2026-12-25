# Review of B2 "Quicker live workout" (feature/quicker-live-workout, 754bc55f)
Started 25 Dec 02:06 UTC. Evidence: /tmp/relay-review/rv-quick/. Findings as I go.
- CSS read: `homeLayout.css` second rule `.pulse-card-header.pulse-card-header ~ :last-child` weighs 0,5,0, the old one 0,4,0. It now beats `.friends-activity > .friend-activity-list {margin-bottom:0}` a few lines below (the "one computed margin" the builder saw). No box moves, but naming the class once gives exactly the old weight.
- Base, offline, new day (newday.mjs): after returning to the app the date on Home moves on within 1 s. Checking whether B2 keeps that (the sync's status was what redrew the app).
