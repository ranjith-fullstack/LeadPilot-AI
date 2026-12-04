# Module 16 - Sales Pipeline and Deal Management

## Overview

Module 16 provides configurable sales pipelines, Kanban deal management, deal activities, tasks and sales analytics.

## APIs

Base paths: `/api/v1` and `/api`.

- `GET /pipelines`
- `POST /pipelines`
- `GET /pipelines/:id`
- `PUT /pipelines/:id`
- `POST /pipelines/:id/stages`
- `PUT /pipeline-stages/:id`
- `POST /deals`
- `GET /deals`
- `GET /deals/:id`
- `PUT /deals/:id`
- `POST /deals/:id/move`
- `GET /deals/:id/activities`
- `POST /deals/:id/activities`
- `POST /tasks`
- `GET /tasks`
- `GET /tasks/:id`
- `PUT /tasks/:id`
- `GET /sales/analytics`

## Analytics

Total pipeline value, weighted pipeline value, won/lost values, win rate, average deal size and deals by stage. Open deals are not counted as won revenue.
