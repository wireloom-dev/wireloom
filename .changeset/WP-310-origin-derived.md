---
'@wireloom/kernel': minor
'@wireloom/plugins': minor
'@wireloom/routing': minor
---

Transactions have a new origin, `derived`, for what a plugin computes from the rest of the state. The history leaves it out, and the edge routing uses it, with the label `route`, for ways that follow an array the application has written. Before, these writes had the origin `history`.
