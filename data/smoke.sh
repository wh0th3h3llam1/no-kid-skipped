#!/usr/bin/env bash
# Replaced by tests/agents.mjs, which starts its own server and covers parent sign-in and approvals.
exec node "$(dirname "$0")/../tests/agents.mjs"
