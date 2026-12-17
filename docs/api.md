# API conventions

These apply to every endpoint under `/api/v1`. The machine-readable description of the endpoints that exist is the OpenAPI document at `/docs/openapi.json` (UI at `/docs`), available when `SWAGGER_ENABLED` is true.

## Responses

| Case       | Body                                                  |
| ---------- | ----------------------------------------------------- |
| Success    | `{ "data": … }`                                       |
| Collection | `{ "data": [ … ], "meta": { … } }`                    |
| Error      | `{ "error": { code, message, requestId, details? } }` |

Not enveloped: `204 No Content` (no body), file and stream responses, and the health probes (`/health/live`, `/health/ready`), whose shape is dictated by their consumers.

- JSON property names are `camelCase`. Timestamps are ISO 8601 strings in UTC. IDs are strings.
- `200` for reads and updates, `201` with the created resource for creation, `204` for deletion and other successes with nothing to return.
- Every response carries an `X-Request-Id` header. A client may send its own `X-Request-Id` (up to 64 characters of letters, digits, `.`, `_`, `-`) and it will be used instead of a generated one.

## Errors

`code` is stable and is what clients branch on. `message` is for humans and may change. `requestId` matches the `X-Request-Id` header and the server logs. `details` is present only when the code defines it.

| Status | Code                    | Meaning                                     | `details`                       |
| ------ | ----------------------- | ------------------------------------------- | ------------------------------- |
| 400    | `VALIDATION_ERROR`      | Body, query or path parameters are invalid  | `[{ location, path, message }]` |
| 400    | `MALFORMED_JSON`        | The body is not valid JSON                  | —                               |
| 4xx    | `BAD_REQUEST`           | Any other request the server cannot parse   | —                               |
| 404    | `NOT_FOUND`             | No such route or resource                   | —                               |
| 413    | `PAYLOAD_TOO_LARGE`     | JSON body over 100 kB                       | —                               |
| 500    | `INTERNAL_SERVER_ERROR` | Unexpected failure; see logs by `requestId` | —                               |

In `details`, `location` is `params`, `query` or `body`, and `path` is the dotted path of the invalid field.

## Collections

No collection endpoint exists yet, so none of this is implemented as shared code. The first endpoint that needs it implements it to this contract.

**Pagination**: `?page=1&pageSize=20`. `page` starts at 1; `pageSize` defaults to 20 and is capped at 100. The response is `{ "data": [ … ], "meta": { "page": 1, "pageSize": 20, "total": 134 } }`. Out-of-range values are a `VALIDATION_ERROR`, not silently corrected.

**Sorting**: `?sort=field` ascending, `?sort=-field` descending, comma-separated for several (`?sort=-createdAt,name`). Each endpoint documents the fields it allows and its default; an unknown field is a `VALIDATION_ERROR`.

**Filtering**: one query parameter per field, exact match (`?status=active`). Ranges use `From`/`To` suffixes (`?createdFrom=…&createdTo=…`). Free-text search uses `?search=`. Unknown parameters are ignored.

## Compatibility

Within `/api/v1`, changes are additive only:

- Allowed: new endpoints, new optional request fields and query parameters, new response fields, new error codes on new behaviour.
- Breaking, and therefore requiring `/api/v2`: removing or renaming a field, endpoint or error code; changing a type or meaning; making an optional input required; tightening validation of existing input.

Clients must ignore response fields they do not recognise and treat unknown error codes by HTTP status.
