# OpenClaw Mission Control

Operator-first web console for managing OpenClaw agents.

## Status

This repository has moved from product-definition mode into `Slice 0` scaffolding:

- Product shape: operator control center for OpenClaw
- Delivery model: web application
- Recommended stack: React + Vite + TypeScript + Fastify + WebSocket + SQLite
- Implemented scaffold: pnpm workspace, placeholder React app, placeholder Fastify server, shared domain package
- MVP focus: agent management, runtime status, chat parity, safe config apply/restart, and audit

## Product Thesis

OpenClaw already exposes powerful runtime and control capabilities, but day-to-day operations become harder as the number of agents grows. The product in this repository is meant to turn OpenClaw from "usable" into "operable":

- See what is running right now
- Understand whether agents are healthy
- Change agent configuration safely
- Message agents without leaving the operator console
- Audit what changed, when it changed, and whether it worked

## Core Principles

- Official-first integration
- Local-first deployment
- Safe-by-default write operations
- Agent-first information architecture
- Clear separation of desired state and observed state
- Explainable status, not raw payload overload

## Project Documents

- [Product Requirements](docs/PRD.md)
- [Information Architecture](docs/INFORMATION_ARCHITECTURE.md)
- [Roadmap](docs/ROADMAP.md)
- [Technical Architecture](docs/TECHNICAL_ARCHITECTURE.md)
- [Architecture Review And Optimization](docs/ARCHITECTURE_REVIEW_AND_OPTIMIZATION.md)
- [Architecture Optimization Implementation Plan](docs/superpowers/plans/2026-03-29-architecture-optimization.md)
- [Memory Hub Architecture](docs/MEMORY_HUB_ARCHITECTURE.md)
- [Memory Hub Connectivity](docs/MEMORY_HUB_CONNECTIVITY.md)
- [Memory Hub Implementation Plan](docs/MEMORY_HUB_IMPLEMENTATION_PLAN.md)
- [Team Console Builder Smoke Checklist](docs/TEAM_CONSOLE_BUILDER_SMOKE_CHECKLIST.md)
- [System Boundaries And Storage Strategy](docs/SYSTEM_BOUNDARIES_AND_STORAGE_STRATEGY.md)
- [Next Development Plan](docs/NEXT_DEVELOPMENT_PLAN.md)
- [MVP Implementation Plan](docs/MVP_IMPLEMENTATION_PLAN.md)
- [API Contracts](docs/API_CONTRACTS.md)
- [Data Model](docs/DATA_MODEL.md)
- [Page Specs](docs/PAGE_SPECS.md)
- [Prototype](prototype/index.html)

## Workspace Layout

- `apps/web`: React + Vite frontend scaffold
- `apps/server`: Fastify backend scaffold
- `apps/memory-hub`: standalone Memory Hub scaffold for remote provider mode
- `packages/shared`: shared types and schemas
- `docs`: product and engineering specs
- `prototype`: iframe-based high-fidelity product prototype

## Current Commands

- `pnpm dev:web`
- `pnpm dev:server`
- `pnpm dev:memory-hub`
- `pnpm dev:memory-hub:postgres`
- `pnpm db:memory-hub:init`
- `pnpm db:memory-hub:seed`
- `pnpm db:memory-hub:bootstrap`
- `pnpm dev:server:remote-hub`
- Builder live smoke checklist: [docs/TEAM_CONSOLE_BUILDER_SMOKE_CHECKLIST.md](docs/TEAM_CONSOLE_BUILDER_SMOKE_CHECKLIST.md)
- `pnpm dev`
- `pnpm build`
- `pnpm typecheck`
