# Multi-stage production Dockerfile for Cardén Go API (lean VPS footprint)
FROM golang:1.26-alpine AS builder

WORKDIR /src

RUN apk add --no-cache ca-certificates tzdata

COPY go.mod go.sum ./
RUN go mod download

COPY . .
RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags="-s -w" -o /out/carden-api ./cmd/api

FROM alpine:3.21

RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -S carden && adduser -S carden -G carden

WORKDIR /app
COPY --from=builder /out/carden-api /app/carden-api
COPY --from=builder /src/migrations /app/migrations

RUN mkdir -p /app/uploads && chown -R carden:carden /app
USER carden

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

ENTRYPOINT ["/app/carden-api"]
